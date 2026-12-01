"""Shared test helpers for the ingestion tests (in-memory Qdrant, hash embeddings, static docs)."""

from qdrant_client import QdrantClient

from app.ingest.embeddings import HashEmbedder
from app.ingest.models import SourceDoc
from app.ingest.pipeline import Ingestor
from app.ingest.source import StaticDocSource

COLLECTION = "test_kb"


def word_len(text: str) -> int:
    return len(text.split())


def doc(doc_id: str, content: str, doc_type: str = "faq", homestay_id: int | None = None, province: str | None = None) -> SourceDoc:
    return SourceDoc.model_validate(
        {
            "docId": doc_id,
            "docType": doc_type,
            "title": f"Tiêu đề {doc_id}",
            "content": content,
            "metadata": {"homestayId": homestay_id, "province": province, "updatedAt": "2026-12-01T00:00:00Z", "source": "test"},
        }
    )


def long_text(n_paragraphs: int) -> str:
    return "\n\n".join(f"Đoạn {i}: " + " ".join(f"từ{i}_{j}" for j in range(40)) for i in range(n_paragraphs))


def three_docs() -> list[SourceDoc]:
    return [
        doc("homestay:1", long_text(6), "homestay_overview", homestay_id=1, province="Đà Lạt"),
        doc("room:7", long_text(2), "room", homestay_id=1, province="Đà Lạt"),
        doc("kb:1", "Hỏi: hủy phòng thế nào? Đáp: trước 1 ngày với chính sách linh hoạt.", "faq"),
    ]


def make_ingestor(docs: list[SourceDoc], client: QdrantClient | None = None) -> Ingestor:
    return Ingestor(
        client or QdrantClient(":memory:"), COLLECTION, HashEmbedder(), StaticDocSource(docs), size=60, overlap=10, length_fn=word_len
    )


def chunk_ids(ing: Ingestor) -> set[str]:
    points, _ = ing.client.scroll(ing.collection, limit=10_000, with_payload=True)
    return {p.payload["chunk_id"] for p in points}
