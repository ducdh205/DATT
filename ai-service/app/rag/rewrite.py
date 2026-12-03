"""Turn a context-dependent follow-up into a standalone query plus metadata filters."""

import logging

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage

from app.ingest.textnorm import canonical_province
from app.prompts import REWRITE_SYSTEM
from app.rag.models import RewrittenQuery

log = logging.getLogger(__name__)

HISTORY_WINDOW = 6


def _history_text(history: list[BaseMessage]) -> str:
    lines = []
    for m in history[-HISTORY_WINDOW:]:
        who = "Người dùng" if m.type == "human" else "Trợ lý"
        lines.append(f"{who}: {m.content}")
    return "\n".join(lines)


def rewrite_query(llm: BaseChatModel, history: list[BaseMessage], question: str) -> RewrittenQuery:
    """Never raises: on any LLM/parse failure the original question is searched as-is."""
    messages = [
        SystemMessage(REWRITE_SYSTEM),
        HumanMessage(f"Lịch sử hội thoại:\n{_history_text(history) or '(trống)'}\n\nCâu hỏi cuối: {question}"),
    ]
    try:
        out = llm.with_structured_output(RewrittenQuery).invoke(messages)
        r = out if isinstance(out, RewrittenQuery) else RewrittenQuery.model_validate(out)
    except Exception as e:  # noqa: BLE001 — a rewrite failure must not break retrieval
        log.warning("rewrite_query failed, using the original question: %s", e)
        return RewrittenQuery(query=question)
    province = canonical_province(r.province) if r.province else None
    return RewrittenQuery(query=r.query.strip() or question, province=province, homestay_id=r.homestay_id)
