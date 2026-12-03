"""Graph run → typed SSE events for the chat widget.

The graph is streamed with stream_mode=["messages", "updates"]: "messages" gives LLM tokens as they are generated
(tagged with the node), "updates" gives each node's state change once it finishes.
"""

import json
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Any

from langchain_core.messages import AIMessage, BaseMessage, ToolMessage

from app.agent.nodes import CANCELLED_TOOL_RESULT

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


async def stream_run(
    graph: Any,
    graph_input: Any,
    config: dict,
    *,
    thread_id: str | None = None,
    emit_done: bool = True,
    on_finish: Callable[[], Awaitable[int | None]] | None = None,
) -> AsyncIterator[Event]:
    """Yields {"event", "data"} dicts; always ends with `done` (unless emit_done=False), even after an error."""
    mapper = _Mapper()
    try:
        async for mode, chunk in graph.astream(graph_input, config, stream_mode=["messages", "updates"]):
            if mode == "messages":
                msg, meta = chunk
                for e in mapper.message(msg, meta or {}):
                    yield e
            elif mode == "updates":
                for node, upd in (chunk or {}).items():
                    for e in mapper.update(node, upd):
                        yield e
    except Exception as e:  # noqa: BLE001 — the client must always get a terminal event
        log.exception("chat run failed")
        yield _ev("error", {"code": "INTERNAL", "message": "Trợ lý gặp lỗi, bạn thử lại sau nhé."})
        log.debug("error detail: %s", e)
    if emit_done:
        log_id = None
        if on_finish is not None:
            try:
                log_id = await on_finish()
            except Exception:  # noqa: BLE001
                log.exception("on_finish failed")
        yield _ev("done", {"threadId": thread_id, "logId": log_id})
