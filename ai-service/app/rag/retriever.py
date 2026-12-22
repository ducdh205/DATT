"""Hybrid search over the Qdrant collection: dense (bge-m3) + sparse BM25 prefetches fused with RRF."""

from qdrant_client import QdrantClient, models

from app.ingest.embeddings import DenseEmbedder
from app.ingest.sparse import encode_sparse_query
from app.ingest.store import DENSE, SPARSE
from app.rag.models import RetrievedChunk, SearchFilters

RETRIEVE_K = 20
_RESERVED = ("chunk_id", "doc_id", "text")


def _qdrant_filter(f: SearchFilters | None) -> models.Filter | None:
    if f is None:
        return None
    must: list[models.Condition] = []
    if f.province:
        must.append(models.FieldCondition(key="province", match=models.MatchValue(value=f.province)))
    if f.homestay_id is not None:
        must.append(models.FieldCondition(key="homestay_id", match=models.MatchValue(value=f.homestay_id)))
    if f.doc_types:
        must.append(models.FieldCondition(key="doc_type", match=models.MatchAny(any=f.doc_types)))
    return models.Filter(must=must) if must else None


def _to_chunk(point: models.ScoredPoint) -> RetrievedChunk:
    """Qdrant point → RetrievedChunk; payload keys other than chunk_id/doc_id/text become metadata."""
    payload = dict(point.payload or {})
    return RetrievedChunk(
        chunk_id=payload.get("chunk_id", str(point.id)),
        doc_id=payload.get("doc_id", ""),
        text=payload.get("text", ""),
        score=float(point.score),
        metadata={key: v for key, v in payload.items() if key not in _RESERVED},
    )


class HybridRetriever:
    def __init__(self, client: QdrantClient, collection: str, embedder: DenseEmbedder):
        self.client = client
        self.collection = collection
        self.embedder = embedder

    def _query(self, query: str, filters: SearchFilters | None, k: int, use_sparse: bool) -> list[RetrievedChunk]:
        flt = _qdrant_filter(filters)
        dense = self.embedder.embed_query(query)
        if use_sparse:
            res = self.client.query_points(
                self.collection,
                prefetch=[
                    models.Prefetch(query=dense, using=DENSE, filter=flt, limit=k),
                    models.Prefetch(query=encode_sparse_query(query), using=SPARSE, filter=flt, limit=k),
                ],
                query=models.FusionQuery(fusion=models.Fusion.RRF),
                limit=k,
                with_payload=True,
            )
        else:
            res = self.client.query_points(self.collection, query=dense, using=DENSE, query_filter=flt, limit=k, with_payload=True)
        return [_to_chunk(p) for p in res.points]

    def search(self, query: str, filters: SearchFilters | None = None, k: int = RETRIEVE_K, use_sparse: bool = True) -> list[RetrievedChunk]:
        """Top-k chunks. A province filter that matches nothing (odd spelling, untagged general docs) is dropped and retried."""
        res = self._query(query, filters, k, use_sparse)
        if not res and filters is not None and filters.province:
            res = self._query(query, filters.model_copy(update={"province": None}), k, use_sparse)
        return res
