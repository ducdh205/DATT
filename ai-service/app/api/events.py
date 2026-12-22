"""Đổi những gì graph phát ra thành các sự kiện gửi cho khung chat.

Graph phát ra hai loại:
- "messages": từng mẩu chữ LLM vừa viết          → EventMapper.on_token
- "updates": phần state mỗi node trả về khi xong → EventMapper.on_update

Sự kiện gửi cho khung chat: token (thêm chữ), replace (thay cả câu trả lời), tool_start, tool_end, rooms (thẻ phòng),
sources (nguồn), booking (đơn vừa đặt), confirm_required (thẻ xác nhận), error, done.
"""

import json
import time
from typing import Any

from langchain_core.messages import AIMessage, BaseMessage, ToolMessage

from app.agent.hitl import confirm_value
from app.agent.messages import message_text
from app.agent.replies import CANCELLED_TOOL_RESULT
from app.agent.tools.common import parse_passages
from app.agent.tools.registry import tool_label
from app.chatlog import RunStats

# Các node mà chữ LLM viết ra là dành cho người dùng (router, rewrite cũng gọi LLM nhưng chỉ dùng nội bộ).
STREAMED_NODES = {"answer", "chitchat", "agent"}
# Các node có thể trả về câu trả lời, gồm cả câu viết sẵn không qua LLM.
REPLY_NODES = STREAMED_NODES | {"refuse", "out_of_scope", "cache_lookup"}

Event = dict[str, Any]


def make_event(name: str, data: dict) -> Event:
    return {"event": name, "data": data}


def confirm_payload(value: dict) -> dict:
    """ConfirmRequest theo kiểu tên trường của frontend (camelCase)."""
    actions = [
        {
            "toolCallId": action.get("tool_call_id"),
            "tool": action.get("tool"),
            "args": action.get("args") or {},
            "summary": action.get("summary"),
        }
        for action in value.get("actions", [])
    ]
    return {"actions": actions}


def source_payload(source: Any) -> dict:
    data = source.model_dump() if hasattr(source, "model_dump") else dict(source)
    return {"docId": data.get("doc_id"), "title": data.get("title"), "homestayId": data.get("homestay_id")}


def _parse_object(content: str) -> dict:
    try:
        data = json.loads(content)
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}


def _room_events(content: str) -> list[Event]:
    """Kết quả của search_rooms có dạng {"total": ..., "stay": {...}, "rooms": [...]}."""
    result = _parse_object(content)
    if "rooms" not in result:
        return []
    return [make_event("rooms", {"items": result["rooms"], "stay": result.get("stay")})]


def _source_events(content: str) -> list[Event]:
    """Trợ lý trích số [n] của các đoạn này, nên khung chat phải có danh sách nguồn theo đúng thứ tự đó."""
    sources = {passage["n"]: {key: passage.get(key) for key in ("docId", "title", "homestayId")} for passage in parse_passages(content)}
    return [make_event("sources", {"items": list(sources.values())})] if sources else []


def _booking_events(content: str) -> list[Event]:
    booking = _parse_object(content)
    if not booking.get("code"):
        return []
    return [make_event("booking", {key: booking.get(key) for key in ("id", "code", "status")})]


_RESULT_EVENTS = {"search_rooms": _room_events, "search_knowledge": _source_events, "create_booking": _booking_events}


def tool_result_events(message: ToolMessage) -> list[Event]:
    content = message_text(message)
    ok = not content.startswith("LỖI") and content != CANCELLED_TOOL_RESULT
    events = [make_event("tool_end", {"tool": message.name, "ok": ok})]
    if ok and message.name in _RESULT_EVENTS:
        events += _RESULT_EVENTS[message.name](content)
    return events


class EventMapper:
    """Dùng cho một lượt chat. Vừa tạo sự kiện, vừa ghi lại câu trả lời và số liệu để lưu nhật ký."""

    def __init__(self) -> None:
        self.stats = RunStats()
        self.answer = ""
        self._started_at = time.perf_counter()
        self._streamed: set[str] = set()  # các node đã gửi câu trả lời theo từng mẩu chữ

    def elapsed_ms(self) -> int:
        return int((time.perf_counter() - self._started_at) * 1000)

    def on_token(self, chunk: Any, metadata: dict) -> list[Event]:
        node = metadata.get("langgraph_node")
        if node not in STREAMED_NODES or not isinstance(chunk, BaseMessage) or chunk.type not in ("ai", "AIMessageChunk"):
            return []
        if getattr(chunk, "tool_call_chunks", None) or getattr(chunk, "tool_calls", None):
            return []  # LLM đang viết lệnh gọi công cụ, không phải lời nói với người dùng
        text = message_text(chunk)
        if not text:
            return []
        self._streamed.add(node)
        return [self._token(text)]

    def on_update(self, node: str, update: Any) -> list[Event]:
        if node == "__interrupt__":  # graph dừng lại chờ người dùng xác nhận
            values = [confirm_value(interrupt) for interrupt in update or ()]
            return [make_event("confirm_required", confirm_payload(value)) for value in values if value is not None]
        if not isinstance(update, dict):
            return []

        self._collect_stats(node, update)
        messages = update.get("messages") or []
        if node in REPLY_NODES:
            return self._reply_events(node, messages, update.get("sources"))
        if node == "tools":
            return [event for message in messages if isinstance(message, ToolMessage) for event in tool_result_events(message)]
        if node == "output_guard":
            return [self._replace(message_text(message)) for message in messages if isinstance(message, AIMessage)]
        return []

    def _reply_events(self, node: str, messages: list[BaseMessage], sources: list | None) -> list[Event]:
        events: list[Event] = []
        for message in messages:
            if not isinstance(message, AIMessage):
                continue
            text = message_text(message)
            if message.tool_calls:
                events += [make_event("tool_start", {"tool": call["name"], "label": tool_label(call["name"])}) for call in message.tool_calls]
            elif text and node not in self._streamed:  # đã gửi từng mẩu rồi thì không gửi lại
                events.append(self._token(text))
        self._streamed.discard(node)
        if sources:
            events.append(make_event("sources", {"items": [source_payload(source) for source in sources]}))
        return events

    def _token(self, text: str) -> Event:
        self.answer += text
        if self.stats.first_token_ms is None:
            self.stats.first_token_ms = self.elapsed_ms()
        return make_event("token", {"text": text})

    def _replace(self, text: str) -> Event:
        self.answer = text
        return make_event("replace", {"text": text})

    def _collect_stats(self, node: str, update: dict) -> None:
        if node == "router" and update.get("intent"):
            self.stats.intent = update["intent"]
        if "cached" in (update.get("flags") or []):
            self.stats.cached = True
        for message in update.get("messages") or []:
            if isinstance(message, AIMessage):
                usage = message.usage_metadata or {}
                self.stats.tools_called += [call["name"] for call in message.tool_calls]
                self.stats.tokens_in += int(usage.get("input_tokens") or 0)
                self.stats.tokens_out += int(usage.get("output_tokens") or 0)
