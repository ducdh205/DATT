"""Kiểm tra tin nhắn đầu vào và câu trả lời đầu ra."""

from typing import Any

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from app.agent.guardrails import InputCheck, check_input, check_output
from app.agent.messages import last_human_index
from app.agent.replies import REFUSE_REPLIES
from app.agent.state import AgentState, as_model, as_models
from app.agent.weekdays import fix_weekdays, today
from app.rag.models import RetrievedChunk


async def input_guard(state: AgentState) -> dict:
    """Node đầu tiên: kiểm tra tin nhắn và xóa dữ liệu còn lại của lượt chat trước."""
    message = state["messages"][-1]
    check = check_input(str(message.content))
    update: dict[str, Any] = {
        "guard": check,
        "intent": None,
        "rewritten": None,
        "retrieved": [],
        "sources": [],
        "tool_rounds": 0,
        "approvals": {},
        "flags": [],
    }
    if check.sanitized != message.content:
        # Cùng id thì langgraph thay tin cũ bằng tin đã che số thẻ, số CCCD.
        update["messages"] = [HumanMessage(content=check.sanitized, id=message.id)]
    return update


async def refuse(state: AgentState) -> dict:
    guard = as_model(state.get("guard"), InputCheck)
    category = guard.category if guard else "injection"
    return {"messages": [AIMessage(REFUSE_REPLIES.get(category, REFUSE_REPLIES["injection"]))]}


async def output_guard(state: AgentState) -> dict:
    """Kiểm tra câu trả lời: không lộ prompt hay token, giá tiền phải có trong dữ liệu đã tra được, thứ phải khớp ngày."""
    messages = state["messages"]
    answer = messages[-1]
    if not isinstance(answer, AIMessage):
        return {}
    flags = state.get("flags") or []

    # Tính cả câu hỏi của khách: nhắc lại "dưới 800k" mà khách vừa nói thì không phải là bịa giá.
    this_turn = messages[last_human_index(messages) :]
    evidence = [str(message.content) for message in this_turn if isinstance(message, (ToolMessage, HumanMessage))]
    evidence += [chunk.text for chunk in as_models(state.get("retrieved"), RetrievedChunk)]
    if "cached" in flags:
        evidence.append(str(answer.content))  # giá đã được kiểm tra trước khi lưu vào cache

    checked = check_output(str(answer.content), evidence)
    text = fix_weekdays(checked.text, today())
    update: dict[str, Any] = {"flags": [*flags, *checked.flags]}
    if text != answer.content:
        update["messages"] = [answer.model_copy(update={"content": text})]  # cùng id nên thay tin cũ
    return update
