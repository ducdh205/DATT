"""Clean the generated dataset (week-15 step of the report).

- normalise every free-text field (NFC, HTML, markdown noise, whitespace);
- canonicalise province names;
- drop knowledge docs shorter than 80 characters;
- drop near-duplicate knowledge docs (MinHash, 5-char shingles, 128 permutations, Jaccard ≥ 0.9), keep the first.

    uv run python -m scripts.datagen.clean --in ../data/generated --out ../data/generated
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from datasketch import MinHash, MinHashLSH
from pydantic import BaseModel

from app.ingest.textnorm import canonical_province, normalize_text

MIN_CHARS = 80
JACCARD = 0.9
NUM_PERM = 128
SHINGLE = 5

TEXT_FIELDS = {
    "homestays": ["name", "district", "address", "description", "house_rules"],
    "rooms": ["name", "description"],
    "reviews": ["comment"],
    "knowledge_docs": ["title", "content"],
    "bookings": ["note", "status_reason"],
}
TABLES = ["users", "homestays", "rooms", "bookings", "reviews", "knowledge_docs"]


class CleanReport(BaseModel):
    total: int  # knowledge docs before cleaning
    dropped_short: int
    dropped_duplicate: int
    fixed_province: int  # homestays + knowledge docs whose province name was changed
    kept: int = 0


def _minhash(text: str) -> MinHash:
    m = MinHash(num_perm=NUM_PERM, seed=1)
    t = text.lower()
    for i in range(max(1, len(t) - SHINGLE + 1)):
        m.update(t[i : i + SHINGLE].encode("utf-8"))
    return m


def _fix_province(row: dict) -> bool:
    p = row.get("province")
    if not p:
        return False
    canon = canonical_province(p)
    if canon and canon != p:
        row["province"] = canon
        return True
    return False


def clean_dataset(in_dir: Path, out_dir: Path) -> CleanReport:
    in_dir, out_dir = Path(in_dir), Path(out_dir)
    data = {t: json.loads((in_dir / f"{t}.json").read_text("utf-8")) for t in TABLES}

    for table, fields in TEXT_FIELDS.items():
        for row in data[table]:
            for f in fields:
                if isinstance(row.get(f), str):
                    row[f] = normalize_text(row[f])

    fixed = sum(_fix_province(r) for r in data["homestays"]) + sum(_fix_province(r) for r in data["knowledge_docs"])

    docs = data["knowledge_docs"]
    total = len(docs)
    long_enough = [d for d in docs if len(d["content"]) >= MIN_CHARS]
    dropped_short = total - len(long_enough)

    lsh = MinHashLSH(threshold=JACCARD, num_perm=NUM_PERM)
    kept_docs, hashes, dropped_dup = [], {}, 0
    for d in long_enough:
        mh = _minhash(d["content"])
        if any(hashes[k].jaccard(mh) >= JACCARD for k in lsh.query(mh)):
            dropped_dup += 1
            continue
        key = str(d["id"])
        lsh.insert(key, mh)
        hashes[key] = mh
        kept_docs.append(d)
    data["knowledge_docs"] = kept_docs

    out_dir.mkdir(parents=True, exist_ok=True)
    for t in TABLES:
        (out_dir / f"{t}.json").write_text(json.dumps(data[t], ensure_ascii=False, indent=1) + "\n", "utf-8")
    report = CleanReport(total=total, dropped_short=dropped_short, dropped_duplicate=dropped_dup, fixed_province=fixed, kept=len(kept_docs))
    (out_dir / "clean_report.json").write_text(json.dumps(report.model_dump(), ensure_ascii=False, indent=1) + "\n", "utf-8")
    return report


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--in", dest="in_dir", type=Path, default=Path("../data/generated"))
    ap.add_argument("--out", dest="out_dir", type=Path, default=Path("../data/generated"))
    args = ap.parse_args()
    print(clean_dataset(args.in_dir, args.out_dir).model_dump_json(indent=2))


if __name__ == "__main__":
    main()
