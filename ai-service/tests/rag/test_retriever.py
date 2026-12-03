import pytest
from qdrant_client import QdrantClient

from app.ingest.embeddings import HashEmbedder
from app.ingest.models import Chunk
from app.ingest.sparse import encode_sparse_doc
from app.ingest.store import ensure_collection, upsert_chunks
from app.rag.models import RetrievedChunk, SearchFilters
from app.rag.reranker import IdentityReranker
from app.rag.retriever import HybridRetriever

COLL = "kb"


def _chunk(doc_id: str, text: str, province: str | None, doc_type: str = "faq") -> Chunk:
    meta = {"doc_type": doc_type, "title": f"Tiêu đề {doc_id}", "chunk_index": 0, "source": "test", "updated_at": "x"}
    if province:
        meta["province"] = province
    return Chunk(chunk_id=f"{doc_id}#0", doc_id=doc_id, text=text, metadata=meta)


@pytest.fixture
def retriever() -> HybridRetriever:
    client = QdrantClient(":memory:")
    emb = HashEmbedder()
    ensure_collection(client, COLL, emb.dim)
    chunks = [
        _chunk("homestay:1", "Homestay đồi thông yên tĩnh, có khu nướng bbq ngoài trời", "Đà Lạt"),
        _chunk("homestay:2", "Homestay nhìn ruộng bậc thang, có lò sưởi mùa đông", "Sa Pa"),
        _chunk("homestay:3", "Homestay gần chợ đêm, phòng rộng và sạch sẽ", "Đà Lạt"),
    ]
    upsert_chunks(client, COLL, chunks, emb.embed_documents([c.text for c in chunks]), [encode_sparse_doc(c.text) for c in chunks])
    return HybridRetriever(client, COLL, emb)


def test_province_filter_only_returns_that_province(retriever):
    res = retriever.search("homestay", SearchFilters(province="Sa Pa"))
    assert res and {c.metadata["province"] for c in res} == {"Sa Pa"}
    assert res[0].doc_id == "homestay:2" and res[0].chunk_id == "homestay:2#0"
    assert "lò sưởi" in res[0].text


def test_rare_keyword_ranks_first_thanks_to_bm25(retriever):
    res = retriever.search("chỗ nào có bbq")
    assert res[0].doc_id == "homestay:1"


def test_empty_province_result_retries_without_province(retriever):
    res = retriever.search("homestay", SearchFilters(province="Huế"))
    assert {c.doc_id for c in res} == {"homestay:1", "homestay:2", "homestay:3"}


def test_search_respects_k(retriever):
    assert len(retriever.search("homestay", k=2)) == 2


def test_identity_reranker_cuts_top_n():
    chunks = [RetrievedChunk(chunk_id=f"d{i}#0", doc_id=f"d{i}", text="t", score=1.0 / (i + 1), metadata={}) for i in range(8)]
    out = IdentityReranker().rerank("q", chunks, top_n=5)
    assert [c.doc_id for c in out] == ["d0", "d1", "d2", "d3", "d4"]
