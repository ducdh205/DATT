"""Build eval/datasets/retrieval_gold.jsonl: ~120 questions, each answerable from one random chunk.

Chunks come from the real corpus (backend /internal/docs, recursive 512/64), sampled with seed 7. The gold
label is the chunk's *document*, so the set stays valid for any chunking. LLM calls are cached in
data/raw/cache (same CachedLLM as datagen), 4 chunks per call, with backoff on rate limits.

    cd ai-service && uv run python ../eval/experiments/build_retrieval_gold.py [--n 120] [--limit 8]
"""

import argparse
import json
import random
import time

from pydantic import BaseModel, Field

from common import GOLD, ROOT, load_docs

from app.ingest.chunking import chunk_document
from app.llm import get_chat_model
from scripts.datagen.llm_cache import CachedLLM

PER_CALL = 4


class GoldBatch(BaseModel):
    questions: list[str] = Field(description="Đúng một câu hỏi cho mỗi đoạn, cùng thứ tự các đoạn")


def prompt(chunks) -> str:
    parts = "\n\n".join(f"### Đoạn {i + 1}\n{c.text}" for i, c in enumerate(chunks))
    return f"""Bạn tạo bộ câu hỏi kiểm thử cho chatbot của sàn đặt phòng homestay.
Với MỖI đoạn dưới đây, viết đúng một câu hỏi tiếng Việt có dấu mà khách hoặc chủ nhà có thể hỏi chatbot,
trả lời được bằng thông tin trong đoạn đó. Câu hỏi tự nhiên, không chép nguyên câu trong đoạn,
nêu đủ tên riêng (tên homestay, tên phòng, địa phương) nếu cần để biết đang hỏi về đâu.
Trả về đúng {len(chunks)} câu hỏi, đúng thứ tự các đoạn.

{parts}"""


def generate_with_backoff(llm: CachedLLM, text: str) -> GoldBatch:
    for attempt in range(8):
        try:
            return llm.generate(text, GoldBatch)
        except Exception as e:  # provider rate limits surface as different exception types
            if "429" not in str(e) and "rate" not in str(e).lower():
                raise
            wait = 15 * (attempt + 1)
            print(f"rate limited, waiting {wait}s", flush=True)
            time.sleep(wait)
    raise RuntimeError("still rate limited after retries")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=120)
    ap.add_argument("--limit", type=int, default=None, help="only this many questions (trial run, not written to the gold file)")
    args = ap.parse_args()
    n = args.limit or args.n

    docs = load_docs()
    chunks = [c for d in docs for c in chunk_document(d, "recursive", 512, 64)]
    sample = random.Random(7).sample(chunks, n)
    llm = CachedLLM(get_chat_model("main"), cache_dir=ROOT / "data" / "raw" / "cache")

    rows = []
    for start in range(0, n, PER_CALL):
        part = sample[start : start + PER_CALL]
        out = generate_with_backoff(llm, prompt(part))
        if len(out.questions) != len(part):
            print(f"batch {start}: expected {len(part)} questions, got {len(out.questions)}; keeping the matched prefix", flush=True)
        for c, q in zip(part, out.questions):
            if q.strip():
                rows.append({"question": q.strip(), "gold_doc_ids": [c.doc_id], "doc_type": c.metadata["doc_type"], "chunk_id": c.chunk_id})
        print(f"{len(rows)}/{n}", flush=True)

    text = "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows)
    if args.limit:
        print(text)
    else:
        GOLD.parent.mkdir(parents=True, exist_ok=True)
        GOLD.write_text(text, "utf-8")
        print(f"wrote {len(rows)} questions to {GOLD} (llm calls {llm.misses}, cache hits {llm.hits})")


if __name__ == "__main__":
    main()
