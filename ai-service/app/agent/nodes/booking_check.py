"""Kiểm tra trước khi hiện thẻ "Đặt phòng", để khách không bấm đồng ý với một phòng sai hoặc không đặt được."""

import asyncio
import json
import re
from collections.abc import Iterator
from typing import Any

from langchain_core.messages import BaseMessage, HumanMessage, ToolMessage

from app.agent.backend_client import BackendClient
from app.agent.tools.deps import API, format_error

# "phòng 12", "phòng số 12", "#12". Bỏ qua "phòng 2 người" và "phòng 20/12": đó không phải số phòng.
_ROOM_NUMBER = re.compile(r"(?:phòng\s+(?:số\s+|id\s+)?#?|#)(\d+)\b(?!\s*(?:/|người|khách|đêm|ngày|giường))", re.IGNORECASE)


def _objects(data: Any) -> Iterator[dict]:
    """Mọi dict nằm trong `data`, kể cả dict lồng bên trong."""
    if isinstance(data, dict):
        yield data
        data = list(data.values())
    if isinstance(data, list):
        for item in data:
            yield from _objects(item)


def room_ids_in_chat(messages: list[BaseMessage]) -> set[int]:
    """Id các phòng đã xuất hiện: trong kết quả tra cứu, hoặc do chính khách gõ ra."""
    ids: set[int] = set()
    for message in messages:
        text = str(message.content)
        if isinstance(message, HumanMessage):
            ids.update(int(number) for number in _ROOM_NUMBER.findall(text))
        if not isinstance(message, ToolMessage):
            continue
        try:
            data = json.loads(text)
        except ValueError:
            continue  # kết quả dạng chữ, ví dụ "LỖI ..."
        for item in _objects(data):
            # Phòng nhận ra nhờ có giá mỗi đêm; đơn đặt phòng thì có trường roomId.
            room_id = item.get("id") if "pricePerNight" in item else item.get("roomId")
            if isinstance(room_id, int):
                ids.add(room_id)
    return ids


async def booking_problem(args: dict, messages: list[BaseMessage], client: BackendClient) -> str | None:
    """Lý do chưa thể đặt phòng, viết cho LLM đọc; None nếu đặt được. Chỉ đọc dữ liệu."""
    room_id = args.get("room_id")
    if room_id not in room_ids_in_chat(messages):  # LLM đôi khi tự nghĩ ra một id
        return f"LỖI UNKNOWN_ROOM: Chưa tra cứu phòng #{room_id}. Gọi search_rooms với name là tên phòng hoặc homestay để lấy đúng id."

    dates = {"checkIn": str(args.get("check_in")), "checkOut": str(args.get("check_out"))}
    room, stay = await asyncio.gather(
        client.get(f"{API}/rooms/{room_id}"),
        client.get(f"{API}/rooms/{room_id}/availability", params=dates),
    )
    for result in (room, stay):
        if 400 <= result.status < 500:  # sai phòng, sai ngày. Backend đang hỏng thì bỏ qua, lúc đặt sẽ báo sau.
            return format_error(result)

    if (stay.data or {}).get("available") is False:
        return "LỖI BOOKING_OVERLAP: Phòng không còn trống trong khoảng ngày này."
    capacity = (room.data or {}).get("capacity")
    if capacity is not None and args.get("num_guests", 0) > capacity:
        return f"LỖI OVER_CAPACITY: Phòng chỉ chứa tối đa {capacity} khách."
    return None
