"""Dựng lại cuộc trò chuyện đã lưu, để khách tải lại trang vẫn thấy thẻ phòng, nguồn, mã đơn và nút đánh giá."""

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, ToolMessage

from app.agent.messages import message_text
from app.api.events import source_payload, tool_result_events


def _attach_tool_result(extras: dict, message: ToolMessage) -> None:
    """Ghi vào `extras` những gì khung chat đã hiện từ kết quả công cụ này."""
    for event in tool_result_events(message):
        if event["event"] == "rooms":
            extras.update(rooms=event["data"]["items"], stay=event["data"]["stay"])
        elif event["event"] == "sources":
            extras["sources"] = [*extras.get("sources", []), *event["data"]["items"]]
        elif event["event"] == "booking":
            extras["booking"] = event["data"]


def _attach_log(reply: dict, logs: list[dict]) -> None:
    """Tìm dòng nhật ký của câu trả lời (cần id để đánh giá). Mỗi dòng chỉ dùng một lần, nên lấy ra khỏi `logs`.

    Nhật ký có thể dài hơn: nó gồm cả câu trợ lý nói trước khi gọi công cụ.
    """
    for index, log in enumerate(logs):
        if log["answer"].strip().endswith(reply["content"].strip()):
            reply.update(logId=log["id"], feedback=log["feedback"])
            del logs[: index + 1]
            return


def thread_messages(saved: list[BaseMessage], logs: list[dict]) -> list[dict]:
    logs = list(logs)
    result: list[dict] = []
    extras: dict = {}
    for message in saved:
        if isinstance(message, HumanMessage):
            extras = {}
            result.append({"role": "user", "content": message_text(message)})
        elif isinstance(message, ToolMessage):
            _attach_tool_result(extras, message)
        elif isinstance(message, AIMessage) and message_text(message) and not message.tool_calls:
            sources = message.additional_kwargs.get("sources")
            if sources:
                extras["sources"] = [source_payload(source) for source in sources]
            reply = {"role": "assistant", "content": message_text(message), **extras}
            _attach_log(reply, logs)
            result.append(reply)
            extras = {}
    return result
