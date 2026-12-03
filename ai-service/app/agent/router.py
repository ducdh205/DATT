"""Intent router on the fast model."""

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
    """Classify the last user message (with a little context). Any failure → 'action' (the agent can do everything)."""
    recent = [m for m in messages if m.type in ("human", "ai") and m.content][-ROUTER_WINDOW:]
    convo = "\n".join(f"{'Người dùng' if m.type == 'human' else 'Trợ lý'}: {m.content}" for m in recent)
    try:
        out = fast_llm.with_structured_output(RouteDecision).invoke([SystemMessage(ROUTER_SYSTEM), HumanMessage(convo)])
        return out if isinstance(out, RouteDecision) else RouteDecision.model_validate(out)
    except Exception as e:  # noqa: BLE001
        log.warning("router failed, defaulting to action: %s", e)
        return RouteDecision(intent="action")
