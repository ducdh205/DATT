"""Shared helpers for the retrieval experiments (run from ai-service/ with `uv run python ../eval/experiments/<x>.py`)."""

from __future__ import annotations

import json
import random
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "ai-service"))

from qdrant_client import QdrantClient  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.evaluation.metrics import dedupe_docs, mrr, recall_at_k  # noqa: E402
from app.ingest.embeddings import DenseEmbedder  # noqa: E402
from app.ingest.models import SourceDoc  # noqa: E402
from app.ingest.pipeline import Ingestor  # noqa: E402
from app.ingest.source import BackendDocSource, StaticDocSource  # noqa: E402
from app.ingest.store import DENSE  # noqa: E402

GOLD = ROOT / "eval" / "datasets" / "retrieval_gold.jsonl"
RESULTS = ROOT / "eval" / "results"
COLUMNS = ["config", "recall@5", "mrr", "n_chunks", "index_seconds"]


def load_docs() -> list[SourceDoc]:
    s = get_settings()
    return BackendDocSource(s.backend_url, s.service_key, timeout=120).fetch()


def load_gold(limit: int | None = None) -> list[dict]:
    rows = [json.loads(line) for line in GOLD.read_text("utf-8").splitlines() if line.strip()]
    return rows[:limit] if limit else rows


def subset_for(docs: list[SourceDoc], gold: list[dict], limit: int | None, seed: int = 7) -> list[SourceDoc]:
    """--limit: keep the gold docs plus 4x as many random distractors, so a trial run stays small but non-trivial."""
    if not limit:
        return docs
    wanted = {d for row in gold for d in row["gold_doc_ids"]}
    others = [d for d in docs if d.doc_id not in wanted]
    random.Random(seed).shuffle(others)
    return [d for d in docs if d.doc_id in wanted] + others[: 4 * limit]


def run_config(name: str, docs: list[SourceDoc], gold: list[dict], embedder: DenseEmbedder, strategy: str, size: int, overlap: int) -> dict:
    client = QdrantClient(url=get_settings().qdrant_url, timeout=120)
    collection = f"exp_{name}".replace("/", "_")
    if client.collection_exists(collection):
        client.delete_collection(collection)
    try:
        embedder.embed_query("khởi động")  # load the model outside the timed section
        ing = Ingestor(client, collection, embedder, StaticDocSource(docs), size=size, overlap=overlap, strategy=strategy)  # type: ignore[arg-type]
        t0 = time.perf_counter()
        report = ing.ingest_all()
        index_seconds = time.perf_counter() - t0
        recalls, mrrs = [], []
        for row in gold:
            hits = client.query_points(collection, query=embedder.embed_query(row["question"]), using=DENSE, limit=30, with_payload=["doc_id"]).points
            ranked = dedupe_docs([h.payload["doc_id"] for h in hits])
            recalls.append(recall_at_k(ranked, set(row["gold_doc_ids"]), 5))
            mrrs.append(mrr(ranked, set(row["gold_doc_ids"])))
        return {
            "config": name,
            "recall@5": round(sum(recalls) / len(recalls), 4),
            "mrr": round(sum(mrrs) / len(mrrs), 4),
            "n_chunks": report.chunks,
            "index_seconds": round(index_seconds, 1),
        }
    finally:
        client.delete_collection(collection)


def write_results(stem: str, rows: list[dict], meta: dict) -> None:
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / f"{stem}.json").write_text(json.dumps({"meta": meta, "rows": rows}, ensure_ascii=False, indent=2) + "\n", "utf-8")
    lines = [f"# {meta['title']}", "", f"Câu hỏi: {meta['questions']}, tài liệu: {meta['docs']}. {meta.get('note', '')}".strip(), ""]
    lines += ["| " + " | ".join(COLUMNS) + " |", "|" + "---|" * len(COLUMNS)]
    lines += ["| " + " | ".join(str(r[c]) for c in COLUMNS) + " |" for r in rows]
    (RESULTS / f"{stem}.md").write_text("\n".join(lines) + "\n", "utf-8")
    print("\n".join(lines))
