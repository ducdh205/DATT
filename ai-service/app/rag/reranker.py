"""Second-stage reranking of the fused top-20 down to the top-5 sent to the LLM."""

import threading
from typing import Any, Protocol

from app.rag.models import RetrievedChunk

RERANK_TOP_N = 5


class Reranker(Protocol):
    def rerank(self, query: str, chunks: list[RetrievedChunk], top_n: int = RERANK_TOP_N) -> list[RetrievedChunk]: ...


class IdentityReranker:
    """Keeps the retriever's order. Tests and the 'no rerank' experiment."""

    def rerank(self, query: str, chunks: list[RetrievedChunk], top_n: int = RERANK_TOP_N) -> list[RetrievedChunk]:
        return chunks[:top_n]


_MODELS: dict[str, Any] = {}
_LOCK = threading.Lock()


def _cross_encoder(model_id: str) -> Any:
    """One CrossEncoder per model id for the whole process (loading bge-reranker-v2-m3 takes seconds and ~2 GB)."""
    with _LOCK:
        if model_id not in _MODELS:
            from sentence_transformers import CrossEncoder  # heavy import

            _MODELS[model_id] = CrossEncoder(model_id, device="cpu", max_length=512)
        return _MODELS[model_id]


class CrossEncoderReranker:
    def __init__(self, model_id: str = "BAAI/bge-reranker-v2-m3"):
        self.model_id = model_id

    def rerank(self, query: str, chunks: list[RetrievedChunk], top_n: int = RERANK_TOP_N) -> list[RetrievedChunk]:
        if not chunks:
            return []
        scores = _cross_encoder(self.model_id).predict([(query, c.text) for c in chunks], show_progress_bar=False)
        scored = [c.model_copy(update={"rerank_score": float(s)}) for c, s in zip(chunks, scores)]
        scored.sort(key=lambda c: c.rerank_score or 0.0, reverse=True)
        return scored[:top_n]
