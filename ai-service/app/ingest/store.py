"""Ghi và xóa dữ liệu trong Qdrant. Mỗi đoạn tài liệu có hai vector: `dense` (ý nghĩa) và `bm25` (từ khóa)."""

import uuid

from qdrant_client import QdrantClient, models

from app.ingest.models import Chunk

DENSE = "dense"
SPARSE = "bm25"
UPSERT_BATCH = 256


def ensure_collection(client: QdrantClient, name: str, dense_dim: int) -> None:
    """Tạo collection nếu chưa có, kèm chỉ mục cho các trường dùng để lọc."""
    if client.collection_exists(name):
        return
    client.create_collection(
        name,
        vectors_config={DENSE: models.VectorParams(size=dense_dim, distance=models.Distance.COSINE)},
        sparse_vectors_config={SPARSE: models.SparseVectorParams(modifier=models.Modifier.IDF)},
    )
    for field in ("doc_id", "doc_type", "province"):
        client.create_payload_index(name, field, models.PayloadSchemaType.KEYWORD)
    client.create_payload_index(name, "homestay_id", models.PayloadSchemaType.INTEGER)


def point_id(chunk_id: str) -> str:
    """Qdrant cần id dạng UUID. Cùng chunk_id luôn cho cùng UUID, nên ghi lại sẽ đè lên bản cũ."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, chunk_id))


def upsert_chunks(client: QdrantClient, name: str, chunks: list[Chunk], dense: list[list[float]], sparse: list[models.SparseVector]) -> int:
    if not (len(chunks) == len(dense) == len(sparse)):
        raise ValueError("chunks, dense and sparse must have the same length")
    points = [
        models.PointStruct(
            id=point_id(chunk.chunk_id),
            vector={DENSE: dense_vector, SPARSE: sparse_vector},
            payload={**chunk.metadata, "chunk_id": chunk.chunk_id, "doc_id": chunk.doc_id, "text": chunk.text},
        )
        for chunk, dense_vector, sparse_vector in zip(chunks, dense, sparse)
    ]
    for start in range(0, len(points), UPSERT_BATCH):
        client.upsert(name, points[start : start + UPSERT_BATCH], wait=True)
    return len(points)


def delete_where(client: QdrantClient, name: str, *, doc_ids: list[str] | None = None, homestay_id: int | None = None) -> None:
    conditions: list[models.FieldCondition] = []
    if doc_ids:
        conditions.append(models.FieldCondition(key="doc_id", match=models.MatchAny(any=doc_ids)))
    if homestay_id is not None:
        conditions.append(models.FieldCondition(key="homestay_id", match=models.MatchValue(value=homestay_id)))
    if not conditions:
        return  # không có điều kiện thì không xóa gì, tránh lỡ tay xóa cả kho
    client.delete(name, points_selector=models.FilterSelector(filter=models.Filter(should=conditions)), wait=True)
