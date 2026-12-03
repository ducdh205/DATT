"""Needs Redis Stack running. Run: uv run pytest -m integration -v"""

import uuid

import pytest

from app.cache import CachedAnswer, RedisSemanticCache
from app.config import get_settings
from app.ingest.embeddings import HashEmbedder
from app.rag.answer import Source

pytestmark = pytest.mark.integration


async def test_redis_semantic_cache_hit_miss_clear():
    cache = RedisSemanticCache(get_settings().redis_url, HashEmbedder(), name=f"it_cache_{uuid.uuid4().hex[:8]}")
    value = CachedAnswer(answer="Có [1].", sources=[Source(doc_id="faq:1", title="FAQ")])
    try:
        await cache.put("chính sách hủy thế nào", value)
        assert await cache.get("chính sách hủy thế nào") == value
        assert await cache.get("một câu hỏi hoàn toàn khác") is None
        await cache.clear()
        assert await cache.get("chính sách hủy thế nào") is None
    finally:
        await cache._cache.adelete()
