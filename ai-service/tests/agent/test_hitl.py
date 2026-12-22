import httpx
import respx
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from app.agent.hitl import ConfirmRequest, get_pending_confirm, resume_input
from app.agent.replies import CANCELLED_REPLY
from app.agent.router import RouteDecision
from tests.agent.graph_helpers import API, cfg, make

HOST = dict(token="host-jwt", role="host", user_id=None)


def _two_calls(*calls: tuple[str, dict, str]) -> AIMessage:
    return AIMessage(content="", tool_calls=[{"name": n, "args": a, "id": i, "type": "tool_call"} for n, a, i in calls])


def _mock_room():
    respx.get(f"{API}/rooms/12").mock(return_value=httpx.Response(200, json={"data": {"id": 12, "name": "Deluxe Đồi Thông"}}))
    return respx.delete(f"{API}/rooms/12").mock(return_value=httpx.Response(200, json={"data": {"id": 12}}))


def _delete_harness(*final: str):
    return make(
        fast=[RouteDecision(intent="action")],
        main=[_two_calls(("delete_room", {"room_id": 12}, "d1")), *[AIMessage(t) for t in final]],
    )


@respx.mock
async def test_write_tool_pauses_with_one_pending_action_and_no_write():
    delete = _mock_room()
    h = _delete_harness("Đã xóa.")
    config = cfg("t-del", **HOST)
    out = await h.graph.ainvoke({"messages": [HumanMessage("xóa phòng 12")]}, config)
    assert "__interrupt__" in out
    pending = await get_pending_confirm(h.graph, config)
    assert isinstance(pending, ConfirmRequest) and len(pending.actions) == 1
    a = pending.actions[0]
    assert a.tool == "delete_room" and a.tool_call_id == "d1" and a.args == {"room_id": 12} and "#12" in a.summary
    assert not delete.called


@respx.mock
async def test_declining_changes_nothing_and_answers_without_the_llm():
    delete = _mock_room()
    h = _delete_harness()
    config = cfg("t-rej", token="host-jwt", role="host", user_id=3)
    await h.graph.ainvoke({"messages": [HumanMessage("xóa phòng 12")]}, config)
    out = await h.graph.ainvoke(resume_input(False), config)
    assert not delete.called
    assert out["messages"][-1].content == CANCELLED_REPLY
    assert len(h.main.calls) == 1 and len(h.fast.calls) == 1  # chỉ có lần gọi trước khi hiện thẻ
    assert await get_pending_confirm(h.graph, config) is None


@respx.mock
async def test_approve_calls_delete_exactly_once():
    delete = _mock_room()
    h = _delete_harness("Đã xóa phòng Deluxe Đồi Thông.")
    config = cfg("t-ok", **HOST)
    await h.graph.ainvoke({"messages": [HumanMessage("xóa phòng 12")]}, config)
    out = await h.graph.ainvoke(resume_input(True), config)
    assert delete.call_count == 1
    assert out["messages"][-1].content == "Đã xóa phòng Deluxe Đồi Thông."


@respx.mock
async def test_mixed_read_and_write_only_write_is_confirmed_and_read_runs_once():
    search = respx.get(f"{API}/rooms/search").mock(return_value=httpx.Response(200, json={"data": []}))
    respx.get(f"{API}/rooms/12").mock(return_value=httpx.Response(200, json={"data": {"id": 12, "name": "Deluxe"}}))
    respx.get(f"{API}/rooms/12/availability").mock(return_value=httpx.Response(200, json={"data": {"totalPrice": 1400000}}))
    book = respx.post(f"{API}/bookings").mock(return_value=httpx.Response(201, json={"data": {"id": 99, "code": "HSAAAAAA"}}))
    h = make(
        fast=[RouteDecision(intent="action")],
        main=[
            _two_calls(
                ("search_rooms", {"province": "Đà Lạt"}, "s1"),
                ("create_booking", {"room_id": 12, "check_in": "2026-12-20", "check_out": "2026-12-22", "num_guests": 2}, "b1"),
            ),
            AIMessage("Đã đặt phòng, mã HSAAAAAA."),
        ],
    )
    config = cfg("t-mix", token="guest-jwt", role="guest")
    await h.graph.ainvoke({"messages": [HumanMessage("đặt phòng 12")]}, config)
    pending = await get_pending_confirm(h.graph, config)
    assert [a.tool for a in pending.actions] == ["create_booking"]
    assert "1.400.000đ" in pending.actions[0].summary
    assert not search.called and not book.called
    await h.graph.ainvoke(resume_input(True), config)
    assert search.call_count == 1 and book.call_count == 1


@respx.mock
async def test_new_message_after_reject_is_handled_normally():
    delete = _mock_room()
    h = make(
        fast=[RouteDecision(intent="action"), RouteDecision(intent="chitchat")],
        main=[_two_calls(("delete_room", {"room_id": 12}, "d1")), AIMessage("Chào bạn!")],
    )
    config = cfg("t-new", **HOST)
    await h.graph.ainvoke({"messages": [HumanMessage("xóa phòng 12")]}, config)
    # the API layer: user typed instead of clicking → reject the pending action first, then send the new message
    await h.graph.ainvoke(resume_input(False), config)
    out = await h.graph.ainvoke({"messages": [HumanMessage("xin chào")]}, config)
    assert not delete.called
    assert out["messages"][-1].content == "Chào bạn!" and "__interrupt__" not in out


@respx.mock
async def test_invisible_chars_in_llm_tool_args_are_stripped_before_confirm_and_call():
    # a real model once emitted '\u200b2026-12-20' as check_in → the booking failed on date parsing
    respx.get(f"{API}/rooms/12").mock(return_value=httpx.Response(200, json={"data": {"id": 12, "name": "Deluxe"}}))
    respx.get(f"{API}/rooms/12/availability").mock(return_value=httpx.Response(200, json={"data": {"totalPrice": 1400000}}))
    book = respx.post(f"{API}/bookings").mock(return_value=httpx.Response(201, json={"data": {"id": 99, "code": "HSAAAAAA"}}))
    args = {"room_id": 12, "check_in": "\u200b2026-12-20", "check_out": "2026-12-22\ufeff", "num_guests": 2, "note": "tầng\u200d cao"}
    h = make(
        fast=[RouteDecision(intent="action")],
        main=[_two_calls(("create_booking", args, "b1")), AIMessage("Đã đặt phòng, mã HSAAAAAA.")],
    )
    config = cfg("t-zw", token="guest-jwt", role="guest")
    await h.graph.ainvoke({"messages": [HumanMessage("đặt phòng 12")]}, config)
    pending = await get_pending_confirm(h.graph, config)
    assert pending.actions[0].args["check_in"] == "2026-12-20"
    await h.graph.ainvoke(resume_input(True), config)
    assert book.call_count == 1
    sent = book.calls[0].request.read().decode()
    assert '"checkIn":"2026-12-20"' in sent.replace(" ", "") and '"checkOut":"2026-12-22"' in sent.replace(" ", "")
    assert "​" not in sent and "‍" not in sent and "\\u200" not in sent
