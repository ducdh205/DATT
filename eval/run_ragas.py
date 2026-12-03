"""RAGAS + retrieval metrics for one RAG configuration (ablation of sparse / rerank / rewrite).

Run from ai-service/:  uv run --group eval python ../eval/run_ragas.py --config hybrid_rerank_rewrite

Per question: run build_rag_chain with the config's flags, score Recall@5 / MRR against reference_doc_ids,
then let the judge LLM compute faithfulness, answer_relevancy, context_precision, context_recall.
Unanswerable questions are scored on whether the answer says it has no information.
Every scored question is appended to eval/results/ragas_<config>.jsonl at once, so an interrupted run
(429, daily quota) resumes where it stopped. Results: ragas_<config>.json + eval/results/ragas_summary.md.
"""

from __future__ import annotations

import argparse
import asyncio
import os
import random
import time
from statistics import mean

from common import DATASETS, MAX_HINTED_WAIT, RESULTS, ResultWriter, is_retryable, read_jsonl, retry_after_seconds, with_retry, write_json

from app.config import get_settings  # noqa: E402
from app.evaluation.metrics import dedupe_docs, mrr, recall_at_k  # noqa: E402

CONFIGS = {
    "dense_only": {"use_sparse": False, "use_rerank": False, "use_rewrite": False},
    "hybrid": {"use_sparse": True, "use_rerank": False, "use_rewrite": False},
    "hybrid_rerank": {"use_sparse": True, "use_rerank": True, "use_rewrite": False},
    "hybrid_rerank_rewrite": {"use_sparse": True, "use_rerank": True, "use_rewrite": True},
}
JUDGE_ATTEMPTS = 40  # a judge on a daily token limit may wait a long time; the run resumes anyway if it gives up
RAGAS_METRICS = ["faithfulness", "answer_relevancy", "context_precision", "context_recall"]
SUMMARY_COLUMNS = ["config", "n", "recall@5", "mrr", "ragas_n", *RAGAS_METRICS, "refusal_ok", "p50_s", "p95_s"]
REFUSAL_MARKERS = ("chưa có thông tin", "chưa tìm thấy", "không có thông tin", "không tìm thấy thông tin")
TESTSET = DATASETS / "rag_testset.jsonl"
GROQ_BASE_URL = "https://api.groq.com/openai/v1"
OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"


def ragas_subset(testset: list[dict], n: int, seed: int = 5) -> set[str]:
    """Ids of a fixed random sample of n answerable questions (all of them when n is 0 or too big),
    so every config judged with RAGAS is judged on the same questions."""
    answerable = sorted(r["id"] for r in testset if r["type"] != "unanswerable")
    if n <= 0 or n >= len(answerable):
        return set(answerable)
    return set(random.Random(seed).sample(answerable, n))


def is_refusal(answer: str) -> bool:
    text = answer.lower()
    return any(m in text for m in REFUSAL_MARKERS)


def judge_from(model_str: str):
    """'groq:<model>' or 'openrouter:<model>' → a ragas InstructorLLM on that OpenAI-compatible endpoint (temperature 0)."""
    from openai import AsyncOpenAI
    from ragas.llms import llm_factory

    provider, _, model = model_str.partition(":")
    s = get_settings()
    base_url, key = {
        # GROQ_API_KEY_2 (optional) gives the judge its own daily quota, separate from the chain's key
        # EVAL_JUDGE_GROQ_KEY lets two runs judge in parallel on two keys (same judge model, separate quotas)
        "groq": (GROQ_BASE_URL, os.environ.get("EVAL_JUDGE_GROQ_KEY") or os.environ.get("GROQ_API_KEY_2") or s.groq_api_key),
        "openrouter": (OPENROUTER_BASE_URL, s.openrouter_api_key),
    }[provider]
    client = AsyncOpenAI(base_url=base_url, api_key=key, max_retries=0)  # with_retry owns the backoff
    # gpt-oss counts its reasoning tokens against the provider's tokens-per-minute limit; the judge needs little of it
    extra = {"reasoning_effort": "low"} if "gpt-oss" in model else {}
    return llm_factory(model, provider="openai", client=client, temperature=0, max_tokens=4096, **extra)


class RagasDense:
    """Our bge-m3 embedder behind ragas' embedding interface (answer_relevancy compares question embeddings)."""

    def __new__(cls, embedder):
        from ragas.embeddings.base import BaseRagasEmbedding

        class _Impl(BaseRagasEmbedding):
            def embed_text(self, text: str, **kwargs) -> list[float]:
                return embedder.embed_query(text)

            async def aembed_text(self, text: str, **kwargs) -> list[float]:
                return embedder.embed_query(text)

        return _Impl()


def build_metrics(judge, embeddings) -> dict:
    from ragas.metrics.collections import AnswerRelevancy, ContextPrecision, ContextRecall, Faithfulness

    return {
        "faithfulness": Faithfulness(llm=judge),
        "answer_relevancy": AnswerRelevancy(llm=judge, embeddings=embeddings),
        "context_precision": ContextPrecision(llm=judge),
        "context_recall": ContextRecall(llm=judge),
    }


async def _score(metrics: dict, row: dict, out: dict) -> dict[str, float]:
    args = {
        "faithfulness": {"user_input": row["question"], "response": out["answer"], "retrieved_contexts": out["contexts"]},
        "answer_relevancy": {"user_input": row["question"], "response": out["answer"]},
        "context_precision": {"user_input": row["question"], "reference": row["reference"], "retrieved_contexts": out["contexts"]},
        "context_recall": {"user_input": row["question"], "retrieved_contexts": out["contexts"], "reference": row["reference"]},
    }
    scores = {}
    for name, metric in metrics.items():
        for attempt in range(1, JUDGE_ATTEMPTS + 1):  # retry each metric on its own, so a 429 does not redo the ones already scored
            try:
                result = await metric.ascore(**args[name])
                break
            except Exception as exc:
                if attempt == JUDGE_ATTEMPTS or not is_retryable(exc):
                    raise
                # tokens-per-day limits name their wait ("try again in 2m0s"); otherwise back off exponentially
                delay = max(min(60.0, 4.0 * 2 ** (attempt - 1)), min(MAX_HINTED_WAIT, (retry_after_seconds(exc) or 0) + 1))
                print(f"  {name}: retry {attempt} in {delay:.0f}s ({str(exc)[:80]})")
                await asyncio.sleep(delay)
        scores[name] = round(float(result.value), 4)
    return scores


_LOOP = asyncio.new_event_loop()  # one loop for the whole run: the judge's AsyncOpenAI client stays bound to it


def score_ragas(metrics: dict, row: dict, out: dict) -> dict[str, float]:
    return _LOOP.run_until_complete(_score(metrics, row, out))


def aggregate(config: str, rows: list[dict], meta: dict) -> dict:
    answerable = [r for r in rows if r["type"] != "unanswerable"]
    unanswerable = [r for r in rows if r["type"] == "unanswerable"]
    latencies = sorted(r["latency_s"] for r in rows)

    def avg(key: str, items: list[dict]) -> float | None:
        vals = [r[key] for r in items if r.get(key) is not None]
        return round(mean(vals), 4) if vals else None

    summary = {
        "config": config,
        "n": len(rows),
        "recall@5": avg("recall@5", answerable),
        "mrr": avg("mrr", answerable),
        **{m: avg(m, answerable) for m in RAGAS_METRICS},
        "refusal_ok": avg("refusal_ok", unanswerable),
        "ragas_n": sum(1 for r in answerable if any(m in r for m in RAGAS_METRICS)),
        "p50_s": round(latencies[len(latencies) // 2], 2) if latencies else None,
        "p95_s": round(latencies[min(len(latencies) - 1, int(0.95 * len(latencies)))], 2) if latencies else None,
    }
    by_type = {t: {"n": len(g), "recall@5": avg("recall@5", g), "faithfulness": avg("faithfulness", g)} for t in sorted({r["type"] for r in answerable}) for g in [[r for r in answerable if r["type"] == t]]}
    return {"meta": meta, "summary": summary, "by_type": by_type, "rows": rows}


def write_summary() -> None:
    order = list(CONFIGS)
    found = {p.stem.removeprefix("ragas_"): p for p in RESULTS.glob("ragas_*.json")}
    import json

    lines = [
        "# RAGAS và retrieval theo cấu hình",
        "",
        "Bộ câu hỏi: `eval/datasets/rag_testset.jsonl` (bản rút gọn). recall@5/MRR tính trên mọi câu trả lời được; chỉ số RAGAS chỉ tính trên",
        "`ragas_n` câu (tập con cố định, do hạn mức token/ngày của giám khảo trên Groq free tier); ô trống = không đo.",
        "refusal_ok là tỉ lệ câu `unanswerable` mà trợ lý nói là chưa có thông tin. p50/p95: thời gian chạy chain (giây).",
        "",
        "| " + " | ".join(SUMMARY_COLUMNS) + " |",
        "|" + "---|" * len(SUMMARY_COLUMNS),
    ]
    metas = []
    for name in order:
        if name in found:
            data = json.loads(found[name].read_text("utf-8"))
            s = data["summary"]
            lines.append("| " + " | ".join("" if s.get(c) is None else str(s[c]) for c in SUMMARY_COLUMNS) + " |")
            metas.append(data["meta"])
    if metas:
        m = metas[-1]
        lines += ["", f"Chain: main `{m['main_model']}`, fast `{m['fast_model']}`; giám khảo RAGAS `{m['judge_model']}`; embedding `{m['embed_model']}`."]
    (RESULTS / "ragas_summary.md").write_text("\n".join(lines) + "\n", "utf-8")
    print("\n".join(lines))


def run(config: str, limit: int | None, judge_model: str, metric_names: list[str] = RAGAS_METRICS, subset: int = 0, no_answer: bool = False) -> None:
    from qdrant_client import QdrantClient

    from app.ingest.embeddings import make_embedder
    from app.llm import build_model, get_chat_model
    from app.rag.chain import build_rag_chain
    from app.rag.reranker import CrossEncoderReranker
    from app.rag.retriever import HybridRetriever

    s = get_settings()
    testset = read_jsonl(TESTSET)[:limit] if limit else read_jsonl(TESTSET)
    embedder = make_embedder(s.embed_model)  # type: ignore[arg-type]
    retriever = HybridRetriever(QdrantClient(url=s.qdrant_url, timeout=60), s.collection, embedder)
    # --no-answer: retrieval metrics only; a canned model stands in for the answer LLM so no tokens are spent
    main_llm = build_model("fake:(retrieval-only run)") if no_answer else get_chat_model("main")
    chain = build_rag_chain(retriever, CrossEncoderReranker(s.rerank_model), get_chat_model("fast"), main_llm, **CONFIGS[config])  # type: ignore[arg-type]
    wanted = [] if no_answer else [m for m in metric_names if m in RAGAS_METRICS]
    metrics = {k: v for k, v in build_metrics(judge_from(judge_model), RagasDense(embedder)).items() if k in wanted} if wanted else {}
    judged = ragas_subset(testset, subset)
    writer = ResultWriter(RESULTS / f"ragas_{config}.jsonl")

    for i, row in enumerate(testset, 1):
        if writer.done(row["id"]):
            continue
        t0 = time.perf_counter()
        out = with_retry(lambda row=row: chain.invoke({"question": row["question"], "history": []}), max_attempts=8)
        latency = time.perf_counter() - t0
        result = {"id": row["id"], "type": row["type"], "question": row["question"], "answer": out["answer"], "retrieved_doc_ids": out["retrieved_doc_ids"], "latency_s": round(latency, 2)}
        if row["type"] == "unanswerable":
            if not no_answer:
                result["refusal_ok"] = 1.0 if is_refusal(out["answer"]) else 0.0
        else:
            ranked = dedupe_docs(out["retrieved_doc_ids"])
            gold = set(row["reference_doc_ids"])
            result["recall@5"] = round(recall_at_k(ranked, gold, 5), 4)
            result["mrr"] = round(mrr(ranked, gold), 4)
            if metrics and row["id"] in judged:
                result.update(score_ragas(metrics, row, out))
        writer.write(result)
        print(f"[{config}] {i}/{len(testset)} {row['id']} " + " ".join(f"{k}={v}" for k, v in result.items() if isinstance(v, float)))

    rows = [r for r in writer.rows() if r["id"] in {t["id"] for t in testset}]
    meta = {
        "config": config,
        "flags": CONFIGS[config],
        "questions": len(testset),
        "main_model": s.main_model,
        "fast_model": s.fast_model,
        "judge_model": judge_model,
        "embed_model": s.embed_model,
        "rerank_model": s.rerank_model,
        "testset": "reduced (user-approved budget, 2026-12-03)",
        "answers": not no_answer,
        "ragas_metrics": sorted(metrics),
        "ragas_questions": sorted(judged) if metrics else [],
    }
    write_json(RESULTS / f"ragas_{config}.json", aggregate(config, rows, meta))
    write_summary()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", choices=sorted(CONFIGS), required=True)
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--judge", default=os.environ.get("EVAL_JUDGE_MODEL", "groq:openai/gpt-oss-120b"))
    ap.add_argument("--metrics", default=",".join(RAGAS_METRICS), help="comma-separated RAGAS metrics to judge")
    ap.add_argument("--ragas-subset", type=int, default=0, help="judge only a fixed sample of N answerable questions (0 = all)")
    ap.add_argument("--no-answer", action="store_true", help="retrieval metrics only: no answer LLM, no judge")
    ap.add_argument("--summary-only", action="store_true")
    args = ap.parse_args()
    if args.summary_only:
        write_summary()
    else:
        run(args.config, args.limit, args.judge, metric_names=args.metrics.split(","), subset=args.ragas_subset, no_answer=args.no_answer)
