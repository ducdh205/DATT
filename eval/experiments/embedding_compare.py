"""Compare embedding models with the same chunking (recursive 512/64, doc-level recall@5 / MRR).

    cd ai-service && uv run python ../eval/experiments/embedding_compare.py [--limit 10]
"""

import argparse

from common import load_docs, load_gold, run_config, subset_for, write_results

from app.ingest.embeddings import make_embedder

MODELS = ["bge-m3", "e5-large", "vn-embedding"]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=None, help="only N questions and a small corpus (trial run)")
    ap.add_argument("--only", nargs="*", default=None, help="model names to run")
    args = ap.parse_args()

    gold = load_gold(args.limit)
    docs = subset_for(load_docs(), gold, args.limit)
    rows = []
    for name in MODELS:
        if args.only and name not in args.only:
            continue
        rows.append(run_config(name, docs, gold, make_embedder(name), "recursive", 512, 64))  # type: ignore[arg-type]
        print(rows[-1], flush=True)
    write_results(
        "embedding" if not args.limit else "embedding.trial",
        rows,
        {"title": "So sánh model embedding (recursive 512/64, dense)", "questions": len(gold), "docs": len(docs), "note": "recall@5 và MRR tính ở mức tài liệu."},
    )


if __name__ == "__main__":
    main()
