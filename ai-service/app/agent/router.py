"""Phân loại ý định của tin nhắn bằng LLM nhỏ."""

import logging
from typing import Literal

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from pydantic import BaseModel, Field

from app.prompts import ROUTER_SYSTEM

log = logging.getLogger(__name__)

ROUTER_WINDOW = 4


class RouteDecision(BaseModel):
    intent: Literal["chitchat", "knowledge", "action", "out_of_scope"] = Field(description="Loại yêu cầu của tin nhắn cuối")


def route(fast_llm: BaseChatModel, messages: list[BaseMessage]) -> RouteDecision:
    """Lỗi thì chọn 'action', vì nhánh này có đủ công cụ, kể cả tra cứu tài liệu."""
    recent = [message for message in messages if message.type in ("human", "ai") and message.content][-ROUTER_WINDOW:]
    conversation = "\n".join(f"{'Người dùng' if message.type == 'human' else 'Trợ lý'}: {message.content}" for message in recent)
    try:
        output = fast_llm.with_structured_output(RouteDecision).invoke([SystemMessage(ROUTER_SYSTEM), HumanMessage(conversation)])
        return output if isinstance(output, RouteDecision) else RouteDecision.model_validate(output)
    except Exception as error:  # noqa: BLE001
        log.warning("router failed, defaulting to action: %s", error)
        return RouteDecision(intent="action")
