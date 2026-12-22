"""Các hàm nhỏ xử lý danh sách tin nhắn."""

from typing import Any

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage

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
