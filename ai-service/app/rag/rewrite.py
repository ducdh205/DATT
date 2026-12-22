"""Viết lại câu hỏi nối tiếp thành câu hỏi đủ ý, và rút ra tỉnh, homestay để lọc."""

import logging

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage

from app.ingest.textnorm import canonical_province
from app.prompts import REWRITE_SYSTEM
from app.rag.models import RewrittenQuery

log = logging.getLogger(__name__)

HISTORY_WINDOW = 6


def _history_text(history: list[BaseMessage]) -> str:
    lines = [f"{'Người dùng' if message.type == 'human' else 'Trợ lý'}: {message.content}" for message in history[-HISTORY_WINDOW:]]
    return "\n".join(lines) or "(trống)"


def rewrite_query(llm: BaseChatModel, history: list[BaseMessage], question: str) -> RewrittenQuery:
    """LLM lỗi thì tìm bằng chính câu hỏi gốc."""
    messages = [
        SystemMessage(REWRITE_SYSTEM),
        HumanMessage(f"Lịch sử hội thoại:\n{_history_text(history)}\n\nCâu hỏi cuối: {question}"),
    ]
    try:
        output = llm.with_structured_output(RewrittenQuery).invoke(messages)
        rewritten = output if isinstance(output, RewrittenQuery) else RewrittenQuery.model_validate(output)
    except Exception as error:  # noqa: BLE001
        log.warning("rewrite_query failed, using the original question: %s", error)
        return RewrittenQuery(query=question)
    return RewrittenQuery(
        query=rewritten.query.strip() or question,
        province=canonical_province(rewritten.province) if rewritten.province else None,
        homestay_id=rewritten.homestay_id,
    )
