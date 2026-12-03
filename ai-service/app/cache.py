"""Semantic answer cache for the knowledge branch only (answers that do not depend on who asks).

Keyed by the embedding of the rewritten, standalone question; a hit needs cosine distance <= 0.05 (similarity >= 0.95).
"""

import logging
import math
from typing import Protocol

from pydantic import BaseModel

from app.inference import run_model
from app.ingest.embeddings import DenseEmbedder
from app.rag.answer import Source

log = logging.getLogger(__name__)

DEFAULT_THRESHOLD = 0.05
DEFAULT_TTL = 24 * 3600


class CachedAnswer(BaseModel):
    answer: str
    sources: list[Source]


class AnswerCache(Protocol):
    async def get(self, query: str) -> CachedAnswer | None: ...

    async def put(self, query: str, value: CachedAnswer) -> None: ...

    async def clear(self) -> None: ...


def _cosine_distance(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na, nb = math.sqrt(sum(x * x for x in a)), math.sqrt(sum(y * y for y in b))
    return 1.0 - dot / (na * nb) if na and nb else 1.0


class InMemorySemanticCache:
    """Linear-scan cache for tests and single-process demos (no TTL)."""

    def __init__(self, embedder: DenseEmbedder, threshold: float = DEFAULT_THRESHOLD):
        self.embedder = embedder
        self.threshold = threshold
        self._items: list[tuple[list[float], CachedAnswer]] = []

    async def get(self, query: str) -> CachedAnswer | None:
        v = self.embedder.embed_query(query)
        best: CachedAnswer | None = None
        best_distance = math.inf
        for vector, answer in self._items:
            distance = _cosine_distance(v, vector)
            if distance < best_distance:
                best, best_distance = answer, distance
        return best if best_distance <= self.threshold else None

    async def put(self, query: str, value: CachedAnswer) -> None:
        self._items.append((self.embedder.embed_query(query), value))

    async def clear(self) -> None:
        self._items.clear()


class RedisSemanticCache:
    """redisvl SemanticCache with our own embedder (vectors are computed here, off the event loop)."""

    def __init__(self, redis_url: str, embedder: DenseEmbedder, threshold: float = DEFAULT_THRESHOLD, ttl: int = DEFAULT_TTL, name: str = "answer_cache"):
        from redisvl.extensions.cache.llm import SemanticCache
        from redisvl.utils.vectorize import CustomTextVectorizer

        self.embedder = embedder
        vectorizer = CustomTextVectorizer(embed=embedder.embed_query)
        self._cache = SemanticCache(name=name, distance_threshold=threshold, ttl=ttl, vectorizer=vectorizer, redis_url=redis_url)

    async def _vector(self, query: str) -> list[float]:
        return await run_model(self.embedder.embed_query, query)

    async def get(self, query: str) -> CachedAnswer | None:
        hits = await self._cache.acheck(prompt=query, vector=await self._vector(query), num_results=1)
        if not hits:
            return None
        try:
            return CachedAnswer.model_validate_json(hits[0]["response"])
        except (KeyError, ValueError):
            log.warning("dropping malformed cache entry")
            return None

    async def put(self, query: str, value: CachedAnswer) -> None:
        await self._cache.astore(prompt=query, response=value.model_dump_json(), vector=await self._vector(query))

    async def clear(self) -> None:
        await self._cache.aclear()
