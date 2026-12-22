"""Đổi câu chữ thành vector: hai câu gần nghĩa thì vector gần nhau.

Hệ thống dùng model bge-m3 chạy trên máy. Các model khác để so sánh trong eval/, HashEmbedder để test cho nhanh.
"""

from __future__ import annotations

import hashlib
import math
import threading
from collections import OrderedDict
from typing import Any, Literal, Protocol

from langchain_core.embeddings import Embeddings

EmbedderName = Literal["bge-m3", "e5-large", "vn-embedding", "hash"]
QUERY_CACHE_SIZE = 1024  # tối đa khoảng 33 MB


class DenseEmbedder(Protocol):
    """Bất kỳ lớp nào có các thuộc tính và hàm dưới đây đều dùng được."""

    name: str
    dim: int

    def embed_documents(self, texts: list[str]) -> list[list[float]]: ...

    def embed_query(self, text: str) -> list[float]: ...


class SentenceTransformerEmbedder:
    """Model chỉ được nạp ở lần dùng đầu tiên."""

    def __init__(self, model_id: str, dim: int, query_prefix: str = "", doc_prefix: str = "", name: str | None = None):
        self.model_id = model_id
        self.dim = dim
        self.query_prefix = query_prefix
        self.doc_prefix = doc_prefix
        self.name = name or model_id
        self._model: Any = None
        self._queries: OrderedDict[str, tuple[float, ...]] = OrderedDict()  # vector của các câu hỏi gần đây
        self._lock = threading.Lock()

    def _encode(self, texts: list[str]) -> list[list[float]]:
        if self._model is None:
            from sentence_transformers import SentenceTransformer  # import chậm nên chỉ import khi cần

            self._model = SentenceTransformer(self.model_id, device="cpu")
        vectors = self._model.encode(texts, batch_size=16, normalize_embeddings=True, show_progress_bar=False)
        return [[float(number) for number in vector] for vector in vectors]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        return self._encode([self.doc_prefix + text for text in texts])

    def embed_query(self, text: str) -> list[float]:
        """Câu đã hỏi gần đây thì dùng lại vector, vì mỗi lần tính tốn khoảng 220 ms."""
        with self._lock:
            saved = self._queries.get(text)
            if saved is not None:
                self._queries.move_to_end(text)  # đánh dấu vừa dùng
                return list(saved)
        vector = self._encode([self.query_prefix + text])[0]
        with self._lock:
            self._queries[text] = tuple(vector)
            if len(self._queries) > QUERY_CACHE_SIZE:
                self._queries.popitem(last=False)  # bỏ câu lâu nhất không dùng
        return vector


class HashEmbedder:
    """Vector giả tính từ mã băm của câu, chỉ dùng cho test: chạy ngay, không cần tải model."""

    def __init__(self, dim: int = 64):
        self.dim = dim
        self.name = f"hash-{dim}"

    def embed_query(self, text: str) -> list[float]:
        raw: list[float] = []
        counter = 0
        while len(raw) < self.dim:
            digest = hashlib.sha256(f"{counter}:{text}".encode("utf-8")).digest()
            raw.extend((byte - 127.5) / 127.5 for byte in digest)
            counter += 1
        raw = raw[: self.dim]
        length = math.sqrt(sum(number * number for number in raw)) or 1.0
        return [number / length for number in raw]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self.embed_query(text) for text in texts]


def make_embedder(name: EmbedderName) -> DenseEmbedder:
    if name == "bge-m3":
        return SentenceTransformerEmbedder("BAAI/bge-m3", 1024, name="bge-m3")
    if name == "e5-large":
        return SentenceTransformerEmbedder("intfloat/multilingual-e5-large", 1024, "query: ", "passage: ", name="e5-large")
    if name == "vn-embedding":
        return SentenceTransformerEmbedder("AITeamVN/Vietnamese_Embedding", 1024, name="vn-embedding")
    if name == "hash":
        return HashEmbedder()
    raise ValueError(f"unknown embedder {name!r}")


class _LangchainAdapter(Embeddings):
    """Bọc embedder của mình cho đúng kiểu mà thư viện langchain yêu cầu."""

    def __init__(self, inner: DenseEmbedder):
        self.inner = inner

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return self.inner.embed_documents(texts)

    def embed_query(self, text: str) -> list[float]:
        return self.inner.embed_query(text)


def as_langchain(embedder: DenseEmbedder) -> Embeddings:
    return _LangchainAdapter(embedder)
