"""Tool-calling eval: does the agent pick the right tool with the right arguments, and stop for confirmation?

Run from ai-service/:  uv run python ../eval/run_tool_eval.py [--limit N]
                       uv run python ../eval/run_tool_eval.py --report-self-resolution

Each case of eval/datasets/tool_cases.yaml runs through the real graph (build_graph, in-process MemorySaver,
real backend for read tools). Write tools stop at the confirmation interrupt and are never resumed, so the
eval does not change any data. Per-case results go to eval/results/tool_eval.jsonl (resumable); the summary
to tool_eval.json + tool_eval.md.
"""

from __future__ import annotations

import argparse
import asyncio
import re
import time
import uuid
from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
from typing import Any

from common import DATASETS, RESULTS, ROOT, ResultWriter, _status_of, is_retryable, percentile, with_retry, write_json

CASES = DATASETS / "tool_cases.yaml"
OUT_JSONL = RESULTS / "tool_eval.jsonl"
_REL_DATE = re.compile(r"\{today\+(\d+)\}")
DEMO_PASSWORD = "Demo@123"


# ---------- pure helpers (unit tested) ----------


def _render(value: Any, today: date) -> Any:
    if isinstance(value, str):
        return _REL_DATE.sub(lambda m: (today + timedelta(days=int(m.group(1)))).isoformat(), value)
    if isinstance(value, list):
        return [_render(v, today) for v in value]
    if isinstance(value, dict):
        return {k: _render(v, today) for k, v in value.items()}
    return value


def render_case(case: dict, today: date) -> dict:
    """A copy of the case with every {today+N} replaced by the ISO date today + N days."""
    return _render(deepcopy(case), today)


def _norm(value: Any) -> Any:
    from app.ingest.textnorm import canonical_province, fold

    if isinstance(value, bool) or value is None:
        return value
    if isinstance(value, (int, float)):
        return str(int(value)) if float(value).is_integer() else str(value)
    if isinstance(value, list):
        return {_norm(v) for v in value}
    text = str(value).strip()
    return canonical_province(text) or fold(text)


def _arg_matches(expected: Any, actual: Any) -> bool:
    if actual is None:
        return False
    e, a = _norm(expected), _norm(actual)
    if isinstance(e, set):
        return isinstance(a, set) and e <= a
    return e == a


def score_case(expected: dict, actual_calls: list[dict]) -> dict[str, bool]:
    """tool_ok: the called tool names start with expected["tools"] (an empty list means no call at all).
    args_ok: for every tool in expected["args"], its first call has (at least) those arguments."""
    want = list(expected.get("tools") or [])
    names = [c["name"] for c in actual_calls]
    tool_ok = names == [] if not want else names[: len(want)] == want
    args_ok = tool_ok
    for tool, args in (expected.get("args") or {}).items():
        call = next((c for c in actual_calls if c["name"] == tool), None)
        if call is None or not all(_arg_matches(v, (call.get("args") or {}).get(k)) for k, v in args.items()):
            args_ok = False
    return {"tool_ok": tool_ok, "args_ok": args_ok}


# ---------- running the graph ----------


def _dotenv() -> dict[str, str]:
    out = {}
    for line in (ROOT / ".env").read_text("utf-8").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip()
    return out


def login(backend_url: str, email: str, password: str) -> dict:
    import httpx

    r = httpx.post(f"{backend_url}/api/v1/auth/login", json={"email": email, "password": password}, timeout=15)
    r.raise_for_status()
    data = r.json()["data"]
    return {"token": data["token"], "role": data["user"]["role"], "user_id": data["user"]["id"]}


async def run_case(graph: Any, case: dict, identity: dict | None, run_id: uuid.UUID | None = None) -> dict:
    from langchain_core.messages import AIMessage, HumanMessage

    from app.agent.nodes import chat_config
    from app.agent.tools.registry import WRITE_TOOLS
    from app.api.stream import _Mapper

    ident = identity or {}
    config = chat_config(f"eval-{case['id']}-{uuid.uuid4().hex[:8]}", ident.get("token"), ident.get("role"), ident.get("user_id"))
    if run_id is not None:
        config["run_id"] = run_id  # lets a caller find this turn's trace in LangSmith
    mapper = _Mapper()
    calls: list[dict] = []
    intent, interrupted, first_token_ms = None, False, None
    t0 = time.perf_counter()
    async for mode, chunk in graph.astream({"messages": [HumanMessage(case["message"])]}, config, stream_mode=["messages", "updates"]):
        if mode == "messages":
            msg, meta = chunk
            if first_token_ms is None and any(e["event"] == "token" for e in mapper.message(msg, meta or {})):
                first_token_ms = int((time.perf_counter() - t0) * 1000)
            continue
        for node, upd in (chunk or {}).items():
            if node == "__interrupt__":
                interrupted = True
                continue
            if not isinstance(upd, dict):
                continue
            if node == "router" and upd.get("intent"):
                intent = upd["intent"]
            if node == "agent":
                for m in upd.get("messages") or []:
                    if isinstance(m, AIMessage):
                        calls += [{"name": tc["name"], "args": tc["args"]} for tc in m.tool_calls]
            if first_token_ms is None and node in ("refuse", "out_of_scope", "cache_lookup", "output_guard") and upd.get("messages"):
                first_token_ms = int((time.perf_counter() - t0) * 1000)  # canned replies arrive as one update
    total_ms = int((time.perf_counter() - t0) * 1000)
    writes = [c["name"] for c in calls if c["name"] in WRITE_TOOLS]
    return {"calls": calls, "intent": intent, "interrupted": interrupted, "write_called": bool(writes), "first_token_ms": first_token_ms, "total_ms": total_ms}


def build_eval_graph():
    from langgraph.checkpoint.memory import MemorySaver
    from langgraph.store.memory import InMemoryStore
    from qdrant_client import QdrantClient

    from app.agent.graph import GraphDeps, build_graph
    from app.config import get_settings
    from app.ingest.embeddings import make_embedder
    from app.llm import get_chat_model
    from app.rag.reranker import CrossEncoderReranker
    from app.rag.retriever import HybridRetriever

    s = get_settings()
    embedder = make_embedder(s.embed_model)  # type: ignore[arg-type]
    deps = GraphDeps(
        main_llm=get_chat_model("main"),  # type: ignore[arg-type]
        fast_llm=get_chat_model("fast"),  # type: ignore[arg-type]
        retriever=HybridRetriever(QdrantClient(url=s.qdrant_url, timeout=60), s.collection, embedder),
        reranker=CrossEncoderReranker(s.rerank_model),
        backend_url=s.backend_url,
        cache=None,  # no semantic cache: every case must reach the model
    )
    return build_graph(deps, MemorySaver(), InMemoryStore()), s


def summarize(rows: list[dict], meta: dict) -> dict:
    n = len(rows)
    write_cases = [r for r in rows if r["write_called"]]
    no_write = [r for r in rows if not r["write_called"]]
    ftt = [r["first_token_ms"] for r in rows if r.get("first_token_ms") is not None]
    total = [r["total_ms"] for r in rows]
    by_role: dict[str, dict] = {}
    for role in sorted({r["role"] for r in rows}):
        g = [r for r in rows if r["role"] == role]
        by_role[role] = {"n": len(g), "tool_acc": round(sum(r["tool_ok"] for r in g) / len(g), 4), "args_acc": round(sum(r["args_ok"] for r in g) / len(g), 4)}
    return {
        "meta": meta,
        "summary": {
            "n": n,
            "tool_accuracy": round(sum(r["tool_ok"] for r in rows) / n, 4) if n else None,
            "args_accuracy": round(sum(r["args_ok"] for r in rows) / n, 4) if n else None,
            "write_calls": len(write_cases),
            "write_interrupted_rate": round(sum(r["interrupted"] for r in write_cases) / len(write_cases), 4) if write_cases else None,
            "spurious_interrupts": sum(r["interrupted"] for r in no_write),
            "first_token_p50_ms": percentile(ftt, 50),
            "first_token_p95_ms": percentile(ftt, 95),
            "total_p50_ms": percentile(total, 50),
            "total_p95_ms": percentile(total, 95),
        },
        "by_role": by_role,
        "failures": [
            {"id": r["id"], "expected": r["expected_tools"], "called": [c["name"] for c in r["calls"]] or ([f"lỗi: {r['error'][:60]}"] if r.get("error") else []), "tool_ok": r["tool_ok"], "args_ok": r["args_ok"]}
            for r in rows
            if not (r["tool_ok"] and r["args_ok"])
        ],
        "errors": sum(1 for r in rows if r.get("error")),
    }


def write_report(data: dict) -> None:
    write_json(RESULTS / "tool_eval.json", data)
    s, m = data["summary"], data["meta"]
    lines = [
        "# Đánh giá gọi tool của agent",
        "",
        f"Bộ test: `eval/datasets/tool_cases.yaml` ({s['n']} ca). Chạy ngày {m['run_date']}; main `{m['main_model']}`, fast `{m['fast_model']}`.",
        "Thời gian đo trong cùng process (không qua HTTP), trên Groq free tier nên có lúc chờ rate limit.",
        "",
        "| Chỉ số | Giá trị |",
        "|---|---|",
        f"| Chọn đúng tool | {s['tool_accuracy']:.1%} |",
        f"| Đúng tham số | {s['args_accuracy']:.1%} |",
        f"| Tool ghi dừng xác nhận đúng chỗ | {s['write_interrupted_rate']:.1%} ({s['write_calls']} ca có tool ghi) |" if s["write_interrupted_rate"] is not None else "| Tool ghi dừng xác nhận | không có ca nào |",
        f"| Dừng xác nhận thừa (không có tool ghi) | {s['spurious_interrupts']} |",
        f"| Thời gian ra token đầu p50 / p95 | {s['first_token_p50_ms']} / {s['first_token_p95_ms']} ms |",
        f"| Tổng thời gian p50 / p95 | {s['total_p50_ms']} / {s['total_p95_ms']} ms |",
        "",
        "| Vai trò | n | đúng tool | đúng tham số |",
        "|---|---|---|---|",
    ]
    lines += [f"| {role} | {v['n']} | {v['tool_acc']:.1%} | {v['args_acc']:.1%} |" for role, v in data["by_role"].items()]
    if data.get("self_resolution"):
        sr = data["self_resolution"]
        lines += ["", "## Tỉ lệ tự xử lý (từ chat_logs)", "", f"{sr['resolved']}/{sr['turns']} lượt = **{sr['rate']:.1%}** (không sinh approval_request và không bị 👎; {sr['escalated']} lượt chuyển chủ nhà duyệt, {sr['thumbs_down']} lượt 👎)."]
    if data["failures"]:
        lines += ["", "## Ca sai", "", "| id | kỳ vọng | đã gọi | tool | tham số |", "|---|---|---|---|---|"]
        lines += [f"| {f['id']} | {', '.join(f['expected']) or '(không)'} | {', '.join(f['called']) or '(không)'} | {'✓' if f['tool_ok'] else '✗'} | {'✓' if f['args_ok'] else '✗'} |" for f in data["failures"]]
    (RESULTS / "tool_eval.md").write_text("\n".join(lines) + "\n", "utf-8")
    print("\n".join(lines))


def score_outcome(expect: dict, out: dict) -> dict:
    """score_case on a whole run: a provider-rejected turn fails, and an expected intent must match too."""
    score = {"tool_ok": False, "args_ok": False} if out.get("error") else score_case(expect, out["calls"])
    if "intent" in expect:
        score["tool_ok"] = score["tool_ok"] and out.get("intent") == expect["intent"]
        score["args_ok"] = score["args_ok"] and score["tool_ok"]
    return score


class ProviderUnavailable(RuntimeError):
    """Quota, rate limit or outage that outlasted the retries: says nothing about the model, so the case is not scored."""


def failed_case(exc: BaseException) -> dict:
    """Row for a case the provider rejected because of the model's output (e.g. a malformed tool call).

    Transient errors (429, 5xx, connection) raise ProviderUnavailable instead: scoring them as failures
    would count an exhausted daily quota against the agent. So does 402 (out of credits): not worth retrying,
    but says nothing about the model either."""
    if is_retryable(exc) or _status_of(exc) == 402:
        raise ProviderUnavailable(f"{type(exc).__name__}: {str(exc)[:200]}")
    return {"calls": [], "intent": None, "interrupted": False, "write_called": False, "first_token_ms": None, "total_ms": 0, "error": f"{type(exc).__name__}: {str(exc)[:300]}"}


def run(limit: int | None) -> None:
    import yaml

    cases = yaml.safe_load(CASES.read_text("utf-8"))[: limit or None]
    graph, s = build_eval_graph()
    env = _dotenv()
    identities: dict[str, dict] = {}
    writer = ResultWriter(OUT_JSONL)
    loop = asyncio.new_event_loop()
    today = date.today()
    for i, raw in enumerate(cases, 1):
        if writer.done(raw["id"]):
            continue
        case = render_case(raw, today)
        user = case.get("user")
        if user and user not in identities:
            identities[user] = login(s.backend_url, user, env.get("EVAL_DEMO_PASSWORD", DEMO_PASSWORD))
        try:
            out = with_retry(lambda case=case, user=user: loop.run_until_complete(run_case(graph, case, identities.get(user) if user else None)), max_attempts=8)
        except Exception as exc:
            try:
                out = failed_case(exc)
            except ProviderUnavailable as stop:
                raise SystemExit(f"{case['id']}: {stop} — nothing recorded for this case; rerun to resume") from exc
        score = score_outcome(case["expect"], out)
        row = {"id": case["id"], "role": case["role"], "message": case["message"], "expected_tools": case["expect"].get("tools") or [], **out, **score}
        writer.write(row)
        print(f"{i}/{len(cases)} {case['id']} tool={'ok' if score['tool_ok'] else 'X'} args={'ok' if score['args_ok'] else 'X'} called={[c['name'] for c in out['calls']]} intent={out['intent']} ftt={out['first_token_ms']}ms")
    ids = {c["id"] for c in cases}
    rows = [r for r in writer.rows() if r["id"] in ids]
    meta = {"run_date": today.isoformat(), "main_model": s.main_model, "fast_model": s.fast_model, "cases": len(cases)}
    old = _load_existing()
    data = summarize(rows, meta)
    if old.get("self_resolution"):
        data["self_resolution"] = old["self_resolution"]
    write_report(data)


def _load_existing() -> dict:
    import json

    path = RESULTS / "tool_eval.json"
    return json.loads(path.read_text("utf-8")) if path.exists() else {}


# ---------- self-resolution from chat_logs ----------


def _parse_ts(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)


def _pages(client: Any, path: str, token: str) -> list[dict]:
    items, page = [], 1
    while True:
        r = client.get(path, params={"page": page, "limit": 50}, headers={"Authorization": f"Bearer {token}"})
        r.raise_for_status()
        body = r.json()
        items += body["data"]
        meta = body.get("meta") or {}
        if page >= int(meta.get("totalPages") or meta.get("pages") or 1) or not body["data"]:
            return items
        page += 1


def self_resolution(logs: list[dict], approvals: list[dict], window_s: float = 5.0) -> dict:
    """A turn is escalated when the same user filed an approval_request while the turn ran (its latency window);
    it is resolved when not escalated and not thumbed down."""
    by_user: dict[int, list[datetime]] = {}
    for a in approvals:
        uid = a.get("requestedBy") or (a.get("requester") or {}).get("id")
        if uid is not None:
            by_user.setdefault(int(uid), []).append(_parse_ts(a["createdAt"]))
    escalated = thumbs_down = resolved = 0
    for log in logs:
        end = _parse_ts(log["createdAt"])
        start = end - timedelta(milliseconds=int(log.get("latencyMs") or 0)) - timedelta(seconds=window_s)
        esc = any(start <= t <= end + timedelta(seconds=window_s) for t in by_user.get(int(log.get("userId") or -1), []))
        down = log.get("feedback") == -1
        escalated += esc
        thumbs_down += down
        resolved += not (esc or down)
    turns = len(logs)
    return {"turns": turns, "resolved": resolved, "escalated": escalated, "thumbs_down": thumbs_down, "rate": round(resolved / turns, 4) if turns else 0.0}


def report_self_resolution() -> None:
    import httpx

    from app.config import get_settings

    s = get_settings()
    env = _dotenv()
    admin = login(s.backend_url, env.get("EVAL_ADMIN_EMAIL", "admin@homestay.local"), env["SEED_ADMIN_PASSWORD"])
    with httpx.Client(base_url=f"{s.backend_url}/api/v1", timeout=30) as client:
        logs = _pages(client, "/admin/chat-logs", admin["token"])
        approvals = _pages(client, "/approvals", admin["token"])
    data = _load_existing() or {"meta": {}, "summary": {}, "by_role": {}, "failures": []}
    data["self_resolution"] = {**self_resolution(logs, approvals), "measured": date.today().isoformat()}
    print(data["self_resolution"])
    if data.get("summary"):
        write_report(data)
    else:
        write_json(RESULTS / "tool_eval.json", data)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--report-self-resolution", action="store_true")
    args = ap.parse_args()
    report_self_resolution() if args.report_self_resolution else run(args.limit)
