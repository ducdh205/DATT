"""Đưa tài liệu vào kho tìm kiếm: lấy từ backend → cắt nhỏ → đổi thành vector → ghi vào Qdrant.

Chạy tay cho toàn bộ dữ liệu:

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

PRUNE_BATCH = 1024  # số điểm xử lý trong mỗi lần gọi Qdrant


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
        embeddings = as_langchain(self.embedder) if self.strategy == "semantic" else None
        chunks: list[Chunk] = []
        for doc in docs:
            chunks.extend(chunk_document(doc, self.strategy, self.size, self.overlap, self.length_fn, embeddings))
        return chunks

    def _embed(self, chunks: list[Chunk]) -> tuple[list[list[float]], list[SparseVector]]:
        texts = [chunk.text for chunk in chunks]
        dense: list[list[float]] = []
        for start in range(0, len(texts), self.batch):
            dense.extend(self.embedder.embed_documents(texts[start : start + self.batch]))
        return dense, [encode_sparse_doc(text) for text in texts]

    def _prepare(self, docs: list[SourceDoc]) -> tuple[list[Chunk], list[list[float]], list[SparseVector]]:
        """Làm hết phần dễ lỗi (cắt nhỏ, tính vector) trước khi đụng vào dữ liệu trong Qdrant."""
        chunks = self._chunks(docs)
        dense, sparse = self._embed(chunks)
        ensure_collection(self.client, self.collection, self.embedder.dim)
        return chunks, dense, sparse

    def _prune_except(self, keep: set[str]) -> None:
        """Xóa mọi điểm không nằm trong `keep`: tài liệu đã bị xóa, hoặc đoạn thừa khi tài liệu ngắn lại."""
        stale: list[models.ExtendedPointId] = []
        offset = None
        while True:
            points, offset = self.client.scroll(self.collection, limit=PRUNE_BATCH, offset=offset, with_payload=False, with_vectors=False)
            stale.extend(point.id for point in points if str(point.id) not in keep)
            if offset is None:  # đã đọc tới trang cuối
                break
        for start in range(0, len(stale), PRUNE_BATCH):
            batch = stale[start : start + PRUNE_BATCH]
            self.client.delete(self.collection, points_selector=models.PointIdsList(points=batch), wait=True)

    def ingest_all(self) -> IngestReport:
        """Đưa toàn bộ tài liệu vào kho. Id của điểm sinh từ chunk_id nên ghi lại sẽ đè lên bản cũ, còn lại thì xóa."""
        docs = self.source.fetch()
        chunks, dense, sparse = self._prepare(docs)
        upsert_chunks(self.client, self.collection, chunks, dense, sparse)
        self._prune_except({point_id(chunk.chunk_id) for chunk in chunks})
        self.source.mark_indexed([doc.doc_id for doc in docs])
        return IngestReport(docs=len(docs), chunks=len(chunks))

    def sync(self, homestay_id: int | None = None, doc_ids: list[str] | None = None, deleted: bool = False) -> IngestReport:
        """Cập nhật một homestay hoặc vài tài liệu vừa thay đổi. deleted=True thì chỉ xóa."""
        if homestay_id is None and not doc_ids:
            raise ValueError("sync needs homestay_id or doc_ids")
        if homestay_id is not None and doc_ids:
            raise ValueError("sync takes homestay_id or doc_ids, not both")
        # Chuẩn bị xong mới xóa bản cũ: nếu backend hoặc model lỗi thì dữ liệu cũ vẫn còn.
        docs = [] if deleted else self.source.fetch(homestay_id=homestay_id, doc_ids=doc_ids)
        chunks, dense, sparse = self._prepare(docs)
        delete_where(self.client, self.collection, doc_ids=doc_ids, homestay_id=homestay_id)
        upsert_chunks(self.client, self.collection, chunks, dense, sparse)
        self.source.mark_indexed([doc.doc_id for doc in docs])
        return IngestReport(docs=len(docs), chunks=len(chunks))


def build_ingestor() -> Ingestor:
    from app.config import get_settings
    from app.ingest.embeddings import make_embedder
    from app.ingest.source import BackendDocSource

    settings = get_settings()
    return Ingestor(
        QdrantClient(url=settings.qdrant_url),
        settings.collection,
        make_embedder(settings.embed_model),  # type: ignore[arg-type]
        BackendDocSource(settings.backend_url, settings.service_key),
        size=settings.chunk_size,
        overlap=settings.chunk_overlap,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--full", action="store_true", required=True)
    parser.add_argument("--out", type=Path, default=None, help="write a JSON report (docs, chunks, seconds)")
    args = parser.parse_args()

    ingestor = build_ingestor()
    started_at = time.perf_counter()
    report = ingestor.ingest_all()
    result = {
        **report.model_dump(),
        "seconds": round(time.perf_counter() - started_at, 1),
        "embedder": ingestor.embedder.name,
        "collection": ingestor.collection,
        "points": ingestor.client.count(ingestor.collection).count,
        "chunk_size": ingestor.size,
        "chunk_overlap": ingestor.overlap,
    }
    text = json.dumps(result, ensure_ascii=False, indent=2)
    print(text)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text + "\n", "utf-8")


if __name__ == "__main__":
    main()
