"""Compare chunking strategies (all with bge-m3 dense, doc-level recall@5 / MRR).

    cd ai-service && uv run python ../eval/experiments/chunking_compare.py [--limit 10]
"""

import argparse

from common import load_docs, load_gold, run_config, subset_for, write_results

from app.ingest.embeddings import make_embedder

CONFIGS = [
    ("fixed-512/64", "fixed", 512, 64),
    ("recursive-256/32", "recursive", 256, 32),
    ("recursive-512/64", "recursive", 512, 64),
    ("recursive-1024/128", "recursive", 1024, 128),
    ("heading", "heading", 512, 64),
    ("semantic", "semantic", 512, 64),
]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=None, help="only N questions and a small corpus (trial run)")
    ap.add_argument("--only", nargs="*", default=None, help="config names to run")
    args = ap.parse_args()

    gold = load_gold(args.limit)
    docs = subset_for(load_docs(), gold, args.limit)
    embedder = make_embedder("bge-m3")
    rows = []
    for name, strategy, size, overlap in CONFIGS:
        if args.only and name not in args.only:
            continue
        rows.append(run_config(name, docs, gold, embedder, strategy, size, overlap))
        print(rows[-1], flush=True)
    write_results(
        "chunking" if not args.limit else "chunking.trial",
        rows,
        {"title": "So sánh chiến lược chunking (bge-m3, dense)", "questions": len(gold), "docs": len(docs), "note": "recall@5 và MRR tính ở mức tài liệu."},
    )


if __name__ == "__main__":
    main()
