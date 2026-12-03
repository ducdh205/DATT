"""LangSmith: check tracing, upload the eval datasets, run prompt-version experiments.

Run from ai-service/ with LANGSMITH_API_KEY in .env:
  uv run --group eval python ../eval/langsmith_sync.py smoke                 # one traced turn; checks metadata, no JWT
  uv run --group eval python ../eval/langsmith_sync.py upload                # datasets homestay-rag, homestay-tools
  uv run --group eval python ../eval/langsmith_sync.py experiment --prompt-version v2 --groups a
The experiment refuses to run unless --prompt-version equals app.prompts.PROMPT_VERSION, so a label always
names the prompts that produced it. Its scores also land in eval/results/prompt_experiments/<version>.json.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import uuid
from collections.abc import Iterable
from datetime import date
from pathlib import Path
from typing import Any

from common import DATASETS, RESULTS, read_jsonl, with_retry, write_json

RAG_DATASET = "homestay-rag"
TOOLS_DATASET = "homestay-tools"
PROJECT = "homestay-ai"
SMOKE_MESSAGE = "Cho tôi xem các booking của tôi"
SMOKE_USER = "guest1@homestay.local"


# ---------- pure helpers (unit tested) ----------


def rag_examples(rows: Iterable[dict]) -> list[dict]:
    return [
        {"inputs": {"question": r["question"]}, "outputs": {"reference": r["reference"], "reference_doc_ids": r["reference_doc_ids"]}, "metadata": {"id": r["id"], "type": r["type"]}}
        for r in rows
    ]


def tool_examples(cases: Iterable[dict]) -> list[dict]:
    """Dates stay as {today+N} templates: they are rendered when an experiment runs, like run_tool_eval does."""
    return [
        {
            "inputs": {"id": c["id"], "role": c["role"], "user": c.get("user"), "message": c["message"]},
            "outputs": {"expect": c["expect"]},
            "metadata": {"id": c["id"], "group": c["id"].split("-")[0], "role": c["role"]},
        }
        for c in cases
    ]


def tool_scores(outputs: dict, reference_outputs: dict, today: date | None = None) -> dict[str, int]:
    """score_outcome against the reference with its {today+N} dates rendered for the day the case ran."""
    from run_tool_eval import render_case, score_outcome

    score = score_outcome(render_case(reference_outputs["expect"], today or date.today()), outputs)
    return {"tool_ok": int(score["tool_ok"]), "args_ok": int(score["args_ok"])}


def contains_secret(payload: Any) -> bool:
    """True if a JWT (base64 of '{"', i.e. 'eyJ') appears anywhere in the payload."""
    return "eyJ" in json.dumps(payload, ensure_ascii=False, default=str)


# ---------- LangSmith side ----------


def _client():
    from langsmith import Client

    from app.config import get_settings

    get_settings()  # exports LANGSMITH_* from .env into os.environ
    if not os.environ.get("LANGSMITH_API_KEY"):
        raise SystemExit("LANGSMITH_API_KEY is not set in .env")
    return Client()


def upload(replace: bool) -> None:
    import yaml
    from run_tool_eval import CASES

    client = _client()
    sets = {
        RAG_DATASET: ("RAG test set (eval/datasets/rag_testset.jsonl)", rag_examples(read_jsonl(DATASETS / "rag_testset.jsonl"))),
        TOOLS_DATASET: ("Tool-calling cases (eval/datasets/tool_cases.yaml)", tool_examples(yaml.safe_load(CASES.read_text("utf-8")))),
    }
    for name, (description, examples) in sets.items():
        if client.has_dataset(dataset_name=name):
            if not replace:
                print(f"{name}: exists, kept ({client.read_dataset(dataset_name=name).example_count} examples); --replace to re-upload")
                continue
            client.delete_dataset(dataset_name=name)
        ds = client.create_dataset(name, description=description)
        client.create_examples(dataset_id=ds.id, examples=examples)
        print(f"{name}: uploaded {len(examples)} examples")


def _identity_cache():
    from run_tool_eval import DEMO_PASSWORD, _dotenv, login

    from app.config import get_settings

    url, password, cache = get_settings().backend_url, _dotenv().get("EVAL_DEMO_PASSWORD", DEMO_PASSWORD), {}

    def identity(user: str | None) -> dict | None:
        if user and user not in cache:
            cache[user] = login(url, user, password)
        return cache.get(user) if user else None

    return identity


def smoke() -> None:
    from langchain_core.tracers.langchain import wait_for_all_tracers
    from run_tool_eval import build_eval_graph, run_case

    from app.prompts import PROMPT_VERSION

    client = _client()
    os.environ["LANGSMITH_TRACING"] = "true"
    os.environ.setdefault("LANGSMITH_PROJECT", PROJECT)
    graph, _ = build_eval_graph()
    ident = _identity_cache()(SMOKE_USER)
    run_id = uuid.uuid4()

    out = asyncio.new_event_loop().run_until_complete(run_case(graph, {"id": "smoke", "message": SMOKE_MESSAGE}, ident, run_id=run_id))
    wait_for_all_tracers()
    print("turn:", {k: out[k] for k in ("intent", "calls", "interrupted")})

    runs = with_retry(lambda: _trace_runs(client, run_id), max_attempts=6)
    root = next(r for r in runs if r.id == run_id)
    meta = root.extra.get("metadata", {}) if root.extra else {}
    intents = {(r.extra or {}).get("metadata", {}).get("intent") for r in runs} - {None}
    dump = [{"inputs": r.inputs, "outputs": r.outputs, "extra": r.extra, "error": r.error} for r in runs]
    checks = {
        "runs": len(runs),
        "prompt_version": meta.get("prompt_version"),
        "user_role": meta.get("user_role"),
        "intent (router run)": sorted(intents),
        "jwt_in_trace": contains_secret(dump),
        "email_in_trace": SMOKE_USER in json.dumps(dump, ensure_ascii=False, default=str),
    }
    print(json.dumps(checks, ensure_ascii=False, indent=1))
    ok = checks["prompt_version"] == PROMPT_VERSION and intents and not checks["jwt_in_trace"] and not checks["email_in_trace"]
    print("SMOKE OK" if ok else "SMOKE FAILED")
    if not ok:
        raise SystemExit(1)


def _trace_runs(client, run_id) -> list:
    runs = list(client.list_runs(trace_id=run_id))
    if not runs or not any(r.id == run_id and r.end_time for r in runs):
        raise ConnectionError("connection error: trace not ingested yet")  # retryable: LangSmith ingests asynchronously
    return runs


def experiment(version: str, groups: list[str], limit: int | None, ids: list[str], replay: Path | None) -> None:
    """Run the tool cases through the graph (or, with --replay, re-score rows a full run_tool_eval already produced
    under this same prompt version, spending no tokens) and record a LangSmith experiment."""
    from langsmith import evaluate
    from run_tool_eval import ProviderUnavailable, build_eval_graph, failed_case, render_case, run_case

    from app.config import get_settings
    from app.prompts import PROMPT_VERSION

    if version != PROMPT_VERSION:
        raise SystemExit(f"--prompt-version {version} but app.prompts.PROMPT_VERSION is {PROMPT_VERSION}: bump it with the prompt change first")
    client = _client()
    s = get_settings()
    today = date.today()
    stopped: list[str] = []

    if replay is not None:
        recorded = {r["id"]: r for r in read_jsonl(replay)}
        meta = json.loads((replay.with_suffix(".json")).read_text("utf-8")).get("meta", {})
        today = date.fromisoformat(meta["run_date"])  # the recorded calls carry that day's dates

        def target(inputs: dict) -> dict:
            return {k: recorded[inputs["id"]].get(k) for k in ("calls", "intent", "interrupted", "write_called", "first_token_ms", "total_ms", "error")}

    else:
        os.environ["LANGSMITH_TRACING"] = "true"
        graph, _ = build_eval_graph()
        identity = _identity_cache()
        loop = asyncio.new_event_loop()

        def target(inputs: dict) -> dict:
            if stopped:
                raise ProviderUnavailable("skipped: an earlier case hit a provider limit")
            case = render_case(inputs, today)
            try:
                return with_retry(lambda: loop.run_until_complete(run_case(graph, case, identity(case.get("user")))), max_attempts=8)
            except Exception as exc:  # malformed tool call → scored as a failure; a quota error stops the experiment
                try:
                    return failed_case(exc)
                except ProviderUnavailable:
                    stopped.append(inputs["id"])
                    raise

    def tool_ok(outputs: dict, reference_outputs: dict) -> dict:
        return {"key": "tool_ok", "score": tool_scores(outputs, reference_outputs, today)["tool_ok"]}

    def args_ok(outputs: dict, reference_outputs: dict) -> dict:
        return {"key": "args_ok", "score": tool_scores(outputs, reference_outputs, today)["args_ok"]}

    examples = [e for e in client.list_examples(dataset_name=TOOLS_DATASET) if (not groups or e.metadata.get("group") in groups) and (not ids or e.metadata["id"] in ids)]
    examples.sort(key=lambda e: e.metadata["id"])
    examples = examples[:limit] if limit else examples
    if replay is not None and (missing := [e.metadata["id"] for e in examples if e.metadata["id"] not in recorded]):
        raise SystemExit(f"--replay has no row for {missing}")
    subset = ",".join(ids) if ids else (",".join(groups) or "all")
    results = evaluate(
        target,
        data=examples,
        evaluators=[tool_ok, args_ok],
        experiment_prefix=f"tools-{version}",
        description=f"prompt {version} on tool cases [{subset}]" + (f"; replayed from {replay.name}" if replay else ""),
        metadata={"prompt_version": version, "main_model": s.main_model, "fast_model": s.fast_model, "cases": subset, "replayed": bool(replay)},
        max_concurrency=0,
        client=client,
    )
    rows = []
    for r in results:
        scores = {e.key: e.score for e in r["evaluation_results"]["results"]}
        out = r["run"].outputs or {}
        rows.append({"id": r["example"].metadata["id"], **scores, "called": [c["name"] for c in out.get("calls") or []], "intent": out.get("intent"), "error": out.get("error")})
    if stopped:
        raise SystemExit(f"stopped at {stopped[0]} on a provider limit: experiment {results.experiment_name} is partial, summary not written")
    n = len(rows)
    summary = {
        "prompt_version": version,
        "experiment": results.experiment_name,
        "run_date": today.isoformat(),
        "main_model": s.main_model,
        "fast_model": s.fast_model,
        "cases": subset,
        "replayed_from": replay.name if replay else None,
        "n": n,
        "tool_acc": round(sum(r.get("tool_ok") or 0 for r in rows) / n, 4) if n else None,
        "args_acc": round(sum(r.get("args_ok") or 0 for r in rows) / n, 4) if n else None,
        "provider_rejected": sum(1 for r in rows if r["error"]),
        "rows": sorted(rows, key=lambda r: r["id"]),
    }
    write_json(RESULTS / "prompt_experiments" / f"{version}.json", summary)
    print(json.dumps({k: v for k, v in summary.items() if k != "rows"}, ensure_ascii=False, indent=1))
    for r in summary["rows"]:
        print(f"  {r['id']} tool={r.get('tool_ok')} args={r.get('args_ok')} intent={r['intent']} called={r['called']} {(r['error'] or '')[:80]}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("smoke")
    up = sub.add_parser("upload")
    up.add_argument("--replace", action="store_true")
    ex = sub.add_parser("experiment")
    ex.add_argument("--prompt-version", required=True)
    ex.add_argument("--groups", default="", help="comma-separated id prefixes: a,g,h,n (default all)")
    ex.add_argument("--limit", type=int, default=None)
    ex.add_argument("--ids", default="", help="comma-separated case ids, or @file with one id per line")
    ex.add_argument("--replay", type=Path, default=None, help="score rows from a run_tool_eval jsonl instead of calling the model")
    args = ap.parse_args()
    if args.cmd == "smoke":
        smoke()
    elif args.cmd == "upload":
        upload(args.replace)
    else:
        raw_ids = Path(args.ids[1:]).read_text("utf-8").split() if args.ids.startswith("@") else args.ids.split(",")
        experiment(args.prompt_version, [g for g in args.groups.split(",") if g], args.limit, [i for i in raw_ids if i], args.replay)
