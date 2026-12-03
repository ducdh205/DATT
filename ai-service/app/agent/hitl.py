"""Human-in-the-loop (level 1): every write tool call of a turn is confirmed by the user in one interrupt."""

import asyncio
from typing import Any, Literal

from langchain_core.runnables import RunnableConfig
from langgraph.types import Command, interrupt
from pydantic import BaseModel

from app.agent.nodes import GraphDeps, backend_client, tools_for
from app.agent.state import AgentState
from app.agent.tools.registry import WRITE_TOOLS
from app.agent.tools.summaries import summarize_action


class PendingAction(BaseModel):
    tool_call_id: str
    tool: str
    args: dict
    summary: str


class ConfirmRequest(BaseModel):
    type: Literal["confirm"] = "confirm"
    actions: list[PendingAction]


def _approved(decision: Any) -> bool:
    if isinstance(decision, dict):
        return decision.get("approved") is True
    return decision is True


def make_confirm_gate(deps: GraphDeps):
    async def confirm_gate(state: AgentState, config: RunnableConfig) -> dict:
        """Pauses once for all write calls of the last AIMessage. Everything before interrupt() is read-only
        (summaries only GET), so re-running this node on resume is safe."""
        # a write tool this role does not have is never confirmed: the tools node answers it with UNKNOWN_TOOL
        available = {t.name for t in tools_for(deps, config)}
        calls = [tc for tc in state["messages"][-1].tool_calls if tc["name"] in WRITE_TOOLS and tc["name"] in available]
        if not calls:
            return {}
        client = backend_client(deps, config)
        summaries = await asyncio.gather(*(summarize_action(tc["name"], tc["args"], client) for tc in calls))
        actions = [
            PendingAction(tool_call_id=tc["id"], tool=tc["name"], args=tc["args"], summary=summary)
            for tc, summary in zip(calls, summaries, strict=True)
        ]
        decision = interrupt(ConfirmRequest(actions=actions).model_dump())
        ok = _approved(decision)
        return {"approvals": {**(state.get("approvals") or {}), **{a.tool_call_id: ok for a in actions}}}

    return confirm_gate


def confirm_value(intr: Any) -> dict | None:
    """The ConfirmRequest dict carried by a langgraph interrupt, or None for any other interrupt."""
    value = getattr(intr, "value", intr)
    if isinstance(value, dict) and value.get("type") == "confirm":
        return value
    return None


async def get_pending_confirm(graph: Any, config: RunnableConfig) -> ConfirmRequest | None:
    """The confirmation the thread is waiting on, if any (for the API layer and page reloads)."""
    snapshot = await graph.aget_state(config)
    for task in snapshot.tasks:
        for intr in task.interrupts:
            value = confirm_value(intr)
            if value is not None:
                return ConfirmRequest.model_validate(value)
    return None


def resume_input(approved: bool) -> Command:
    return Command(resume={"approved": approved})
