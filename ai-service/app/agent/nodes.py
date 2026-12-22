"""Graph nodes. Per-request secrets (token) and identity come from config["configurable"], never from state."""

import asyncio
import logging
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, AnyMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.runnables import RunnableConfig
from langgraph.store.base import BaseStore
from langsmith.run_helpers import get_current_run_tree
from pydantic import SecretStr

from app.agent.backend_client import BackendClient
from app.agent.guardrails import InputCheck, check_input, check_output
from app.agent.memory import extract_profile, load_profile, save_profile
from app.agent.router import route
from app.agent.state import AgentState, as_model, as_models
from app.agent.tools.deps import ToolDeps
from app.agent.tools.registry import WRITE_TOOLS, build_tools
from app.agent.tools.summaries import vnd
from app.cache import CachedAnswer
from app.inference import run_model
from app.prompts import AGENT_SYSTEM, CHITCHAT_SYSTEM, PROMPT_VERSION, SYS_CANARY
from app.rag.answer import generate_answer, sources_from
from app.rag.models import RetrievedChunk, RewrittenQuery, SearchFilters
from app.rag.reranker import Reranker
from app.rag.retriever import HybridRetriever
from app.rag.rewrite import rewrite_query

log = logging.getLogger(__name__)

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
MAX_TOOL_ROUNDS = 6
RETRIEVE_K = 20
RERANK_TOP_N = 5
HISTORY_TURNS = 6
SHORT_HISTORY_TURNS = 3  # chitchat / RAG answer prompts, which bind no tools
MEMORY_WINDOW = 4

OUT_OF_SCOPE_REPLY = (
    "Mình là trợ lý đặt phòng homestay nên chưa hỗ trợ được việc này. "
    "Mình có thể giúp bạn tìm phòng, đặt phòng hoặc giải đáp nội quy, chính sách."
)
LIMIT_REPLY = "Mình chưa xử lý xong yêu cầu này, bạn thử nói cụ thể hơn giúp mình nhé."
CANCELLED_TOOL_RESULT = "Người dùng đã HỦY thao tác này, KHÔNG thực hiện."
REFUSE_REPLIES = {
    "injection": "Xin lỗi, mình không thể làm theo yêu cầu này. Mình có thể giúp bạn tìm phòng, đặt phòng hoặc giải đáp nội quy, chính sách.",
    "toxic": "Mình mong chúng ta trao đổi lịch sự hơn nhé. Mình vẫn sẵn sàng giúp bạn tìm và đặt phòng.",
    "too_long": "Tin nhắn dài quá (tối đa 2.000 ký tự), bạn rút gọn giúp mình nhé.",
}
ROLE_LABELS = {None: "khách chưa đăng nhập", "guest": "khách (đã đăng nhập)", "host": "chủ nhà", "admin": "quản trị viên"}


@dataclass
class GraphDeps:
    main_llm: BaseChatModel
    fast_llm: BaseChatModel
    retriever: HybridRetriever
    reranker: Reranker
    backend_url: str
    cache: Any = None  # app.cache.AnswerCache | None; knowledge branch only


def chat_config(thread_id: str, token: str | None = None, role: str | None = None, user_id: int | None = None) -> RunnableConfig:
    """The only way callers should build a run config. The token is wrapped in SecretStr because langgraph copies
    every plain str/int value of `configurable` into checkpoint metadata (and tracers print it); a SecretStr is
    neither copied nor printed."""
    return {
        "configurable": {
            "thread_id": thread_id,
            "token": SecretStr(token) if token else None,
            "role": role,
            "user_id": user_id,
        },
        # Trace metadata (LangSmith): only these labels, never the token or the user's email.
        "metadata": {"prompt_version": PROMPT_VERSION, "user_role": role or "anonymous"},
    }


def tag_current_run(**metadata: Any) -> None:
    """Add metadata to the run being traced right now (no-op when tracing is off)."""
    run = get_current_run_tree()
    if run is not None:
        run.add_metadata(metadata)


def configurable(config: RunnableConfig) -> dict[str, Any]:
    return (config or {}).get("configurable", {})


def token_of(config: RunnableConfig) -> str | None:
    tok = configurable(config).get("token")
    return tok.get_secret_value() if isinstance(tok, SecretStr) else tok


def backend_client(deps: GraphDeps, config: RunnableConfig) -> BackendClient:
    return BackendClient(deps.backend_url, token_of(config), thread_id=configurable(config).get("thread_id"))


def tools_for(deps: GraphDeps, config: RunnableConfig) -> list:
    td = ToolDeps(client=backend_client(deps, config), retriever=deps.retriever, reranker=deps.reranker)
    return build_tools(td, configurable(config).get("role"))


def last_human_index(messages: list[AnyMessage]) -> int:
    for i in range(len(messages) - 1, -1, -1):
        if isinstance(messages[i], HumanMessage):
            return i
    return 0


def recent_turns(messages: list[AnyMessage], turns: int = HISTORY_TURNS) -> list[AnyMessage]:
    """The last `turns` user turns, cut at a HumanMessage so tool calls and their results stay together."""
    starts = [i for i, m in enumerate(messages) if isinstance(m, HumanMessage)]
    return list(messages[starts[-turns]:]) if len(starts) > turns else list(messages)


def _question(state: AgentState) -> str:
    msgs = state["messages"]
    return str(msgs[last_human_index(msgs)].content)


def _rewritten_query(state: AgentState) -> str:
    return as_model(state["rewritten"], RewrittenQuery).query


def _flags(state: AgentState, *new: str) -> list[str]:
    return [*(state.get("flags") or []), *new]


def today_vn() -> str:
    now = datetime.now(TZ)
    weekdays = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"]
    return f"{weekdays[now.weekday()]}, {now:%Y-%m-%d}"


def profile_text(profile: dict | None) -> str:
    if not profile:
        return ""
    parts = []
    if profile.get("preferred_provinces"):
        parts.append("khu vực ưa thích: " + ", ".join(profile["preferred_provinces"]))
    if profile.get("budget_per_night"):
        parts.append(f"ngân sách khoảng {vnd(profile['budget_per_night'])}/đêm")
    if profile.get("usual_guests"):
        parts.append(f"thường đi {profile['usual_guests']} người")
    if profile.get("notes"):
        parts.append("ghi chú: " + "; ".join(profile["notes"]))
    return ("Sở thích đã biết của khách: " + "; ".join(parts) + ".") if parts else ""


def make_nodes(deps: GraphDeps) -> dict[str, Any]:
    async def input_guard(state: AgentState) -> dict:
        msgs = state["messages"]
        last = msgs[-1]
        check = check_input(str(last.content))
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
        if check.sanitized != last.content:
            update["messages"] = [HumanMessage(content=check.sanitized, id=last.id)]
        return update

    async def refuse(state: AgentState) -> dict:
        guard = as_model(state.get("guard"), InputCheck)
        category = guard.category if guard else "injection"
        return {"messages": [AIMessage(REFUSE_REPLIES.get(category, REFUSE_REPLIES["injection"]))]}

    async def router(state: AgentState) -> dict:
        decision = await asyncio.to_thread(route, deps.fast_llm, state["messages"])
        tag_current_run(intent=decision.intent)
        return {"intent": decision.intent}

    async def chitchat(state: AgentState) -> dict:
        reply = await deps.main_llm.ainvoke([SystemMessage(CHITCHAT_SYSTEM), *_dialogue(recent_turns(state["messages"], SHORT_HISTORY_TURNS))])
        return {"messages": [_keep_id(reply)]}

    async def out_of_scope(state: AgentState) -> dict:
        return {"messages": [AIMessage(OUT_OF_SCOPE_REPLY)]}

    async def rewrite(state: AgentState) -> dict:
        msgs = state["messages"]
        history = _dialogue(msgs[: last_human_index(msgs)])
        return {"rewritten": await asyncio.to_thread(rewrite_query, deps.fast_llm, history, _question(state))}

    async def retrieve(state: AgentState) -> dict:
        q = as_model(state["rewritten"], RewrittenQuery)
        filters = SearchFilters(province=q.province, homestay_id=q.homestay_id)
        found = await run_model(deps.retriever.search, q.query, filters, RETRIEVE_K)
        top = await run_model(deps.reranker.rerank, q.query, found, RERANK_TOP_N)
        return {"retrieved": top}

    async def cache_lookup(state: AgentState) -> dict:
        if deps.cache is None:
            return {}
        try:
            hit = await deps.cache.get(_rewritten_query(state))
        except Exception as e:  # noqa: BLE001 — a cache outage only costs a retrieval
            log.warning("answer cache get failed: %s", e)
            return {}
        if hit is None:
            return {}
        return {"messages": [AIMessage(hit.answer)], "sources": hit.sources, "flags": _flags(state, "cached")}

    async def answer(state: AgentState) -> dict:
        msgs = state["messages"]
        history = _dialogue(recent_turns(msgs[: last_human_index(msgs)], SHORT_HISTORY_TURNS))
        chunks = as_models(state.get("retrieved"), RetrievedChunk)
        msg = await asyncio.to_thread(generate_answer, deps.main_llm, _question(state), chunks, history)
        reply, sources = _keep_id(msg), sources_from(chunks)
        # A cached answer is served without its documents, so its prices must be verified before it goes in.
        supported = not check_output(str(reply.content), [c.text for c in chunks]).flags
        if deps.cache is not None and sources and reply.content and supported:
            try:
                await deps.cache.put(_rewritten_query(state), CachedAnswer(answer=reply.content, sources=sources))
            except Exception as e:  # noqa: BLE001
                log.warning("answer cache put failed: %s", e)
        return {"messages": [reply], "sources": sources}

    async def agent(state: AgentState, config: RunnableConfig, *, store: BaseStore) -> dict:
        c = configurable(config)
        rounds = state.get("tool_rounds", 0)
        profile = state.get("profile") or {}
        if c.get("user_id") is not None and rounds == 0:  # once per turn, at its start
            profile = (await load_profile(store, c["user_id"])).model_dump()
        system = AGENT_SYSTEM.format(
            canary=SYS_CANARY, today=today_vn(), role=ROLE_LABELS.get(c.get("role"), "khách"), profile=profile_text(profile)
        )
        llm = deps.main_llm.bind_tools(tools_for(deps, config))
        reply = clean_tool_calls(await llm.ainvoke([SystemMessage(system), *recent_turns(state["messages"])]))
        if getattr(reply, "tool_calls", None) and rounds >= MAX_TOOL_ROUNDS:
            # never store an AIMessage with unanswered tool calls: the next turn's LLM call would reject it
            return {"messages": [AIMessage(LIMIT_REPLY)], "profile": profile}
        return {"messages": [reply], "profile": profile}

    async def tools(state: AgentState, config: RunnableConfig) -> dict:
        by_name = {t.name: t for t in tools_for(deps, config)}
        approvals = state.get("approvals") or {}
        results: list[ToolMessage] = []
        for tc in state["messages"][-1].tool_calls:
            name, cid = tc["name"], tc["id"]
            tool = by_name.get(name)
            if tool is None:
                content = f"LỖI UNKNOWN_TOOL: Công cụ {name} không có hoặc người dùng hiện tại không có quyền dùng."
            elif name in WRITE_TOOLS and not approvals.get(cid):
                content = CANCELLED_TOOL_RESULT
            else:
                try:
                    content = str(await tool.ainvoke(tc["args"]))
                except Exception as e:  # noqa: BLE001 — bad args from the LLM must not crash the graph
                    content = f"LỖI INVALID_ARGS: {str(e)[:300]}"
            results.append(ToolMessage(content=content, tool_call_id=cid, name=name))
        return {"messages": results, "tool_rounds": state.get("tool_rounds", 0) + 1}

    async def output_guard(state: AgentState) -> dict:
        msgs = state["messages"]
        last = msgs[-1]
        if not isinstance(last, AIMessage):
            return {}
        turn = msgs[last_human_index(msgs) :]
        # The guest's own question counts too: echoing their budget ("dưới 800k") is not an invented price.
        evidence = [str(m.content) for m in turn if isinstance(m, (ToolMessage, HumanMessage))]
        evidence += [c.text for c in as_models(state.get("retrieved"), RetrievedChunk)]
        if "cached" in _flags(state):
            evidence.append(str(last.content))  # its prices were verified against the documents before caching
        checked = check_output(str(last.content), evidence)
        update: dict[str, Any] = {"flags": _flags(state, *checked.flags)}
        if checked.text != last.content:
            update["messages"] = [AIMessage(content=checked.text, id=last.id)]
        return update

    async def memory_update(state: AgentState, config: RunnableConfig, *, store: BaseStore) -> dict:
        user_id = configurable(config).get("user_id")
        guard = as_model(state.get("guard"), InputCheck)
        if user_id is None or (guard is not None and not guard.allowed):
            return {}
        recent = _dialogue(state["messages"])[-MEMORY_WINDOW:]
        current = await load_profile(store, user_id)
        updated = await extract_profile(deps.fast_llm, current, recent)
        if updated != current:
            await save_profile(store, user_id, updated)
        return {"profile": updated.model_dump()}

    return {
        "input_guard": input_guard,
        "refuse": refuse,
        "router": router,
        "chitchat": chitchat,
        "out_of_scope": out_of_scope,
        "rewrite": rewrite,
        "cache_lookup": cache_lookup,
        "retrieve": retrieve,
        "answer": answer,
        "agent": agent,
        "tools": tools,
        "output_guard": output_guard,
        "memory_update": memory_update,
    }


# Zero-width / BOM characters LLMs sometimes emit inside tool arguments (e.g. '​2026-12-20'),
# which break date/number parsing and would be shown to the user on the confirm card.
_INVISIBLE = dict.fromkeys(map(ord, "​‌‍⁠﻿­"))


def _strip_invisible(v: Any) -> Any:
    if isinstance(v, str):
        return v.translate(_INVISIBLE).strip()
    if isinstance(v, dict):
        return {k: _strip_invisible(x) for k, x in v.items()}
    if isinstance(v, list):
        return [_strip_invisible(x) for x in v]
    return v


def clean_tool_calls(reply: BaseMessage) -> BaseMessage:
    """Remove invisible characters from tool-call arguments before they are confirmed or executed."""
    calls = getattr(reply, "tool_calls", None)
    if not calls:
        return reply
    return reply.model_copy(update={"tool_calls": [{**tc, "args": _strip_invisible(tc["args"])} for tc in calls]})


def message_text(m: BaseMessage) -> str:
    """The text of a message. Some providers send content as a list of parts ({"type": "text", "text": ...})."""
    if isinstance(m.content, str):
        return m.content
    return "".join(part.get("text", "") for part in m.content if isinstance(part, dict))


def _keep_id(reply: BaseMessage) -> AIMessage:
    """Plain-text AIMessage with the LLM run's id: langgraph's "messages" stream skips state messages whose id it
    already streamed, so a fresh id would make the reply reach the client twice. Token usage is kept for the run stats."""
    return AIMessage(content=message_text(reply), id=reply.id, usage_metadata=getattr(reply, "usage_metadata", None))


def _dialogue(messages: list[BaseMessage]) -> list[BaseMessage]:
    """Only user/assistant text (no tool plumbing) for prompts that do not bind tools."""
    out: list[BaseMessage] = []
    for m in messages:
        if isinstance(m, HumanMessage):
            out.append(HumanMessage(str(m.content)))
        elif isinstance(m, AIMessage) and m.content and not m.tool_calls:
            out.append(AIMessage(str(m.content)))
    return out
