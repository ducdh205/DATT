"""Dense embedders: local sentence-transformers models (free, CPU) plus a deterministic hash embedder for tests."""

from __future__ import annotations

import hashlib
import math
import threading
from collections import OrderedDict
from typing import Any, Literal, Protocol

from langchain_core.embeddings import Embeddings

EmbedderName = Literal["bge-m3", "e5-large", "vn-embedding", "hash"]
QUERY_CACHE_SIZE = 1024  # a 1024-d vector as a tuple of Python floats is ~32 KB, so ~33 MB at most


class DenseEmbedder(Protocol):
    name: str
    dim: int

    def embed_documents(self, texts: list[str]) -> list[list[float]]: ...

    def embed_query(self, text: str) -> list[float]: ...


class SentenceTransformerEmbedder:
    """Loads the model lazily on first use, so building one (e.g. to read its config) downloads nothing."""

    def __init__(self, model_id: str, dim: int, query_prefix: str = "", doc_prefix: str = "", name: str | None = None):
        self.model_id = model_id
        self.dim = dim
        self.query_prefix = query_prefix
        self.doc_prefix = doc_prefix
        self.name = name or model_id
        self._model: Any = None
        self._queries: OrderedDict[str, tuple[float, ...]] = OrderedDict()  # LRU of query vectors
        self._lock = threading.Lock()

    def _encode(self, texts: list[str]) -> list[list[float]]:
        if self._model is None:
            from sentence_transformers import SentenceTransformer  # heavy import

            self._model = SentenceTransformer(self.model_id, device="cpu")
        vectors = self._model.encode(texts, batch_size=16, normalize_embeddings=True, show_progress_bar=False)
        return [[float(x) for x in v] for v in vectors]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return self._encode([self.doc_prefix + t for t in texts]) if texts else []

    def embed_query(self, text: str) -> list[float]:
        """Repeated questions reuse their vector: a query embedding costs ~220 ms of CPU on the single model
        worker (app.inference), and FAQ-style traffic asks the same thing again and again."""
        with self._lock:
            if (hit := self._queries.get(text)) is not None:
                self._queries.move_to_end(text)
                return list(hit)
        vector = self._encode([self.query_prefix + text])[0]
        with self._lock:
            self._queries[text] = tuple(vector)
            if len(self._queries) > QUERY_CACHE_SIZE:
                self._queries.popitem(last=False)
        return vector


class HashEmbedder:
    """Deterministic, L2-normalised pseudo-embedding from sha256 of the text. Tests only."""

    def __init__(self, dim: int = 64):
        self.dim = dim
        self.name = f"hash-{dim}"

    def embed_query(self, text: str) -> list[float]:
        raw: list[float] = []
        counter = 0
        while len(raw) < self.dim:
            digest = hashlib.sha256(f"{counter}:{text}".encode("utf-8")).digest()
            raw.extend((b - 127.5) / 127.5 for b in digest)
            counter += 1
        raw = raw[: self.dim]
        norm = math.sqrt(sum(x * x for x in raw)) or 1.0
        return [x / norm for x in raw]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self.embed_query(t) for t in texts]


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
    def __init__(self, inner: DenseEmbedder):
        self.inner = inner

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return self.inner.embed_documents(texts)

    def embed_query(self, text: str) -> list[float]:
        return self.inner.embed_query(text)


def as_langchain(e: DenseEmbedder) -> Embeddings:
    return _LangchainAdapter(e)
