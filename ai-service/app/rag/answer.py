"""Grounded answer generation: numbered context blocks, [n] citations, deduplicated sources."""

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from pydantic import BaseModel

from app.prompts import RAG_SYSTEM
from app.rag.models import RetrievedChunk

NO_CONTEXT_ANSWER = (
    "Mình chưa tìm thấy thông tin phù hợp trong tài liệu. "
    "Bạn thử hỏi cụ thể hơn, ví dụ nêu tên homestay hoặc tỉnh/thành bạn quan tâm nhé."
)
ANSWER_HISTORY_WINDOW = 6


class Source(BaseModel):
    doc_id: str
    title: str
    homestay_id: int | None = None


def _title(c: RetrievedChunk) -> str:
    return str(c.metadata.get("title") or c.doc_id)


def format_context(chunks: list[RetrievedChunk]) -> str:
    return "\n\n".join(f"[{i}] {_title(c)}\n{c.text}" for i, c in enumerate(chunks, 1))


def sources_from(chunks: list[RetrievedChunk]) -> list[Source]:
    seen: dict[str, Source] = {}
    for c in chunks:
        if c.doc_id not in seen:
            seen[c.doc_id] = Source(doc_id=c.doc_id, title=_title(c), homestay_id=c.metadata.get("homestay_id"))
    return list(seen.values())


def generate_answer(llm: BaseChatModel, question: str, chunks: list[RetrievedChunk], history: list[BaseMessage]) -> AIMessage:
    if not chunks:
        return AIMessage(NO_CONTEXT_ANSWER)
    messages: list[BaseMessage] = [
        SystemMessage(RAG_SYSTEM),
        *history[-ANSWER_HISTORY_WINDOW:],
        HumanMessage(f"Ngữ cảnh:\n{format_context(chunks)}\n\nCâu hỏi: {question}"),
    ]
    out = llm.invoke(messages)
    return out if isinstance(out, AIMessage) else AIMessage(str(out.content))
