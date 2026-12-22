import json

import httpx
import pytest
import respx

from app.agent.backend_client import BackendClient
from app.agent.tools.deps import ToolDeps
from app.agent.tools.host import host_tools
from app.agent.tools.summaries import summarize_action
from app.rag.reranker import IdentityReranker
from tests.fakes import FakeRetriever

BASE = "http://backend"
API = f"{BASE}/api/v1"


def _deps() -> ToolDeps:
    return ToolDeps(client=BackendClient(BASE, "host-jwt"), retriever=FakeRetriever(), reranker=IdentityReranker())


def _tool(name: str):
    return {t.name: t for t in host_tools(_deps())}[name]


def test_host_tool_names():
    assert [t.name for t in host_tools(_deps())] == [
        "create_homestay",
        "update_homestay",
        "create_room",
        "update_room",
        "delete_room",
        "list_host_bookings",
        "confirm_booking",
        "reject_booking",
        "get_host_stats",
    ]


def test_update_room_schema_rejects_homestay_id():
    with pytest.raises(Exception):
        _tool("update_room").args_schema.model_validate({"room_id": 12, "homestay_id": 3, "price_per_night": 800000})


@respx.mock
async def test_update_room_sends_camelcase_partial_body():
    route = respx.patch(f"{API}/rooms/12").mock(return_value=httpx.Response(200, json={"data": {"id": 12}}))
    await _tool("update_room").ainvoke({"room_id": 12, "price_per_night": 800000, "amenities": ["wifi"]})
    assert json.loads(route.calls.last.request.content) == {"pricePerNight": 800000, "amenityCodes": ["wifi"]}


@respx.mock
async def test_create_room_posts_under_homestay():
    route = respx.post(f"{API}/homestays/3/rooms").mock(return_value=httpx.Response(201, json={"data": {"id": 40}}))
    out = await _tool("create_room").ainvoke(
        {"homestay_id": 3, "name": "Phòng Gác Mái", "room_type": "double", "capacity": 2, "price_per_night": 650000, "description": "Ấm cúng"}
    )
    assert json.loads(out) == {"id": 40}
    assert json.loads(route.calls.last.request.content) == {
        "name": "Phòng Gác Mái",
        "roomType": "double",
        "capacity": 2,
        "pricePerNight": 650000,
        "description": "Ấm cúng",
    }


@respx.mock
async def test_create_homestay_camelcase():
    route = respx.post(f"{API}/homestays").mock(return_value=httpx.Response(201, json={"data": {"id": 9}}))
    await _tool("create_homestay").ainvoke(
        {"name": "Nhà Gỗ", "province": "Sa Pa", "address": "Tả Van", "description": "d", "house_rules": "r", "cancellation_policy": "strict"}
    )
    body = json.loads(route.calls.last.request.content)
    assert body["houseRules"] == "r" and body["cancellationPolicy"] == "strict" and "district" not in body


@respx.mock
async def test_delete_confirm_reject_and_list():
    d = respx.delete(f"{API}/rooms/12").mock(return_value=httpx.Response(200, json={"data": {"id": 12}}))
    c = respx.post(f"{API}/bookings/5/confirm").mock(return_value=httpx.Response(200, json={"data": {"id": 5}}))
    r = respx.post(f"{API}/bookings/6/reject").mock(return_value=httpx.Response(200, json={"data": {"id": 6}}))
    lst = respx.get(f"{API}/host/bookings", params={"status": "pending"}).mock(return_value=httpx.Response(200, json={"data": []}))
    await _tool("delete_room").ainvoke({"room_id": 12})
    await _tool("confirm_booking").ainvoke({"booking_id": 5})
    await _tool("reject_booking").ainvoke({"booking_id": 6, "reason": "Bảo trì"})
    await _tool("list_host_bookings").ainvoke({"status": "pending"})
    assert d.called and c.called and lst.called
    assert json.loads(r.calls.last.request.content) == {"reason": "Bảo trì"}


@respx.mock
async def test_summary_create_booking_with_price_and_room_name():
    respx.get(f"{API}/rooms/12/availability").mock(return_value=httpx.Response(200, json={"data": {"available": True, "nights": 2, "totalPrice": 1400000}}))
    respx.get(f"{API}/rooms/12").mock(return_value=httpx.Response(200, json={"data": {"id": 12, "name": "Deluxe Đồi Thông"}}))
    s = await summarize_action(
        "create_booking", {"room_id": 12, "check_in": "2026-12-20", "check_out": "2026-12-22", "num_guests": 2}, BackendClient(BASE, "t")
    )
    assert s == "Đặt phòng Deluxe Đồi Thông (#12) từ 20/12 đến 22/12/2026 cho 2 khách, tổng 1.400.000đ"


@respx.mock
async def test_summary_create_booking_without_price_when_backend_fails():
    respx.get(f"{API}/rooms/12/availability").mock(side_effect=httpx.ConnectError("down"))
    respx.get(f"{API}/rooms/12").mock(side_effect=httpx.ConnectError("down"))
    s = await summarize_action(
        "create_booking", {"room_id": 12, "check_in": "2026-12-20", "check_out": "2026-12-22", "num_guests": 2}, BackendClient(BASE, "t")
    )
    assert s == "Đặt phòng #12 từ 20/12 đến 22/12/2026 cho 2 khách"


@respx.mock
async def test_summary_delete_room():
    respx.get(f"{API}/rooms/12").mock(return_value=httpx.Response(200, json={"data": {"id": 12, "name": "Deluxe Đồi Thông"}}))
    assert await summarize_action("delete_room", {"room_id": 12}, BackendClient(BASE, "t")) == "Xóa phòng Deluxe Đồi Thông (#12)"


@respx.mock
async def test_summary_falls_back_to_the_booking_number_when_the_backend_fails():
    respx.get(url__startswith=f"{API}/bookings/").mock(side_effect=httpx.ConnectError("down"))
    c = BackendClient(BASE, "t")
    assert await summarize_action("cancel_booking", {"booking_id": 31, "reason": "bận"}, c) == "Hủy đơn đặt phòng #31 (lý do: bận)"
    assert await summarize_action("reject_booking", {"booking_id": 6, "reason": "Bảo trì"}, c) == "Từ chối đơn đặt phòng #6 (lý do: Bảo trì)"
    assert await summarize_action("confirm_booking", {"booking_id": 5}, c) == "Xác nhận đơn đặt phòng #5"
