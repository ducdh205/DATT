"""Phân loại ý định, trò chuyện xã giao, từ chối việc ngoài phạm vi và ghi nhớ sở thích."""

import asyncio

from langchain_core.messages import AIMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langgraph.store.base import BaseStore

from app.agent.context import GraphDeps, tag_current_run, user_info
from app.agent.guardrails import InputCheck
from app.agent.memory import extract_profile, load_profile, save_profile
from app.agent.messages import SHORT_HISTORY_TURNS, dialogue, message_text, plain_reply, recent_turns
from app.agent.replies import CANCELLED_REPLY, OUT_OF_SCOPE_REPLY
from app.agent.router import route
from app.agent.state import AgentState, as_model
from app.prompts import CHITCHAT_SYSTEM

MEMORY_WINDOW = 4


async def out_of_scope(state: AgentState) -> dict:
    return {"messages": [AIMessage(OUT_OF_SCOPE_REPLY)]}


class TalkNodes:
    def __init__(self, deps: GraphDeps):
        self.deps = deps

    async def router(self, state: AgentState) -> dict:
        decision = await asyncio.to_thread(route, self.deps.fast_llm, state["messages"])
        tag_current_run(intent=decision.intent)
        return {"intent": decision.intent}

    async def chitchat(self, state: AgentState) -> dict:
        history = dialogue(recent_turns(state["messages"], SHORT_HISTORY_TURNS))
        reply = await self.deps.main_llm.ainvoke([SystemMessage(CHITCHAT_SYSTEM), *history])
        return {"messages": [plain_reply(reply)]}

    async def memory_update(self, state: AgentState, config: RunnableConfig, *, store: BaseStore) -> dict:
        """Node cuối: ghi nhớ sở thích khách vừa nói (chỉ với người đã đăng nhập và tin nhắn hợp lệ)."""
        user_id = user_info(config).get("user_id")
        guard = as_model(state.get("guard"), InputCheck)
        if user_id is None or (guard is not None and not guard.allowed):
            return {}
        if message_text(state["messages"][-1]) == CANCELLED_REPLY:
            return {}  # khách chỉ bấm "Để sau", không nói thêm gì để ghi nhớ
        recent = dialogue(state["messages"])[-MEMORY_WINDOW:]
        current = await load_profile(store, user_id)
        updated = await extract_profile(self.deps.fast_llm, current, recent)
        if updated != current:
            await save_profile(store, user_id, updated)
        return {"profile": updated.model_dump()}
