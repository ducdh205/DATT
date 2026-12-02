import unicodedata

import pytest

from app.ingest.chunking import chunk_document
from app.ingest.models import Chunk, SourceDoc

words = lambda s: len(s.split())  # noqa: E731  (word count stands in for the bge-m3 tokenizer)


def doc(content: str, doc_id: str = "room:5", title: str = "Phòng Thông – Mây Homestay") -> SourceDoc:
    return SourceDoc.model_validate(
        {
            "docId": doc_id,
            "docType": "room",
            "title": title,
            "content": content,
            "metadata": {"province": "Đà Lạt", "homestayId": 7, "roomId": 5, "updatedAt": "2026-11-30T10:00:00.000Z", "source": "homestay"},
        }
    )


def long_text(n_words: int) -> str:
    sentences, i = [], 0
    while i < n_words:
        sentences.append(" ".join(f"từ{i + j}" for j in range(10)) + ".")
        i += 10
    # paragraphs of 5 sentences
    return "\n\n".join(" ".join(sentences[k : k + 5]) for k in range(0, len(sentences), 5))


def body(c: Chunk, title: str) -> str:
    assert c.text.startswith(title + "\n")
    return c.text[len(title) + 1 :]


def test_source_doc_accepts_backend_camel_case():
    d = doc("nội dung")
    assert d.doc_id == "room:5" and d.doc_type == "room"
    assert d.metadata.homestay_id == 7 and d.metadata.room_id == 5


def test_recursive_respects_size_and_overlaps():
    d = doc(long_text(1200))
    chunks = chunk_document(d, "recursive", size=512, overlap=64, length_fn=words)
    assert len(chunks) >= 3
    for c in chunks:
        assert words(body(c, d.title)) <= 512
    for a, b in zip(chunks, chunks[1:]):
        tail = body(a, d.title).split()[-5:]
        assert " ".join(tail) in body(b, d.title), "adjacent chunks should overlap"


def test_short_and_empty_documents():
    assert len(chunk_document(doc(long_text(20)), "recursive", length_fn=words)) == 1
    assert chunk_document(doc(""), "recursive", length_fn=words) == []
    assert chunk_document(doc("   \n\n "), "recursive", length_fn=words) == []


def test_heading_strategy_one_chunk_per_section():
    content = "## Giờ giấc\nNhận phòng 14h.\n\n## Thú cưng\nKhông nhận thú cưng.\n\n## Hút thuốc\nCấm hút thuốc trong phòng."
    d = doc(content, title="Nội quy Mây")
    chunks = chunk_document(d, "heading", size=512, overlap=64, length_fn=words)
    assert len(chunks) == 3
    assert all(c.text.startswith("Nội quy Mây\n") for c in chunks)
    assert "Thú cưng" in chunks[1].text and "Hút thuốc" not in chunks[1].text


def test_heading_long_section_is_split_further():
    content = "## Dài\n" + long_text(300) + "\n\n## Ngắn\nMột câu."
    chunks = chunk_document(doc(content), "heading", size=100, overlap=10, length_fn=words)
    assert len(chunks) >= 4
    assert all(words(body(c, "Phòng Thông – Mây Homestay")) <= 100 for c in chunks)


def test_fixed_strategy_respects_size():
    d = doc(long_text(600))
    chunks = chunk_document(d, "fixed", size=100, overlap=10, length_fn=words)
    assert len(chunks) >= 6
    assert all(words(body(c, d.title)) <= 100 for c in chunks)


def test_chunk_ids_and_metadata():
    chunks = chunk_document(doc(long_text(1200)), "recursive", size=512, overlap=64, length_fn=words)
    assert [c.chunk_id for c in chunks[:2]] == ["room:5#0", "room:5#1"]
    m = chunks[1].metadata
    assert m["doc_type"] == "room" and m["title"] == "Phòng Thông – Mây Homestay" and m["chunk_index"] == 1
    assert m["province"] == "Đà Lạt" and m["homestay_id"] == 7 and m["room_id"] == 5
    assert chunks[1].doc_id == "room:5"


def test_text_is_normalised_to_nfc():
    nfd = unicodedata.normalize("NFD", "Phòng ở Đà Lạt có lò sưởi.")
    c = chunk_document(doc(nfd), "recursive", length_fn=words)[0]
    assert unicodedata.is_normalized("NFC", c.text)
    assert "Đà Lạt" in c.text


def test_semantic_requires_embeddings():
    with pytest.raises(ValueError):
        chunk_document(doc(long_text(100)), "semantic", length_fn=words)


@pytest.mark.parametrize("raw", [unicodedata.normalize("NFD", "Đà Lạt"), "TP. Đà Lạt", "Da Lat"])
def test_payload_province_is_canonical(raw):
    d = doc("Phòng có ban công.")
    d.metadata.province = raw
    assert chunk_document(d, length_fn=len)[0].metadata["province"] == "Đà Lạt"


def test_unknown_province_is_still_nfc():
    d = doc("Phòng có ban công.")
    d.metadata.province = unicodedata.normalize("NFD", "Côn Đảo")
    assert chunk_document(d, length_fn=len)[0].metadata["province"] == unicodedata.normalize("NFC", "Côn Đảo")
