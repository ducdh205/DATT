"""Công cụ ai cũng dùng được, kể cả khi chưa đăng nhập: chỉ tra cứu, không thay đổi dữ liệu."""

import json
from datetime import date
from typing import Literal

from langchain_core.messages import BaseMessage
from langchain_core.tools import BaseTool
from pydantic import Field

from app.agent.tools.deps import API, ToolArgs, ToolDeps, dumps, format_error, iso, make_tool, render
from app.inference import run_model
from app.ingest.textnorm import canonical_province
from app.rag.answer import document_numbers
from app.rag.models import SearchFilters

AmenityCode = Literal[
    "wifi",
    "parking",
    "pool",
    "kitchen",
    "bbq",
    "mountain_view",
    "sea_view",
    "pet_friendly",
    "air_conditioning",
    "breakfast",
    "washing_machine",
    "balcony",
]

SEARCH_LIMIT = 5
KNOWLEDGE_TOP_N = 5  # phần mô tả của search_knowledge có ghi "tối đa 5 đoạn"


class SearchKnowledgeArgs(ToolArgs):
    query: str = Field(description="Câu hỏi cần tra cứu, viết đầy đủ ý")
    province: str | None = Field(default=None, description="Tỉnh/thành để lọc, ví dụ 'Đà Lạt' (nếu có)")


class SearchRoomsArgs(ToolArgs):
    name: str | None = Field(default=None, max_length=100, description="Tên phòng hoặc tên homestay (chỉ một trong hai)")
    province: str | None = Field(default=None, description="Tỉnh/thành, ví dụ 'Đà Lạt', 'Sa Pa'")
    check_in: date | None = Field(default=None, description="Ngày nhận phòng YYYY-MM-DD")
    check_out: date | None = Field(default=None, description="Ngày trả phòng YYYY-MM-DD")
    guests: int | None = Field(default=None, ge=1, le=50, description="Số khách")
    min_price: int | None = Field(default=None, ge=0, description="Giá tối thiểu mỗi đêm (VND)")
    max_price: int | None = Field(default=None, ge=0, description="Giá tối đa mỗi đêm (VND)")
    amenities: list[AmenityCode] | None = Field(default=None, description="Tiện ích bắt buộc phải có")
    sort: Literal["price_asc", "price_desc"] | None = Field(default=None, description="price_asc: rẻ nhất trước, price_desc: đắt nhất trước")


class HomestayIdArgs(ToolArgs):
    homestay_id: int = Field(description="Id homestay")


class RoomIdArgs(ToolArgs):
    room_id: int = Field(description="Id phòng")


class AvailabilityArgs(ToolArgs):
    room_id: int = Field(description="Id phòng")
    check_in: date = Field(description="Ngày nhận phòng YYYY-MM-DD")
    check_out: date = Field(description="Ngày trả phòng YYYY-MM-DD")


def parse_passages(content: str) -> list[dict]:
    """Các đoạn tài liệu trong kết quả search_knowledge. Kết quả là câu báo lỗi thì trả về danh sách rỗng."""
    try:
        return json.loads(content)
    except ValueError:
        return []


def continue_numbering(content: str, turn: list[BaseMessage]) -> str:
    """Tra tài liệu lần thứ hai trong cùng một lượt thì đánh số nối tiếp, để mỗi số [n] chỉ ứng với một nguồn."""
    earlier = [passage["n"] for message in turn if message.name == "search_knowledge" for passage in parse_passages(str(message.content))]
    passages = parse_passages(content)
    if not earlier or not passages:
        return content
    return dumps([{**passage, "n": passage["n"] + max(earlier)} for passage in passages])


def common_tools(deps: ToolDeps) -> list[BaseTool]:
    client = deps.client

    async def search_knowledge(query: str, province: str | None = None) -> str:
        filters = SearchFilters(province=canonical_province(province) if province else None)
        found = await run_model(deps.retriever.search, query, filters)
        best = await run_model(deps.reranker.rerank, query, found, KNOWLEDGE_TOP_N)
        numbers = document_numbers(best)
        passages = [
            {
                "n": numbers[chunk.doc_id],
                "docId": chunk.doc_id,
                "homestayId": chunk.metadata.get("homestay_id"),
                "title": chunk.metadata.get("title") or chunk.doc_id,
                "text": chunk.text,
            }
            for chunk in best
        ]
        return dumps(passages)

    async def search_rooms(
        name: str | None = None,
        province: str | None = None,
        check_in: date | None = None,
        check_out: date | None = None,
        guests: int | None = None,
        min_price: int | None = None,
        max_price: int | None = None,
        amenities: list[str] | None = None,
        sort: str | None = None,
    ) -> str:
        params = {
            "q": name,
            "province": province,
            "checkIn": iso(check_in),
            "checkOut": iso(check_out),
            "guests": guests,
            "minPrice": min_price,
            "maxPrice": max_price,
            "amenities": ",".join(amenities) if amenities else None,
            "sort": sort,
            "limit": SEARCH_LIMIT,
        }
        result = await client.get(f"{API}/rooms/search", params=params)
        if not result.ok:
            return format_error(result)
        rooms = result.data or []
        # stay: kỳ ở khách đang hỏi, để bấm vào thẻ phòng thì trang phòng mở đúng ngày và đúng giá này.
        stay = {"checkIn": iso(check_in), "checkOut": iso(check_out), "guests": guests}
        return dumps({"total": (result.meta or {}).get("total", len(rooms)), "stay": stay, "rooms": rooms})

    async def get_homestay_detail(homestay_id: int) -> str:
        return render(await client.get(f"{API}/homestays/{homestay_id}"))

    async def get_room_detail(room_id: int) -> str:
        return render(await client.get(f"{API}/rooms/{room_id}"))

    async def check_availability(room_id: int, check_in: date, check_out: date) -> str:
        return render(await client.get(f"{API}/rooms/{room_id}/availability", params={"checkIn": iso(check_in), "checkOut": iso(check_out)}))

    return [
        make_tool(
            "search_knowledge",
            "Tra cứu tài liệu: giới thiệu homestay, nội quy, chính sách hủy, đánh giá, câu hỏi thường gặp, cẩm nang du lịch. "
            "Trả về tối đa 5 đoạn văn đánh số. KHÔNG dùng để lấy giá hay tình trạng phòng trống.",
            SearchKnowledgeArgs,
            search_knowledge,
        ),
        make_tool(
            "search_rooms",
            "Tìm phòng đang mở theo tên, tỉnh, ngày ở, số khách, khoảng giá và tiện ích. Có ngày ở thì chỉ trả phòng còn trống và kèm tổng tiền. "
            "Trả về total (tổng số phòng phù hợp) và rooms (tối đa 5 phòng đầu: id, tên, giá, homestay). "
            "Hỏi rẻ nhất/đắt nhất thì phải truyền sort.",
            SearchRoomsArgs,
            search_rooms,
        ),
        make_tool("get_homestay_detail", "Xem chi tiết một homestay theo id: địa chỉ, mô tả, nội quy, chính sách hủy, danh sách phòng.", HomestayIdArgs, get_homestay_detail),
        make_tool("get_room_detail", "Xem chi tiết một phòng theo id: sức chứa, giá ngày thường/cuối tuần, tiện ích.", RoomIdArgs, get_room_detail),
        make_tool(
            "check_availability",
            "Kiểm tra phòng còn trống trong khoảng ngày và tính tổng tiền (số đêm, totalPrice). Luôn dùng trước khi báo giá cho khách.",
            AvailabilityArgs,
            check_availability,
        ),
    ]
