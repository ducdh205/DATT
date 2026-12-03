import math

import pytest

from app.ingest.embeddings import HashEmbedder, SentenceTransformerEmbedder, as_langchain, make_embedder


def test_hash_embedder_is_64_dim_deterministic_and_unit_length():
    e = HashEmbedder(dim=64)
    a, b = e.embed_query("hồ bơi Đà Lạt"), e.embed_query("hồ bơi Đà Lạt")
    assert len(a) == 64 and a == b
    assert math.isclose(math.sqrt(sum(x * x for x in a)), 1.0, rel_tol=1e-6)
    assert e.embed_documents(["x", "y"])[0] != e.embed_documents(["x", "y"])[1]


def test_e5_uses_query_and_passage_prefixes_without_loading_the_model():
    e = make_embedder("e5-large")
    assert isinstance(e, SentenceTransformerEmbedder)
    assert e.query_prefix == "query: " and e.doc_prefix == "passage: "
    assert e._model is None  # lazy: nothing downloaded yet


def test_named_embedders():
    assert make_embedder("bge-m3").model_id == "BAAI/bge-m3" and make_embedder("bge-m3").dim == 1024
    assert make_embedder("vn-embedding").model_id == "AITeamVN/Vietnamese_Embedding"
    assert isinstance(make_embedder("hash"), HashEmbedder)
    with pytest.raises(ValueError):
        make_embedder("nope")  # type: ignore[arg-type]


def test_prefixes_are_applied(monkeypatch):
    e = make_embedder("e5-large")
    seen = []

    class FakeModel:
        def encode(self, texts, **kw):
            seen.append((list(texts), kw))
            return [[0.0] * e.dim for _ in texts]

    monkeypatch.setattr(e, "_model", FakeModel())
    e.embed_query("hồ bơi")
    e.embed_documents(["a"])
    assert seen[0][0] == ["query: hồ bơi"] and seen[1][0] == ["passage: a"]
    assert seen[0][1]["normalize_embeddings"] is True and seen[1][1]["batch_size"] == 16


def test_langchain_adapter_delegates():
    lc = as_langchain(HashEmbedder())
    assert lc.embed_query("a") == HashEmbedder().embed_query("a")
    assert len(lc.embed_documents(["a", "b"])) == 2


def test_repeated_queries_are_embedded_once(monkeypatch):
    """Query embedding is deterministic and costs ~220 ms of CPU on the single model worker; a repeated question
    (FAQ-style traffic) reuses the vector instead of queueing for the model again."""
    from app.ingest.embeddings import SentenceTransformerEmbedder

    e = SentenceTransformerEmbedder("m", dim=2, query_prefix="q: ")
    calls = []
    monkeypatch.setattr(e, "_encode", lambda texts: calls.append(texts) or [[0.6, 0.8] for _ in texts])
    a = e.embed_query("Chính sách hủy?")
    a.append(99.0)  # a caller mutating its copy must not poison the cache
    assert e.embed_query("Chính sách hủy?") == [0.6, 0.8]
    assert e.embed_query("Giờ nhận phòng?") == [0.6, 0.8]
    assert calls == [["q: Chính sách hủy?"], ["q: Giờ nhận phòng?"]]
