import json
from datetime import date

import httpx
import pytest
import respx

from app.agent.backend_client import BackendClient
from app.agent.tools.common import common_tools
from app.agent.tools.deps import ToolDeps
from app.agent.tools.guest import guest_tools
from app.agent.tools.summaries import summarize_action
from app.rag.models import RetrievedChunk
from app.rag.reranker import IdentityReranker
from tests.fakes import FakeRetriever

BASE = "http://backend"
API = f"{BASE}/api/v1"


def _deps(token: str | None = "tok", chunks=None) -> ToolDeps:
    return ToolDeps(client=BackendClient(BASE, token), retriever=FakeRetriever(chunks), reranker=IdentityReranker())


def _tool(deps: ToolDeps, name: str):
    tools = {t.name: t for t in common_tools(deps) + guest_tools(deps)}
    return tools[name]


def test_tool_names_and_vietnamese_descriptions():
    deps = _deps()
    assert [t.name for t in common_tools(deps)] == ["search_knowledge", "search_rooms", "get_homestay_detail", "get_room_detail", "check_availability"]
    assert [t.name for t in guest_tools(deps)] == ["create_booking", "list_my_bookings", "get_booking", "update_booking", "cancel_booking", "create_review"]
    assert all(t.description and t.args_schema for t in common_tools(deps) + guest_tools(deps))


@respx.mock
async def test_search_rooms_builds_backend_query():
    route = respx.get(
        f"{API}/rooms/search",
        params={"province": "Đà Lạt", "checkIn": "2026-12-20", "checkOut": "2026-12-22", "amenities": "wifi,pool", "limit": "5"},
    ).mock(return_value=httpx.Response(200, json={"data": [{"id": 12, "name": "Deluxe Đồi Thông"}], "meta": {"total": 16}}))
    out = await _tool(_deps(), "search_rooms").ainvoke(
        {"province": "Đà Lạt", "check_in": date(2026, 12, 20), "check_out": date(2026, 12, 22), "amenities": ["wifi", "pool"]}
    )
    assert route.called
    assert set(dict(route.calls.last.request.url.params)) == {"province", "checkIn", "checkOut", "amenities", "limit"}
    # total: số phòng tìm được, nhiều hơn số phòng trả về
    assert json.loads(out) == {"total": 16, "rooms": [{"id": 12, "name": "Deluxe Đồi Thông"}]}
    assert "Đồi Thông" in out  # ensure_ascii=False


@respx.mock
async def test_search_rooms_can_sort_by_price_and_find_by_name():
    route = respx.get(f"{API}/rooms/search").mock(return_value=httpx.Response(200, json={"data": [], "meta": {"total": 0}}))
    await _tool(_deps(), "search_rooms").ainvoke({"name": "Gác mái", "sort": "price_asc"})
    params = route.calls.last.request.url.params
    assert (params["q"], params["sort"]) == ("Gác mái", "price_asc")


@respx.mock
async def test_update_booking_202_reports_a_request_not_a_change():
    change = {"checkIn": "2026-12-25", "checkOut": "2026-12-27", "numGuests": 2, "totalPrice": 1200000}
    respx.patch(f"{API}/bookings/31").mock(return_value=httpx.Response(202, json={"data": {"id": 31, "dateChangeRequest": change}}))
    out = await _tool(_deps(), "update_booking").ainvoke({"booking_id": 31, "check_in": "2026-12-25", "check_out": "2026-12-27"})
    assert out.startswith("ĐÃ GỬI YÊU CẦU ĐỔI NGÀY đơn #31") and "1200000" in out


def test_search_rooms_rejects_unknown_amenity():
    with pytest.raises(Exception):
        _tool(_deps(), "search_rooms").args_schema.model_validate({"amenities": ["jacuzzi"]})


@respx.mock
async def test_authorization_header_is_sent_with_token():
    route = respx.get(f"{API}/bookings/mine").mock(return_value=httpx.Response(200, json={"data": []}))
    await _tool(_deps("user-jwt"), "list_my_bookings").ainvoke({})
    assert route.calls.last.request.headers["Authorization"] == "Bearer user-jwt"


@respx.mock
async def test_create_booking_overlap_becomes_error_string():
    route = respx.post(f"{API}/bookings").mock(
        return_value=httpx.Response(409, json={"error": {"code": "BOOKING_OVERLAP", "message": "Phòng đã có người đặt"}})
    )
    out = await _tool(_deps(), "create_booking").ainvoke(
        {"room_id": 12, "check_in": "2026-12-20", "check_out": "2026-12-22", "num_guests": 2}
    )
    assert out.startswith("LỖI BOOKING_OVERLAP")
    assert json.loads(route.calls.last.request.content) == {"roomId": 12, "checkIn": "2026-12-20", "checkOut": "2026-12-22", "numGuests": 2}


@respx.mock
async def test_get_booking_by_code_not_found():
    respx.get(f"{API}/bookings/HS7K2P9Q").mock(
        return_value=httpx.Response(404, json={"error": {"code": "NOT_FOUND", "message": "Không tìm thấy đơn đặt phòng"}})
    )
    out = await _tool(_deps(), "get_booking").ainvoke({"booking_ref": "hs7k2p9q"})
    assert out.startswith("LỖI NOT_FOUND")


async def test_get_booking_rejects_malformed_ref_without_calling_backend():
    out = await _tool(_deps(), "get_booking").ainvoke({"booking_ref": "../admin"})
    assert out.startswith("LỖI")


@respx.mock
async def test_backend_down_is_reported_not_raised():
    respx.get(f"{API}/rooms/7").mock(side_effect=httpx.ConnectError("refused"))
    out = await _tool(_deps(), "get_room_detail").ainvoke({"room_id": 7})
    assert out.startswith("LỖI BACKEND_UNAVAILABLE")


@respx.mock
async def test_late_cancel_202_reports_request_sent():
    respx.post(f"{API}/bookings/31/cancel").mock(
        return_value=httpx.Response(202, json={"data": {"status": "pending_approval", "approvalRequest": {"id": 5}}})
    )
    out = await _tool(_deps(), "cancel_booking").ainvoke({"booking_id": 31, "reason": "bận"})
    assert "ĐÃ GỬI YÊU CẦU HỦY MUỘN #31" in out


@respx.mock
async def test_cancel_200_reports_cancelled():
    respx.post(f"{API}/bookings/31/cancel").mock(return_value=httpx.Response(200, json={"data": {"status": "cancelled", "booking": {"id": 31}}}))
    out = await _tool(_deps(), "cancel_booking").ainvoke({"booking_id": 31})
    assert "ĐÃ HỦY" in out and "HỦY MUỘN" not in out


@respx.mock
async def test_update_booking_sends_only_given_fields():
    route = respx.patch(f"{API}/bookings/31").mock(return_value=httpx.Response(200, json={"data": {"id": 31}}))
    await _tool(_deps(), "update_booking").ainvoke({"booking_id": 31, "num_guests": 3})
    assert json.loads(route.calls.last.request.content) == {"numGuests": 3}


async def test_search_knowledge_returns_numbered_chunks():
    chunks = [RetrievedChunk(chunk_id=f"d{i}#0", doc_id=f"d{i}", text=f"văn bản {i}", score=1.0, metadata={"title": f"T{i}"}) for i in range(7)]
    deps = _deps(chunks=chunks)
    out = json.loads(await _tool(deps, "search_knowledge").ainvoke({"query": "hủy phòng", "province": "da lat"}))
    assert len(out) == 5 and out[0] == {"n": 1, "title": "T0", "text": "văn bản 0"}
    assert deps.retriever.calls[0]["filters"].province == "Đà Lạt"


@pytest.mark.parametrize(
    ("dates", "expected"),
    [
        ({"check_in": "2026-12-25"}, "đổi ngày nhận phòng thành 25/12/2026"),
        ({"check_out": "2026-12-27"}, "đổi ngày trả phòng thành 27/12/2026"),
        ({"check_in": "2026-12-25", "check_out": "2026-12-27"}, "đổi ngày từ 25/12 đến 27/12/2026"),
    ],
)
async def test_summary_update_booking_names_only_the_dates_that_change(dates, expected):
    text = await summarize_action("update_booking", {"booking_id": 7, **dates}, BackendClient(BASE, "t"))
    assert text == f"Sửa đơn đặt phòng #7: {expected}"
