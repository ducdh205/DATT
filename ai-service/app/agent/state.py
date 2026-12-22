"""State: dữ liệu truyền giữa các node trong graph, được lưu xuống Redis sau mỗi bước.

Vì được lưu lại nên KHÔNG đặt token của người dùng vào đây, token chỉ nằm trong config (xem context.py)."""

from typing import Annotated, Any, TypedDict, TypeVar

from langchain_core.messages import AnyMessage
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from langgraph.graph.message import add_messages
from pydantic import BaseModel

from app.agent.guardrails import InputCheck
from app.rag.answer import Source
from app.rag.models import RetrievedChunk, RewrittenQuery

M = TypeVar("M", bound=BaseModel)


class AgentState(TypedDict, total=False):
    messages: Annotated[list[AnyMessage], add_messages]  # add_messages: tin mới được nối thêm, không ghi đè
    intent: str | None  # nhánh do router chọn
    guard: InputCheck | None  # kết quả kiểm tra tin nhắn đầu vào
    rewritten: RewrittenQuery | None  # câu hỏi đã viết lại để tìm kiếm
    retrieved: list[RetrievedChunk]  # các đoạn tài liệu tìm được
    sources: list[Source]  # nguồn hiện dưới câu trả lời
    tool_rounds: int  # số vòng gọi công cụ trong lượt này
    approvals: dict[str, bool]  # id lệnh gọi công cụ → người dùng có đồng ý không
    problems: dict[str, str]  # id lệnh gọi công cụ → lý do không chạy được, tìm ra trước khi hỏi người dùng
    profile: dict  # sở thích của khách
    flags: list[str]  # ghi chú, ví dụ "cached", "unverified_price"


# Các kiểu tự định nghĩa được phép đọc lại từ Redis. Thêm kiểu mới vào AgentState thì phải thêm vào đây.
STATE_MSGPACK_TYPES = [
    ("app.agent.guardrails", "InputCheck"),
    ("app.rag.models", "RewrittenQuery"),
    ("app.rag.models", "RetrievedChunk"),
    ("app.rag.answer", "Source"),
]


def as_model(value: Any, cls: type[M]) -> M | None:
    """Đọc một giá trị trong state thành đúng kiểu `cls`.

    Khi graph dừng lại rồi chạy tiếp, state được đọc từ Redis và đối tượng của mình biến thành dict, theo một trong hai dạng:
    - dict thường: {"query": "..."}
    - dict của langchain: {"type": "constructor", "kwargs": {"query": "..."}, ...}
    """
    if value is None or isinstance(value, cls):
        return value
    if not isinstance(value, dict):
        raise TypeError(f"cannot read {type(value).__name__} as {cls.__name__}")
    if value.get("type") == "constructor" and isinstance(value.get("kwargs"), dict):
        value = value["kwargs"]
    return cls.model_validate(value)


def as_models(values: Any, cls: type[M]) -> list[M]:
    return [as_model(value, cls) for value in values or [] if value is not None]


def make_serde() -> JsonPlusSerializer:
    return JsonPlusSerializer(allowed_msgpack_modules=STATE_MSGPACK_TYPES)
