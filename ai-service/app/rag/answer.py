"""Trả lời dựa trên các đoạn tài liệu tìm được, có đánh số [1], [2] để trích nguồn."""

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


def _title(chunk: RetrievedChunk) -> str:
    return str(chunk.metadata.get("title") or chunk.doc_id)


def document_numbers(chunks: list[RetrievedChunk]) -> dict[str, int]:
    """Số [n] của từng tài liệu. Các đoạn cùng một tài liệu mang chung một số, đúng bằng vị trí trong danh sách nguồn."""
    numbers: dict[str, int] = {}
    for chunk in chunks:
        numbers.setdefault(chunk.doc_id, len(numbers) + 1)
    return numbers


def format_context(chunks: list[RetrievedChunk]) -> str:
    numbers = document_numbers(chunks)
    return "\n\n".join(f"[{numbers[chunk.doc_id]}] {_title(chunk)}\n{chunk.text}" for chunk in chunks)


def sources_from(chunks: list[RetrievedChunk]) -> list[Source]:
    """Danh sách tài liệu gốc. Nhiều đoạn cùng một tài liệu thì chỉ tính một lần."""
    sources: dict[str, Source] = {}
    for chunk in chunks:
        if chunk.doc_id not in sources:
            sources[chunk.doc_id] = Source(doc_id=chunk.doc_id, title=_title(chunk), homestay_id=chunk.metadata.get("homestay_id"))
    return list(sources.values())


def generate_answer(llm: BaseChatModel, question: str, chunks: list[RetrievedChunk], history: list[BaseMessage]) -> AIMessage:
    if not chunks:
        return AIMessage(NO_CONTEXT_ANSWER)
    messages: list[BaseMessage] = [
        SystemMessage(RAG_SYSTEM),
        *history[-ANSWER_HISTORY_WINDOW:],
        HumanMessage(f"Ngữ cảnh:\n{format_context(chunks)}\n\nCâu hỏi: {question}"),
    ]
    reply = llm.invoke(messages)
    return reply if isinstance(reply, AIMessage) else AIMessage(str(reply.content))
