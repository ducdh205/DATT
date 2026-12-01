import uuid

from qdrant_client import QdrantClient

from app.ingest.models import Chunk
from app.ingest.sparse import encode_sparse_doc
from app.ingest.store import delete_where, ensure_collection, point_id, upsert_chunks


def _chunk(cid: str, homestay_id: int | None = None) -> Chunk:
    meta = {"doc_type": "room", "title": "T", "chunk_index": 0, "source": "test", "updated_at": "x"}
    if homestay_id is not None:
        meta["homestay_id"] = homestay_id
    return Chunk(chunk_id=cid, doc_id=cid.split("#")[0], text=f"văn bản {cid}", metadata=meta)


def test_point_id_is_uuid5_of_chunk_id():
    assert point_id("kb:1#0") == str(uuid.uuid5(uuid.NAMESPACE_URL, "kb:1#0"))


def test_ensure_collection_creates_dense_and_bm25_once():
    c = QdrantClient(":memory:")
    ensure_collection(c, "kb", 8)
    ensure_collection(c, "kb", 8)  # idempotent
    info = c.get_collection("kb")
    assert info.config.params.vectors["dense"].size == 8
    assert "bm25" in info.config.params.sparse_vectors


def test_upsert_payload_and_delete_by_homestay_and_doc():
    c = QdrantClient(":memory:")
    ensure_collection(c, "kb", 4)
    chunks = [_chunk("room:1#0", 1), _chunk("room:2#0", 2), _chunk("kb:9#0")]
    n = upsert_chunks(c, "kb", chunks, [[1.0, 0, 0, 0]] * 3, [encode_sparse_doc(ch.text) for ch in chunks])
    assert n == 3
    p = c.retrieve("kb", [point_id("room:1#0")], with_payload=True)[0]
    assert p.payload["chunk_id"] == "room:1#0" and p.payload["doc_id"] == "room:1" and p.payload["homestay_id"] == 1
    assert p.payload["text"] == "văn bản room:1#0"

    delete_where(c, "kb", homestay_id=1)
    delete_where(c, "kb", doc_ids=["kb:9"])
    left = {pt.payload["chunk_id"] for pt in c.scroll("kb", with_payload=True)[0]}
    assert left == {"room:2#0"}
