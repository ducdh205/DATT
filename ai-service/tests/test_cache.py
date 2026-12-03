from app.cache import CachedAnswer, InMemorySemanticCache
from app.ingest.embeddings import HashEmbedder
from app.rag.answer import Source

VALUE = CachedAnswer(answer="Hủy trước 1 ngày được hoàn tiền [1].", sources=[Source(doc_id="faq:1", title="Chính sách hủy")])


async def test_same_question_hits():
    c = InMemorySemanticCache(HashEmbedder())
    await c.put("chính sách hủy thế nào", VALUE)
    assert await c.get("chính sách hủy thế nào") == VALUE


async def test_different_question_misses():
    c = InMemorySemanticCache(HashEmbedder())
    await c.put("chính sách hủy thế nào", VALUE)
    assert await c.get("homestay nào có hồ bơi ở Sa Pa") is None


async def test_clear_empties_cache():
    c = InMemorySemanticCache(HashEmbedder())
    await c.put("q", VALUE)
    await c.clear()
    assert await c.get("q") is None
