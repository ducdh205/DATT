"""Graph run → typed SSE events for the chat widget.

The graph is streamed with stream_mode=["messages", "updates"]: "messages" gives LLM tokens as they are generated
(tagged with the node), "updates" gives each node's state change once it finishes.
"""

import asyncio
import json
import logging
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Any, TypeVar

from langchain_core.messages import AIMessage, BaseMessage, ToolMessage

from app.agent.nodes import CANCELLED_TOOL_RESULT
from app.chatlog import RunStats
from app.metrics import observe_run

log = logging.getLogger(__name__)

TOOL_LABELS: dict[str, str] = {
    "search_knowledge": "Đang tra cứu tài liệu...",
    "search_rooms": "Đang tìm phòng phù hợp...",
    "get_homestay_detail": "Đang xem thông tin homestay...",
    "get_room_detail": "Đang xem thông tin phòng...",
    "check_availability": "Đang kiểm tra phòng trống...",
    "create_booking": "Đang tạo đơn đặt phòng...",
    "list_my_bookings": "Đang lấy danh sách đơn của bạn...",
    "get_booking": "Đang tra cứu đơn đặt phòng...",
    "update_booking": "Đang sửa đơn đặt phòng...",
    "cancel_booking": "Đang hủy đơn đặt phòng...",
    "create_homestay": "Đang tạo homestay...",
    "update_homestay": "Đang cập nhật homestay...",
    "create_room": "Đang thêm phòng...",
    "update_room": "Đang cập nhật phòng...",
    "delete_room": "Đang xóa phòng...",
    "list_host_bookings": "Đang lấy danh sách đơn...",
    "confirm_booking": "Đang xác nhận đơn...",
    "reject_booking": "Đang từ chối đơn...",
    "create_review": "Đang gửi đánh giá...",
    "get_host_stats": "Đang tổng hợp thống kê...",
}

TEXT_NODES = {"answer", "chitchat", "agent"}  # nodes whose LLM tokens are streamed to the user
FINAL_NODES = TEXT_NODES | {"refuse", "out_of_scope", "cache_lookup"}  # nodes that may add the turn's reply

Event = dict[str, Any]


def _ev(event: str, data: dict) -> Event:
    return {"event": event, "data": data}


def _camel_action(a: dict) -> dict:
    return {"toolCallId": a.get("tool_call_id"), "tool": a.get("tool"), "args": a.get("args") or {}, "summary": a.get("summary")}


def confirm_payload(value: dict) -> dict:
    return {"actions": [_camel_action(a) for a in value.get("actions", [])]}


def source_payload(s: Any) -> dict:
    d = s.model_dump() if hasattr(s, "model_dump") else dict(s)
    return {"docId": d.get("doc_id"), "title": d.get("title"), "homestayId": d.get("homestay_id")}


def _text(m: BaseMessage) -> str:
    return m.content if isinstance(m.content, str) else "".join(p.get("text", "") for p in m.content if isinstance(p, dict))


def tool_ok(content: str) -> bool:
    return not content.startswith("LỖI") and content != CANCELLED_TOOL_RESULT


def _tool_events(msgs: list[BaseMessage]) -> list[Event]:
    out: list[Event] = []
    for m in msgs:
        if not isinstance(m, ToolMessage):
            continue
        content = _text(m)
        ok = tool_ok(content)
        out.append(_ev("tool_end", {"tool": m.name, "ok": ok}))
        if ok and m.name == "search_rooms":
            try:
                items = json.loads(content)
            except ValueError:
                items = None
            if isinstance(items, list):
                out.append(_ev("rooms", {"items": items}))
    return out


class _Mapper:
    def __init__(self) -> None:
        self.streamed: set[str] = set()  # nodes that already streamed tokens for their pending reply
        self.stats = RunStats()
        self.answer = ""

    def track(self, node: str, upd: Any) -> None:
        """Collect RunStats from node updates (intent, tools, cache hit, provider token usage)."""
        if not isinstance(upd, dict):
            return
        if node == "router" and upd.get("intent"):
            self.stats.intent = upd["intent"]
        if "cached" in (upd.get("flags") or []):
            self.stats.cached = True
        for m in upd.get("messages") or []:
            if isinstance(m, AIMessage):
                self.stats.tools_called += [tc["name"] for tc in m.tool_calls]
                usage = m.usage_metadata or {}
                self.stats.tokens_in += int(usage.get("input_tokens") or 0)
                self.stats.tokens_out += int(usage.get("output_tokens") or 0)

    def text_events(self, events: list[Event]) -> None:
        for e in events:
            if e["event"] == "token":
                self.answer += e["data"]["text"]
            elif e["event"] == "replace":
                self.answer = e["data"]["text"]

    def message(self, chunk: Any, meta: dict) -> list[Event]:
        node = meta.get("langgraph_node")
        if node not in TEXT_NODES or not isinstance(chunk, BaseMessage) or chunk.type not in ("ai", "AIMessageChunk"):
            return []
        if getattr(chunk, "tool_call_chunks", None) or getattr(chunk, "tool_calls", None):
            return []
        text = _text(chunk)
        if not text:
            return []
        self.streamed.add(node)
        return [_ev("token", {"text": text})]

    def update(self, node: str, upd: Any) -> list[Event]:
        if node == "__interrupt__":
            out = []
            for intr in upd or ():
                value = getattr(intr, "value", intr)
                if isinstance(value, dict) and value.get("type") == "confirm":
                    out.append(_ev("confirm_required", confirm_payload(value)))
            return out
        if not isinstance(upd, dict):
            return []
        msgs = upd.get("messages") or []
        out: list[Event] = []
        if node in FINAL_NODES:
            for m in msgs:
                if not isinstance(m, AIMessage):
                    continue
                if m.tool_calls:
                    out += [_ev("tool_start", {"tool": tc["name"], "label": TOOL_LABELS.get(tc["name"], "Đang xử lý...")}) for tc in m.tool_calls]
                elif node not in self.streamed and _text(m):
                    out.append(_ev("token", {"text": _text(m)}))
            self.streamed.discard(node)
            if upd.get("sources"):
                out.append(_ev("sources", {"items": [source_payload(s) for s in upd["sources"]]}))
        elif node == "tools":
            out += _tool_events(msgs)
        elif node == "output_guard":
            for m in msgs:
                if isinstance(m, AIMessage):
                    out.append(_ev("replace", {"text": _text(m)}))
        return out


T = TypeVar("T")
_END = object()


class _Raised:
    def __init__(self, exc: BaseException):
        self.exc = exc


async def _in_own_task(source: AsyncIterator[T]) -> AsyncIterator[T]:
    """Iterate `source` in a separate asyncio task and cancel that task when the consumer stops.

    sse_starlette cancels a response whose client went away through an anyio cancel scope, and LangGraph does not
    pass that cancellation on to the node that is running: the abandoned run went on (rerank and all) and, under
    load, queued model work for minutes. A plain task.cancel() does reach the running node."""
    queue: asyncio.Queue[Any] = asyncio.Queue()

    async def pump() -> None:
        try:
            async for item in source:
                await queue.put(item)
        except Exception as e:  # noqa: BLE001 — handed to the consumer, which decides
            await queue.put(_Raised(e))
            return
        await queue.put(_END)

    task = asyncio.create_task(pump())
    try:
        while (item := await queue.get()) is not _END:
            if isinstance(item, _Raised):
                raise item.exc
            yield item
    finally:
        if not task.done():
            task.cancel()


async def stream_run(
    graph: Any,
    graph_input: Any,
    config: dict,
    *,
    thread_id: str | None = None,
    emit_done: bool = True,
    on_finish: Callable[[RunStats, str], Awaitable[int | None]] | None = None,
) -> AsyncIterator[Event]:
    """Yields {"event", "data"} dicts; always ends with `done` (unless emit_done=False), even after an error.

    on_finish(stats, final_answer) runs before `done` (chat log); its return value is the done event's logId."""
    mapper = _Mapper()
    t0 = time.perf_counter()

    def emit(events: list[Event]) -> list[Event]:
        mapper.text_events(events)
        if mapper.stats.first_token_ms is None and any(e["event"] == "token" for e in events):
            mapper.stats.first_token_ms = int((time.perf_counter() - t0) * 1000)
        return events

    try:
        async for mode, chunk in _in_own_task(graph.astream(graph_input, config, stream_mode=["messages", "updates"])):
            if mode == "messages":
                msg, meta = chunk
                for e in emit(mapper.message(msg, meta or {})):
                    yield e
            elif mode == "updates":
                for node, upd in (chunk or {}).items():
                    mapper.track(node, upd)
                    for e in emit(mapper.update(node, upd)):
                        yield e
    except Exception as e:  # noqa: BLE001 — the client must always get a terminal event
        log.exception("chat run failed")
        mapper.stats.error = True
        yield _ev("error", {"code": "INTERNAL", "message": "Trợ lý gặp lỗi, bạn thử lại sau nhé."})
        log.debug("error detail: %s", e)
    mapper.stats.latency_ms = int((time.perf_counter() - t0) * 1000)
    if not emit_done:
        return
    observe_run(mapper.stats)
    log_id = None
    if on_finish is not None:
        try:
            log_id = await on_finish(mapper.stats, mapper.answer)
        except Exception:  # noqa: BLE001
            log.exception("on_finish failed")
    yield _ev(
        "done",
        {"threadId": thread_id, "logId": log_id, "firstTokenMs": mapper.stats.first_token_ms, "latencyMs": mapper.stats.latency_ms},
    )
