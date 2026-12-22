"""Tìm đoạn tài liệu trong Qdrant bằng hai cách cùng lúc rồi trộn kết quả:

- dense: so ý nghĩa của câu (vector do model bge-m3 tạo);
- sparse (BM25): so từ khóa, tốt với tên riêng.
"""

from qdrant_client import QdrantClient, models

from app.ingest.embeddings import DenseEmbedder
from app.ingest.sparse import encode_sparse_query
from app.ingest.store import DENSE, SPARSE
from app.rag.models import RetrievedChunk, SearchFilters

RETRIEVE_K = 20
_RESERVED = ("chunk_id", "doc_id", "text")


def _qdrant_filter(filters: SearchFilters | None) -> models.Filter | None:
    if filters is None:
        return None
    conditions: list[models.Condition] = []
    if filters.province:
        conditions.append(models.FieldCondition(key="province", match=models.MatchValue(value=filters.province)))
    if filters.homestay_id is not None:
        conditions.append(models.FieldCondition(key="homestay_id", match=models.MatchValue(value=filters.homestay_id)))
    if filters.doc_types:
        conditions.append(models.FieldCondition(key="doc_type", match=models.MatchAny(any=filters.doc_types)))
    return models.Filter(must=conditions) if conditions else None


def _to_chunk(point: models.ScoredPoint) -> RetrievedChunk:
    payload = dict(point.payload or {})
    return RetrievedChunk(
        chunk_id=payload.get("chunk_id", str(point.id)),
        doc_id=payload.get("doc_id", ""),
        text=payload.get("text", ""),
        score=float(point.score),
        metadata={key: value for key, value in payload.items() if key not in _RESERVED},
    )


class HybridRetriever:
    def __init__(self, client: QdrantClient, collection: str, embedder: DenseEmbedder):
        self.client = client
        self.collection = collection
        self.embedder = embedder

    def search(self, query: str, filters: SearchFilters | None = None, k: int = RETRIEVE_K, use_sparse: bool = True) -> list[RetrievedChunk]:
        """Trả về k đoạn liên quan nhất. Lọc theo tỉnh mà không có kết quả (gõ sai tên tỉnh, tài liệu chung) thì tìm lại không lọc tỉnh."""
        chunks = self._query(query, filters, k, use_sparse)
        if not chunks and filters is not None and filters.province:
            without_province = filters.model_copy(update={"province": None})
            chunks = self._query(query, without_province, k, use_sparse)
        return chunks

    def _query(self, query: str, filters: SearchFilters | None, k: int, use_sparse: bool) -> list[RetrievedChunk]:
        dense_vector = self.embedder.embed_query(query)
        qdrant_filter = _qdrant_filter(filters)
        if use_sparse:
            result = self.client.query_points(
                self.collection,
                prefetch=[
                    models.Prefetch(query=dense_vector, using=DENSE, filter=qdrant_filter, limit=k),
                    models.Prefetch(query=encode_sparse_query(query), using=SPARSE, filter=qdrant_filter, limit=k),
                ],
                # RRF: đoạn đứng cao ở cả hai danh sách thì được xếp lên trên.
                query=models.FusionQuery(fusion=models.Fusion.RRF),
                limit=k,
                with_payload=True,
            )
        else:
            result = self.client.query_points(
                self.collection, query=dense_vector, using=DENSE, query_filter=qdrant_filter, limit=k, with_payload=True
            )
        return [_to_chunk(point) for point in result.points]
