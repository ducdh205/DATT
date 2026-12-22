from app.ingest.chunking import chunk_document
from tests.ingest_fixtures import chunk_ids, doc, make_ingestor, three_docs, word_len


def _expected_chunks(docs) -> int:
    return sum(len(chunk_document(d, size=60, overlap=10, length_fn=word_len)) for d in docs)


def test_ingest_all_upserts_every_chunk():
    docs = three_docs()
    ing = make_ingestor(docs)
    report = ing.ingest_all()
    assert report.docs == 3 and report.chunks == _expected_chunks(docs) > 3
    assert ing.client.count(ing.collection).count == report.chunks


def test_ingest_all_twice_keeps_point_count():
    ing = make_ingestor(three_docs())
    first = ing.ingest_all().chunks
    ing.ingest_all()
    assert ing.client.count(ing.collection).count == first


def test_sync_homestay_removes_orphan_chunks_when_content_shrinks():
    docs = three_docs()
    ing = make_ingestor(docs)
    ing.ingest_all()
    before = chunk_ids(ing)
    assert "homestay:1#3" in before

    docs[0] = doc("homestay:1", "Giờ chỉ còn một câu ngắn.", "homestay_overview", homestay_id=1, province="Đà Lạt")
    ing.source.docs = docs
    report = ing.sync(homestay_id=1)

    after = chunk_ids(ing)
    assert {c for c in after if c.startswith("homestay:1#")} == {"homestay:1#0"}
    assert "kb:1#0" in after  # other docs untouched
    assert report.docs == 2  # homestay:1 + room:7 belong to homestay 1


def test_sync_deleted_doc_ids_removes_their_points():
    ing = make_ingestor(three_docs())
    ing.ingest_all()
    report = ing.sync(homestay_id=None, doc_ids=["kb:1"], deleted=True)
    assert report.docs == 0 and report.chunks == 0
    assert not any(c.startswith("kb:1#") for c in chunk_ids(ing))


def test_sync_keeps_collection_when_source_fails():
    import httpx
    import pytest

    ing = make_ingestor(three_docs())
    ing.ingest_all()
    before = chunk_ids(ing)

    def boom(**_):
        raise httpx.ConnectError("down")

    ing.source.fetch = boom
    with pytest.raises(httpx.ConnectError):
        ing.sync(homestay_id=1)
    assert chunk_ids(ing) == before


def test_ingest_all_removes_docs_that_left_the_source():
    docs = three_docs()
    ing = make_ingestor(docs)
    ing.ingest_all()
    ing.source.docs = [d for d in docs if d.doc_id != "room:7"]
    ing.ingest_all()
    assert not any(c.startswith("room:7#") for c in chunk_ids(ing))
    assert "kb:1#0" in chunk_ids(ing)


def test_ingest_all_removes_chunks_beyond_new_count():
    docs = three_docs()
    ing = make_ingestor(docs)
    ing.ingest_all()
    docs[0] = doc("homestay:1", "Ngắn.", "homestay_overview", homestay_id=1)
    ing.source.docs = docs
    ing.ingest_all()
    assert {c for c in chunk_ids(ing) if c.startswith("homestay:1#")} == {"homestay:1#0"}


def test_sync_keeps_old_chunks_when_embedding_fails():
    import pytest

    ing = make_ingestor(three_docs())
    ing.ingest_all()
    before = chunk_ids(ing)

    def broken(texts):
        raise RuntimeError("model crashed")

    ing.embedder.embed_documents = broken
    with pytest.raises(RuntimeError):
        ing.sync(homestay_id=1)
    assert chunk_ids(ing) == before


def test_indexed_docs_are_reported_to_the_source():
    ing = make_ingestor(three_docs())
    ing.ingest_all()
    assert ing.source.indexed == ["homestay:1", "room:7", "kb:1"]
    ing.sync(doc_ids=["kb:1"], deleted=True)
    assert len(ing.source.indexed) == 3  # a deleted doc is not "indexed"
