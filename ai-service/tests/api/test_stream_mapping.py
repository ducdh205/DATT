from types import SimpleNamespace

import pytest
from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage, ToolMessage

from app.agent.replies import OUT_OF_SCOPE_REPLY
from app.agent.router import RouteDecision
from app.agent.tools.registry import TOOLS, build_tools
from app.api.stream import stream_run
from app.rag.answer import Source
from app.rag.models import RewrittenQuery
from tests.agent.graph_helpers import cfg, chunk, make

AGENT = {"langgraph_node": "agent"}


class FakeGraph:
    def __init__(self, items, fail: Exception | None = None):
        self.items, self.fail = items, fail

    async def astream(self, graph_input, config, stream_mode):
        assert stream_mode == ["messages", "updates"]
        for it in self.items:
            yield it
        if self.fail:
            raise self.fail


async def _run(items, fail=None):
    return [e async for e in stream_run(FakeGraph(items, fail), {}, {}, thread_id="th-1")]


def _tc(name: str, cid: str = "c1") -> dict:
    return {"name": name, "args": {}, "id": cid, "type": "tool_call"}


async def test_tokens_tool_lifecycle_rooms_done_in_order():
    events = await _run(
        [
            ("messages", (AIMessageChunk(content="Để mình"), AGENT)),
            ("messages", (AIMessageChunk(content=" tìm"), AGENT)),
            ("messages", (AIMessageChunk(content="", tool_call_chunks=[{"name": "search_rooms", "args": "", "id": "c1", "index": 0}]), AGENT)),
            ("messages", (AIMessageChunk(content='{"intent":"action"}'), {"langgraph_node": "router"})),
            ("updates", {"router": {"intent": "action"}}),
            ("updates", {"agent": {"messages": [AIMessage(content="Để mình tìm", tool_calls=[_tc("search_rooms")])]}}),
            ("updates", {"confirm_gate": None}),
            ("updates", {"tools": {"messages": [ToolMessage('{"total":16,"stay":{"checkIn":"2026-12-26"},"rooms":[{"id":12,"name":"Deluxe"}]}', name="search_rooms", tool_call_id="c1")], "tool_rounds": 1}}),
        ]
    )
    assert [e["event"] for e in events] == ["token", "token", "tool_start", "tool_end", "rooms", "done"]
    assert events[0]["data"] == {"text": "Để mình"}
    assert events[2]["data"] == {"tool": "search_rooms", "label": TOOLS["search_rooms"].label}
    assert events[3]["data"] == {"tool": "search_rooms", "ok": True}
    assert events[4]["data"] == {"items": [{"id": 12, "name": "Deluxe"}], "stay": {"checkIn": "2026-12-26"}}
    done = events[5]["data"]
    assert (done["threadId"], done["logId"]) == ("th-1", None)
    assert isinstance(done["firstTokenMs"], int) and done["latencyMs"] >= done["firstTokenMs"]


async def test_unstreamed_final_message_is_sent_as_one_token():
    events = await _run([("updates", {"out_of_scope": {"messages": [AIMessage(OUT_OF_SCOPE_REPLY)]}})])
    assert events[0] == {"event": "token", "data": {"text": OUT_OF_SCOPE_REPLY}}


async def test_streamed_answer_is_not_repeated_and_sources_follow():
    events = await _run(
        [
            ("messages", (AIMessageChunk(content="Có [1]."), {"langgraph_node": "answer"})),
            ("updates", {"answer": {"messages": [AIMessage("Có [1].")], "sources": [Source(doc_id="homestay:1", title="T", homestay_id=1)]}}),
        ]
    )
    assert [e["event"] for e in events] == ["token", "sources", "done"]
    assert events[1]["data"] == {"items": [{"docId": "homestay:1", "title": "T", "homestayId": 1}]}


async def test_documents_read_by_a_tool_are_listed_as_sources():
    passages = '[{"n":1,"docId":"a","title":"A","homestayId":3,"text":"x"},{"n":1,"docId":"a","title":"A","homestayId":3,"text":"y"},{"n":2,"docId":"b","title":"B","text":"z"}]'
    events = await _run([("updates", {"tools": {"messages": [ToolMessage(passages, name="search_knowledge", tool_call_id="k1")]}})])
    assert events[1] == {
        "event": "sources",
        "data": {"items": [{"docId": "a", "title": "A", "homestayId": 3}, {"docId": "b", "title": "B", "homestayId": None}]},
    }


async def test_a_new_booking_is_announced_with_its_code():
    reply = ToolMessage('{"id":9,"code":"HS7K2P9Q","status":"pending","totalPrice":1}', name="create_booking", tool_call_id="b1")
    events = await _run([("updates", {"tools": {"messages": [reply]}})])
    assert events[1] == {"event": "booking", "data": {"id": 9, "code": "HS7K2P9Q", "status": "pending"}}


async def test_output_guard_rewrite_becomes_replace():
    events = await _run([("updates", {"output_guard": {"flags": ["unverified_price"], "messages": [AIMessage("Giá đã sửa")]}})])
    assert events[0] == {"event": "replace", "data": {"text": "Giá đã sửa"}}


async def test_interrupt_becomes_confirm_required_and_errors_are_reported():
    intr = SimpleNamespace(value={"type": "confirm", "actions": [{"tool_call_id": "d1", "tool": "delete_room", "args": {"room_id": 12}, "summary": "Xóa phòng #12"}]})
    events = await _run([("updates", {"__interrupt__": (intr,)})], fail=RuntimeError("boom"))
    assert events[0]["event"] == "confirm_required"
    assert events[0]["data"]["actions"] == [{"toolCallId": "d1", "tool": "delete_room", "args": {"room_id": 12}, "summary": "Xóa phòng #12"}]
    assert [e["event"] for e in events[1:]] == ["error", "done"]
    assert events[1]["data"]["code"] == "INTERNAL"


async def test_request_too_large_for_the_llm_asks_for_a_new_chat():
    error = RuntimeError("Request too large")
    error.status_code = 413
    events = await _run([], fail=error)
    assert events[0]["data"]["code"] == "CHAT_TOO_LONG"
    assert "cuộc trò chuyện mới" in events[0]["data"]["message"]


async def test_cancelled_or_failed_tool_is_not_ok():
    events = await _run(
        [
            ("updates", {"tools": {"messages": [ToolMessage("Người dùng đã HỦY thao tác này, KHÔNG thực hiện.", name="delete_room", tool_call_id="d1")]}}),
            ("updates", {"tools": {"messages": [ToolMessage("LỖI NOT_FOUND: x", name="get_booking", tool_call_id="g1")]}}),
        ]
    )
    assert [e["data"] for e in events if e["event"] == "tool_end"] == [{"tool": "delete_room", "ok": False}, {"tool": "get_booking", "ok": False}]


def test_every_tool_is_listed_in_the_table():
    deps = SimpleNamespace(client=None, retriever=None, reranker=None)
    names = {t.name for role in ("guest", "host") for t in build_tools(deps, role)}
    assert names == set(TOOLS)


@pytest.mark.parametrize(
    ("intent", "extra"),
    [("chitchat", []), ("knowledge", [RewrittenQuery(query="chính sách hủy")])],
)
async def test_tokens_of_chitchat_and_knowledge_replies_are_counted(intent, extra):
    reply = AIMessage("Chào bạn.", usage_metadata={"input_tokens": 120, "output_tokens": 30, "total_tokens": 150})
    h = make(main=[reply], fast=[RouteDecision(intent=intent), *extra], chunks=[chunk("faq:1")])
    logged = []

    async def on_finish(stats, answer):
        logged.append((stats.tokens_in, stats.tokens_out))

    async for _ in stream_run(h.graph, {"messages": [HumanMessage("xin chào")]}, cfg(f"usage-{intent}"), on_finish=on_finish):
        pass
    assert logged == [(120, 30)]
