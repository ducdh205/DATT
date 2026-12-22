"""Cache câu trả lời theo ý nghĩa: câu hỏi mới gần giống câu đã hỏi (từ 95%) thì dùng lại câu trả lời.

Chỉ dùng cho nhánh hỏi đáp tài liệu, nơi câu trả lời giống nhau với mọi người hỏi.
"""

import logging
import math
from typing import Protocol

from pydantic import BaseModel

from app.inference import run_model
from app.ingest.embeddings import DenseEmbedder
from app.rag.answer import Source

log = logging.getLogger(__name__)

DEFAULT_THRESHOLD = 0.05  # khoảng cách tối đa giữa hai vector: 0 là giống hệt
DEFAULT_TTL = 24 * 3600  # giây


class CachedAnswer(BaseModel):
    answer: str
    sources: list[Source]


class AnswerCache(Protocol):
    async def get(self, query: str) -> CachedAnswer | None: ...

    async def put(self, query: str, value: CachedAnswer) -> None: ...

    async def clear(self) -> None: ...


def _cosine_distance(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    length_a = math.sqrt(sum(x * x for x in a))
    length_b = math.sqrt(sum(y * y for y in b))
    if not length_a or not length_b:
        return 1.0
    return 1.0 - dot / (length_a * length_b)


class InMemorySemanticCache:
    """Cache trong bộ nhớ, dùng cho test."""

    def __init__(self, embedder: DenseEmbedder, threshold: float = DEFAULT_THRESHOLD):
        self.embedder = embedder
        self.threshold = threshold
        self._items: list[tuple[list[float], CachedAnswer]] = []

    async def get(self, query: str) -> CachedAnswer | None:
        query_vector = self.embedder.embed_query(query)
        best: CachedAnswer | None = None
        best_distance = math.inf
        for vector, answer in self._items:
            distance = _cosine_distance(query_vector, vector)
            if distance < best_distance:
                best, best_distance = answer, distance
        return best if best_distance <= self.threshold else None

    async def put(self, query: str, value: CachedAnswer) -> None:
        self._items.append((self.embedder.embed_query(query), value))

    async def clear(self) -> None:
        self._items.clear()


class RedisSemanticCache:
    """Cache thật, lưu trong Redis bằng thư viện redisvl."""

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
