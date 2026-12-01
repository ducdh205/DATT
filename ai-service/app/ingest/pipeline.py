"""Ingestion: fetch SourceDocs → chunk → dense + sparse embed → upsert into Qdrant.

    uv run python -m app.ingest.pipeline --full [--out ../eval/results/ingest.json]
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

from pydantic import BaseModel
from qdrant_client import QdrantClient

from app.ingest.chunking import LengthFn, Strategy, chunk_document
from app.ingest.embeddings import DenseEmbedder, as_langchain
from app.ingest.models import Chunk, SourceDoc
from app.ingest.source import DocSource
from app.ingest.sparse import encode_sparse_doc
from app.ingest.store import delete_where, ensure_collection, upsert_chunks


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

    def _upsert(self, docs: list[SourceDoc]) -> IngestReport:
        ensure_collection(self.client, self.collection, self.embedder.dim)
        chunks = self._chunks(docs)
        for start in range(0, len(chunks), self.batch):
            part = chunks[start : start + self.batch]
            texts = [c.text for c in part]
            upsert_chunks(self.client, self.collection, part, self.embedder.embed_documents(texts), [encode_sparse_doc(t) for t in texts])
        return IngestReport(docs=len(docs), chunks=len(chunks))

    def ingest_all(self) -> IngestReport:
        # Point ids derive from chunk_id, so re-running overwrites instead of duplicating.
        return self._upsert(self.source.fetch())

    def sync(self, homestay_id: int | None = None, doc_ids: list[str] | None = None, deleted: bool = False) -> IngestReport:
        if homestay_id is None and not doc_ids:
            raise ValueError("sync needs homestay_id or doc_ids")
        # Fetch first: if the backend is down nothing has been deleted yet and the collection stays intact.
        docs = [] if deleted else self.source.fetch(homestay_id=homestay_id, doc_ids=doc_ids)
        ensure_collection(self.client, self.collection, self.embedder.dim)
        delete_where(self.client, self.collection, doc_ids=doc_ids, homestay_id=homestay_id)
        return self._upsert(docs) if docs else IngestReport(docs=0, chunks=0)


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
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", "utf-8")


if __name__ == "__main__":
    main()
