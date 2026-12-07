"""Qdrant hybrid collection: named dense vector `dense` (cosine) + sparse `bm25` (IDF modifier)."""

import uuid

from qdrant_client import QdrantClient, models

from app.ingest.models import Chunk

DENSE = "dense"
SPARSE = "bm25"
UPSERT_BATCH = 256


def ensure_collection(client: QdrantClient, name: str, dense_dim: int) -> None:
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
    return str(uuid.uuid5(uuid.NAMESPACE_URL, chunk_id))


def upsert_chunks(client: QdrantClient, name: str, chunks: list[Chunk], dense: list[list[float]], sparse: list[models.SparseVector]) -> int:
    if not (len(chunks) == len(dense) == len(sparse)):
        raise ValueError("chunks, dense and sparse must have the same length")
    points = [
        models.PointStruct(
            id=point_id(c.chunk_id),
            vector={DENSE: d, SPARSE: s},
            payload={**c.metadata, "chunk_id": c.chunk_id, "doc_id": c.doc_id, "text": c.text},
        )
        for c, d, s in zip(chunks, dense, sparse)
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
        return  # never wipe the collection by accident
    client.delete(name, points_selector=models.FilterSelector(filter=models.Filter(should=conditions)), wait=True)
