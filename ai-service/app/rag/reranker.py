"""Bước chấm lại (rerank): từ 20 đoạn tìm được, chọn 5 đoạn liên quan nhất để đưa cho LLM."""

import threading
from typing import Any, Protocol

from app.rag.models import RetrievedChunk

RERANK_TOP_N = 5


class Reranker(Protocol):
    """Bất kỳ lớp nào có hàm rerank như dưới đây đều dùng được."""

    def rerank(self, query: str, chunks: list[RetrievedChunk], top_n: int = RERANK_TOP_N) -> list[RetrievedChunk]: ...


class IdentityReranker:
    """Không chấm lại, giữ nguyên thứ tự tìm kiếm. Đây là mặc định (USE_RERANK=false)."""

    def rerank(self, query: str, chunks: list[RetrievedChunk], top_n: int = RERANK_TOP_N) -> list[RetrievedChunk]:
        return chunks[:top_n]


_MODELS: dict[str, Any] = {}
_LOCK = threading.Lock()


def _cross_encoder(model_id: str) -> Any:
    """Mỗi model chỉ nạp một lần vì tốn vài giây và khoảng 2 GB RAM. Khóa để hai request không cùng nạp."""
    with _LOCK:
        if model_id not in _MODELS:
            from sentence_transformers import CrossEncoder  # import chậm nên chỉ import khi cần

            _MODELS[model_id] = CrossEncoder(model_id, device="cpu", max_length=512)
        return _MODELS[model_id]


class CrossEncoderReranker:
    """Dùng model đọc từng cặp (câu hỏi, đoạn văn) rồi chấm điểm. Chính xác hơn nhưng chậm trên CPU."""

    def __init__(self, model_id: str = "BAAI/bge-reranker-v2-m3"):
        self.model_id = model_id

    def rerank(self, query: str, chunks: list[RetrievedChunk], top_n: int = RERANK_TOP_N) -> list[RetrievedChunk]:
        if not chunks:
            return []
        scores = _cross_encoder(self.model_id).predict([(query, chunk.text) for chunk in chunks], show_progress_bar=False)
        scored = [chunk.model_copy(update={"rerank_score": float(score)}) for chunk, score in zip(chunks, scores)]
        scored.sort(key=lambda chunk: chunk.rerank_score or 0.0, reverse=True)
        return scored[:top_n]
