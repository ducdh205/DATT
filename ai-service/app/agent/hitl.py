"""Xác nhận của người dùng (human in the loop) trước khi trợ lý thay đổi dữ liệu.

Graph dừng lại ở node confirm_gate (app/agent/nodes/action.py). File này định nghĩa nội dung thẻ xác nhận
và các hàm để API đọc thẻ đang chờ rồi cho graph chạy tiếp.
"""

from typing import Any, Literal

from langchain_core.runnables import RunnableConfig
from langgraph.types import Command
from pydantic import BaseModel


class PendingAction(BaseModel):
    tool_call_id: str
    tool: str
    args: dict
    summary: str  # câu tiếng Việt hiện trên thẻ


class ConfirmRequest(BaseModel):
    type: Literal["confirm"] = "confirm"
    actions: list[PendingAction]


def resume_input(approved: bool) -> Command:
    """Dữ liệu đưa vào graph để chạy tiếp sau khi người dùng bấm Đồng ý hoặc Hủy."""
    return Command(resume={"approved": approved})


def is_approved(decision: Any) -> bool:
    """Chỉ đúng khi nhận được True rõ ràng, mọi giá trị lạ đều coi là không đồng ý."""
    if isinstance(decision, dict):
        decision = decision.get("approved")
    return decision is True


def confirm_value(interrupt: Any) -> dict | None:
    """Nội dung thẻ xác nhận trong một interrupt của langgraph, None nếu là loại interrupt khác."""
    value = getattr(interrupt, "value", interrupt)
    if isinstance(value, dict) and value.get("type") == "confirm":
        return value
    return None


async def get_pending_confirm(graph: Any, config: RunnableConfig) -> ConfirmRequest | None:
    """Thẻ xác nhận mà cuộc trò chuyện đang chờ, nếu có."""
    snapshot = await graph.aget_state(config)
    for task in snapshot.tasks:
        for interrupt in task.interrupts:
            value = confirm_value(interrupt)
            if value is not None:
                return ConfirmRequest.model_validate(value)
    return None
