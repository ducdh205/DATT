"""Ingestion: fetch SourceDocs → chunk → dense + sparse embed → upsert into Qdrant.

    uv run python -m app.ingest.pipeline --full [--out ../eval/results/ingest.json]
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

from pydantic import BaseModel
from qdrant_client import QdrantClient, models
from qdrant_client.models import SparseVector

from app.ingest.chunking import LengthFn, Strategy, chunk_document
from app.ingest.embeddings import DenseEmbedder, as_langchain
from app.ingest.models import Chunk, SourceDoc
from app.ingest.source import DocSource
from app.ingest.sparse import encode_sparse_doc
from app.ingest.store import delete_where, ensure_collection, point_id, upsert_chunks

PRUNE_BATCH = 1024  # point ids scrolled / deleted per Qdrant call


class IngestReport(BaseModel):
    docs: int
    chunks: int


class Ingestor:
    def __init__(
        self,
        client: QdrantClient,
        collection: str,
        embedder: DenseEmbedder,
        source: DocSource,
        size: int = 512,
        overlap: int = 64,
        strategy: Strategy = "recursive",
        length_fn: LengthFn | None = None,
        batch: int = 64,
    ):
        self.client = client
        self.collection = collection
        self.embedder = embedder
        self.source = source
        self.size = size
        self.overlap = overlap
        self.strategy = strategy
        self.length_fn = length_fn
        self.batch = batch

    def _chunks(self, docs: list[SourceDoc]) -> list[Chunk]:
        emb = as_langchain(self.embedder) if self.strategy == "semantic" else None
        return [c for d in docs for c in chunk_document(d, self.strategy, self.size, self.overlap, self.length_fn, emb)]

    def _embed(self, chunks: list[Chunk]) -> tuple[list[list[float]], list[SparseVector]]:
        dense: list[list[float]] = []
        for start in range(0, len(chunks), self.batch):
            dense.extend(self.embedder.embed_documents([c.text for c in chunks[start : start + self.batch]]))
        return dense, [encode_sparse_doc(c.text) for c in chunks]

    def _prepare(self, docs: list[SourceDoc]) -> tuple[list[Chunk], list[list[float]], list[SparseVector]]:
        """Chunk and embed `docs`, then make sure the collection exists. Nothing in Qdrant is changed yet."""
        chunks = self._chunks(docs)
        dense, sparse = self._embed(chunks)
        ensure_collection(self.client, self.collection, self.embedder.dim)
        return chunks, dense, sparse

    def _prune_except(self, keep: set[str]) -> None:
        """Delete every point whose id is not in `keep` (docs that left the source, chunks past a doc's new count)."""
        stale: list[models.ExtendedPointId] = []
        offset = None
        while True:
            points, offset = self.client.scroll(self.collection, limit=PRUNE_BATCH, offset=offset, with_payload=False, with_vectors=False)
            stale.extend(p.id for p in points if str(p.id) not in keep)
            if offset is None:
                break
        for start in range(0, len(stale), PRUNE_BATCH):
            batch = stale[start : start + PRUNE_BATCH]
            self.client.delete(self.collection, points_selector=models.PointIdsList(points=batch), wait=True)

    def ingest_all(self) -> IngestReport:
        """Make the collection match the source: upsert every chunk (ids derive from chunk_id), then drop the rest."""
        docs = self.source.fetch()
        chunks, dense, sparse = self._prepare(docs)
        upsert_chunks(self.client, self.collection, chunks, dense, sparse)
        self._prune_except({point_id(c.chunk_id) for c in chunks})
        self.source.mark_indexed([d.doc_id for d in docs])
        return IngestReport(docs=len(docs), chunks=len(chunks))

    def sync(self, homestay_id: int | None = None, doc_ids: list[str] | None = None, deleted: bool = False) -> IngestReport:
        if homestay_id is None and not doc_ids:
            raise ValueError("sync needs homestay_id or doc_ids")
        if homestay_id is not None and doc_ids:
            raise ValueError("sync takes homestay_id or doc_ids, not both")  # the backend feed ignores docIds then
        # Fetch, chunk and embed first: if the backend or the model fails, nothing has been deleted yet.
        docs = [] if deleted else self.source.fetch(homestay_id=homestay_id, doc_ids=doc_ids)
        chunks, dense, sparse = self._prepare(docs)
        delete_where(self.client, self.collection, doc_ids=doc_ids, homestay_id=homestay_id)
        upsert_chunks(self.client, self.collection, chunks, dense, sparse)
        self.source.mark_indexed([d.doc_id for d in docs])
        return IngestReport(docs=len(docs), chunks=len(chunks))


def build_ingestor() -> Ingestor:
    from app.config import get_settings
    from app.ingest.embeddings import make_embedder
    from app.ingest.source import BackendDocSource

    s = get_settings()
    return Ingestor(
        QdrantClient(url=s.qdrant_url),
        s.collection,
        make_embedder(s.embed_model),  # type: ignore[arg-type]
        BackendDocSource(s.backend_url, s.service_key),
        size=s.chunk_size,
        overlap=s.chunk_overlap,
    )


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--full", action="store_true", required=True)
    ap.add_argument("--out", type=Path, default=None, help="write a JSON report (docs, chunks, seconds)")
    args = ap.parse_args()

    ing = build_ingestor()
    t0 = time.perf_counter()
    report = ing.ingest_all()
    result = {
        **report.model_dump(),
        "seconds": round(time.perf_counter() - t0, 1),
        "embedder": ing.embedder.name,
        "collection": ing.collection,
        "points": ing.client.count(ing.collection).count,
        "chunk_size": ing.size,
        "chunk_overlap": ing.overlap,
    }
    text = json.dumps(result, ensure_ascii=False, indent=2)
    print(text)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text + "\n", "utf-8")


if __name__ == "__main__":
    main()
