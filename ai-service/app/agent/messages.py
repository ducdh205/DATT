"""Các hàm nhỏ xử lý danh sách tin nhắn."""

import json
from typing import Any

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, ToolMessage

HISTORY_TURNS = 6
SHORT_HISTORY_TURNS = 3  # cho các prompt không dùng công cụ


def message_text(message: BaseMessage) -> str:
    """Phần chữ của tin nhắn. Có nhà cung cấp trả về list [{"type": "text", "text": ...}] thay vì chuỗi."""
    if isinstance(message.content, str):
        return message.content
    return "".join(part.get("text", "") for part in message.content if isinstance(part, dict))


def last_human_index(messages: list[BaseMessage]) -> int:
    for index in range(len(messages) - 1, -1, -1):
        if isinstance(messages[index], HumanMessage):
            return index
    return 0


def last_question(messages: list[BaseMessage]) -> str:
    return str(messages[last_human_index(messages)].content)


def before_question(messages: list[BaseMessage]) -> list[BaseMessage]:
    """Lịch sử trước câu hỏi hiện tại."""
    return messages[: last_human_index(messages)]


def recent_turns(messages: list[BaseMessage], turns: int = HISTORY_TURNS) -> list[BaseMessage]:
    """Vài lượt chat gần nhất. Luôn cắt ngay trước tin của người dùng, để lệnh gọi công cụ không bị tách khỏi kết quả của nó."""
    turn_starts = [index for index, message in enumerate(messages) if isinstance(message, HumanMessage)]
    if len(turn_starts) <= turns:
        return list(messages)
    return list(messages[turn_starts[-turns] :])


# ----- Rút gọn lịch sử trước khi gửi cho LLM -----
# Groq miễn phí chỉ nhận khoảng 7.000 token mỗi yêu cầu. Lời dặn và mô tả công cụ đã chiếm 3.000-4.000 token,
# phần còn lại dành cho lịch sử: 7.000 ký tự tiếng Việt là khoảng 2.800 token.
HISTORY_CHARS = 7000
FULL_TEXT = 1500  # đủ cho một đoạn tài liệu
SHORT_TEXT = 80  # đủ để nhận ra đó là gì

# Những trường LLM không cần để trả lời.
_UNUSED_FIELDS = {"coverImage", "images", "createdAt", "updatedAt", "lat", "lng", "hostId", "guestId", "sortOrder", "docId", "stay"}


def _shrink(data: Any, max_text: int) -> Any:
    """Bỏ trường thừa và trường rỗng, cắt ngắn các đoạn chữ dài."""
    if isinstance(data, str) and len(data) > max_text:
        return data[:max_text] + "…"
    if isinstance(data, list):
        return [_shrink(item, max_text) for item in data]
    if isinstance(data, dict):
        return {key: _shrink(value, max_text) for key, value in data.items() if key not in _UNUSED_FIELDS and value is not None}
    return data


def _shrink_message(message: BaseMessage, max_text: int) -> BaseMessage:
    """Chỉ rút gọn kết quả công cụ. Trả về bản sao: tin gốc trong state còn cần để hiện thẻ phòng và kiểm tra giá."""
    if not isinstance(message, ToolMessage):
        return message
    try:
        data = json.loads(message_text(message))
    except ValueError:
        return message  # kết quả dạng chữ vốn đã ngắn
    content = json.dumps(_shrink(data, max_text), ensure_ascii=False, separators=(",", ":"))
    return message.model_copy(update={"content": content})


def message_size(message: BaseMessage) -> int:
    calls = getattr(message, "tool_calls", None) or []
    return len(message_text(message)) + sum(len(json.dumps(call["args"], ensure_ascii=False)) for call in calls)


def _size(messages: list[BaseMessage]) -> int:
    return sum(message_size(message) for message in messages)


def _shrink_current_turn(turn: list[BaseMessage]) -> list[BaseMessage]:
    """Lượt đang trả lời: giữ đầy đủ. Nếu đã tra cứu quá nhiều thì chỉ giữ đầy đủ kết quả của lần tra mới nhất."""
    full = [_shrink_message(message, FULL_TEXT) for message in turn]
    if _size(full) <= HISTORY_CHARS:
        return full
    last_reply = max((index for index, message in enumerate(turn) if isinstance(message, AIMessage)), default=0)
    return [_shrink_message(message, SHORT_TEXT) for message in turn[:last_reply]] + full[last_reply:]


def _without_unfinished_calls(messages: list[BaseMessage]) -> list[BaseMessage]:
    """Khách bấm Dừng hoặc đóng trang giữa chừng thì lệnh gọi công cụ không có kết quả, và nhà cung cấp LLM sẽ báo lỗi."""
    answered = {message.tool_call_id for message in messages if isinstance(message, ToolMessage)}
    return [message for message in messages if all(call["id"] in answered for call in getattr(message, "tool_calls", None) or [])]


def history_for_llm(messages: list[BaseMessage]) -> list[BaseMessage]:
    """Lượt đang trả lời, cộng các lượt trước đó chừng nào còn đủ chỗ (lượt mới được ưu tiên)."""
    recent = recent_turns(_without_unfinished_calls(messages))
    current_start = last_human_index(recent)
    result = _shrink_current_turn(recent[current_start:])
    older = [_shrink_message(message, SHORT_TEXT) for message in recent[:current_start]]
    while older:
        start = last_human_index(older)
        turn = older[start:]
        if _size(turn) + _size(result) > HISTORY_CHARS:
            break  # bỏ cả lượt, để lệnh gọi công cụ không bị tách khỏi kết quả của nó
        result = turn + result
        older = older[:start]
    return result


def dialogue(messages: list[BaseMessage]) -> list[BaseMessage]:
    """Chỉ giữ lời người dùng và lời trợ lý, bỏ các tin gọi công cụ và kết quả công cụ."""
    result: list[BaseMessage] = []
    for message in messages:
        if isinstance(message, HumanMessage):
            result.append(HumanMessage(str(message.content)))
        elif isinstance(message, AIMessage) and message.content and not message.tool_calls:
            result.append(AIMessage(str(message.content)))
    return result


def plain_reply(reply: BaseMessage) -> AIMessage:
    """Câu trả lời chỉ gồm chữ. Phải giữ nguyên id: langgraph dựa vào id để biết câu này đã gửi cho
    người dùng rồi, id mới sẽ làm câu trả lời hiện hai lần."""
    return AIMessage(content=message_text(reply), id=reply.id, usage_metadata=getattr(reply, "usage_metadata", None))


# LLM đôi khi chèn ký tự vô hình vào tham số, ví dụ "\u200b2026-12-20", làm hỏng việc đọc ngày và số.
_INVISIBLE = dict.fromkeys(map(ord, "\u200b\u200c\u200d\u2060\ufeff\u00ad"))


def _strip_invisible(value: Any) -> Any:
    if isinstance(value, str):
        return value.translate(_INVISIBLE).strip()
    if isinstance(value, dict):
        return {key: _strip_invisible(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_strip_invisible(item) for item in value]
    return value


def clean_tool_calls(reply: BaseMessage) -> BaseMessage:
    """Xóa ký tự vô hình trong tham số của các lệnh gọi công cụ."""
    calls = getattr(reply, "tool_calls", None)
    if not calls:
        return reply
    cleaned = [{**call, "args": _strip_invisible(call["args"])} for call in calls]
    return reply.model_copy(update={"tool_calls": cleaned})
