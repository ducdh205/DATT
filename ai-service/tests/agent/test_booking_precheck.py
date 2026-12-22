"""Thẻ "Đặt phòng" chỉ được hiện khi phòng có thật trong cuộc trò chuyện và còn đặt được."""

import httpx
import pytest
import respx
from langchain_core.messages import AIMessage, HumanMessage

from app.agent.hitl import get_pending_confirm
from app.agent.nodes.booking_check import room_ids_in_chat
from app.agent.router import RouteDecision
from tests.agent.graph_helpers import API, call, cfg, make

STAY = {"check_in": "2026-12-25", "check_out": "2026-12-27", "num_guests": 2}
ROOM = {"id": 12, "name": "Gác mái", "capacity": 2, "pricePerNight": 700000, "homestay": {"id": 3, "name": "Rừng Thông", "province": "Đà Lạt"}}


def _backend(room: dict | None = ROOM, stay: httpx.Response | None = None):
    room_reply = httpx.Response(200, json={"data": room}) if room else _error(404, "NOT_FOUND")
    respx.get(f"{API}/rooms/12").mock(return_value=room_reply)
    respx.get(f"{API}/rooms/12/availability").mock(return_value=stay or _stay(available=True))


def _stay(available: bool) -> httpx.Response:
    return httpx.Response(200, json={"data": {"available": available, "nights": 2, "totalPrice": 1400000}})


def _error(status: int, code: str) -> httpx.Response:
    return httpx.Response(status, json={"error": {"code": code, "message": "x"}})


async def _ask(text: str, *before: AIMessage, args: dict = STAY):
    """Khách nhắn `text`, trợ lý gọi các công cụ `before` rồi gọi create_booking cho phòng 12."""
    harness = make(
        fast=[RouteDecision(intent="action")],
        main=[*before, call("create_booking", {"room_id": 12, **args}, "b1"), AIMessage("Phòng này chưa đặt được.")],
    )
    config = cfg("t-check", token="guest-jwt", role="guest")
    await harness.graph.ainvoke({"messages": [HumanMessage(text)]}, config)
    return harness, await get_pending_confirm(harness.graph, config)


def _last_tool_result(harness) -> str:
    return harness.main.calls[-1][-1].content


@respx.mock
async def test_room_never_seen_in_the_chat_is_not_offered():
    _backend()
    harness, card = await _ask("đặt giúp mình phòng Gác mái cho 12 khách")
    assert card is None
    assert _last_tool_result(harness).startswith("LỖI UNKNOWN_ROOM")


@respx.mock
async def test_room_found_by_search_is_offered_with_its_homestay_and_price():
    _backend()
    respx.get(f"{API}/rooms/search").mock(return_value=httpx.Response(200, json={"data": [ROOM], "meta": {"total": 1}}))
    _, card = await _ask("đặt giúp mình phòng Gác mái", call("search_rooms", {"name": "Gác mái"}, "s1"))
    assert card.actions[0].summary == "Đặt phòng Gác mái (#12) của Rừng Thông, Đà Lạt từ 25/12 đến 27/12/2026 cho 2 khách, tổng 1.400.000đ"


@pytest.mark.parametrize(
    ("stay", "code"),
    [(_stay(available=False), "BOOKING_OVERLAP"), (_error(400, "INVALID_DATES"), "INVALID_DATES")],
)
@respx.mock
async def test_taken_room_or_past_dates_show_no_card(stay, code):
    _backend(stay=stay)
    harness, card = await _ask("đặt phòng 12")
    assert card is None
    assert _last_tool_result(harness).startswith(f"LỖI {code}")


@respx.mock
async def test_too_many_guests_shows_no_card():
    _backend()
    harness, card = await _ask("đặt phòng 12", args={**STAY, "num_guests": 5})
    assert card is None
    assert _last_tool_result(harness).startswith("LỖI OVER_CAPACITY")


@respx.mock
async def test_unknown_room_id_shows_no_card():
    _backend(room=None)
    harness, card = await _ask("đặt phòng 12")
    assert card is None
    assert _last_tool_result(harness).startswith("LỖI NOT_FOUND")


@pytest.mark.parametrize(
    ("text", "ids"),
    [
        ("đặt phòng 12 nhé", {12}),
        ("Đặt phòng số 12 và phòng #15", {12, 15}),
        ("đặt phòng 2 người từ 25/12", set()),
        ("cần phòng 20/12 cho 4 khách", set()),
    ],
)
def test_room_numbers_typed_by_the_user(text, ids):
    assert room_ids_in_chat([HumanMessage(text)]) == ids
