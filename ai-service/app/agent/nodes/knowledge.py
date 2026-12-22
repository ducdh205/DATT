"""Nhánh hỏi đáp (RAG): viết lại câu hỏi → tìm trong cache → tìm tài liệu → trả lời kèm nguồn."""

import asyncio
import logging

from langchain_core.messages import AIMessage

from app.agent.context import GraphDeps
from app.agent.guardrails import check_output
from app.agent.messages import SHORT_HISTORY_TURNS, before_question, dialogue, last_question, plain_reply, recent_turns
from app.agent.state import AgentState, as_model, as_models
from app.cache import CachedAnswer
from app.inference import run_model
from app.rag.answer import Source, generate_answer, sources_from
from app.rag.models import RetrievedChunk, RewrittenQuery, SearchFilters
from app.rag.reranker import RERANK_TOP_N
from app.rag.retriever import RETRIEVE_K
from app.rag.rewrite import rewrite_query

log = logging.getLogger(__name__)


def _rewritten_query(state: AgentState) -> str:
    return as_model(state["rewritten"], RewrittenQuery).query


def with_sources(reply: AIMessage, sources: list[Source]) -> AIMessage:
    """Gắn nguồn vào chính câu trả lời, để khách tải lại trang vẫn thấy danh sách nguồn."""
    return reply.model_copy(update={"additional_kwargs": {"sources": [source.model_dump() for source in sources]}})


class KnowledgeNodes:
    def __init__(self, deps: GraphDeps):
        self.deps = deps

    async def rewrite(self, state: AgentState) -> dict:
        """Viết câu hỏi nối tiếp ("chỗ đó có hồ bơi không?") thành câu hỏi đủ ý để tìm kiếm được."""
        messages = state["messages"]
        history = dialogue(before_question(messages))
        rewritten = await asyncio.to_thread(rewrite_query, self.deps.fast_llm, history, last_question(messages))
        return {"rewritten": rewritten}

    async def cache_lookup(self, state: AgentState) -> dict:
        """Câu tương tự đã có người hỏi thì dùng lại câu trả lời. Cache hỏng thì bỏ qua và tìm như bình thường."""
        if self.deps.cache is None:
            return {}
        try:
            cached = await self.deps.cache.get(_rewritten_query(state))
        except Exception as error:  # noqa: BLE001
            log.warning("answer cache get failed: %s", error)
            return {}
        if cached is None:
            return {}
        return {
            "messages": [with_sources(AIMessage(cached.answer), cached.sources)],
            "sources": cached.sources,
            "flags": [*(state.get("flags") or []), "cached"],
        }

    async def retrieve(self, state: AgentState) -> dict:
        question = as_model(state["rewritten"], RewrittenQuery)
        filters = SearchFilters(province=question.province, homestay_id=question.homestay_id)
        found = await run_model(self.deps.retriever.search, question.query, filters, RETRIEVE_K)
        best = await run_model(self.deps.reranker.rerank, question.query, found, RERANK_TOP_N)
        return {"retrieved": best}

    async def answer(self, state: AgentState) -> dict:
        messages = state["messages"]
        history = dialogue(recent_turns(before_question(messages), SHORT_HISTORY_TURNS))
        chunks = as_models(state.get("retrieved"), RetrievedChunk)
        reply = plain_reply(await asyncio.to_thread(generate_answer, self.deps.main_llm, last_question(messages), chunks, history))
        sources = sources_from(chunks)
        reply = with_sources(reply, sources)
        await self._save_to_cache(state, str(reply.content), sources, chunks)
        return {"messages": [reply], "sources": sources}

    async def _save_to_cache(self, state: AgentState, answer: str, sources: list[Source], chunks: list[RetrievedChunk]) -> None:
        """Chỉ lưu câu trả lời có nguồn và không có gì đáng ngờ, vì câu đã lưu sẽ dùng lại cho nhiều người."""
        if self.deps.cache is None or not sources or not answer:
            return
        if check_output(answer, [chunk.text for chunk in chunks]).flags:
            return
        try:
            await self.deps.cache.put(_rewritten_query(state), CachedAnswer(answer=answer, sources=sources))
        except Exception as error:  # noqa: BLE001
            log.warning("answer cache put failed: %s", error)
