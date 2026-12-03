"""Shared helpers for the evaluation scripts (run from ai-service/ with `uv run python ../eval/<script>.py`).

Runs are resumable: every scored item is appended to a JSONL file as soon as it is done, and a re-run
skips the ids already there. Provider hiccups (429 / 5xx) are retried with exponential backoff.
"""

from __future__ import annotations

import json
import random
import re
import sys
from collections.abc import Callable
from pathlib import Path
from time import sleep
from typing import Any, TypeVar

ROOT = Path(__file__).resolve().parents[1]
EVAL = ROOT / "eval"
DATASETS = EVAL / "datasets"
RESULTS = EVAL / "results"
if str(ROOT / "ai-service") not in sys.path:
    sys.path.insert(0, str(ROOT / "ai-service"))

T = TypeVar("T")
RETRYABLE_MARKERS = ("429", "rate limit", "too many requests", "timed out", "timeout", "temporarily", "connection error")


def _status_of(exc: BaseException) -> int | None:
    for obj in (exc, getattr(exc, "response", None)):
        code = getattr(obj, "status_code", None) if obj is not None else None
        if isinstance(code, int):
            return code
    return None


def is_retryable(exc: BaseException) -> bool:
    code = _status_of(exc)
    if code is not None:
        return code == 429 or code >= 500
    text = str(exc).lower()
    return any(m in text for m in RETRYABLE_MARKERS)


_TRY_AGAIN = re.compile(r"try again in ((?:\d+(?:\.\d+)?(?:ms|h|m|s))+)", re.IGNORECASE)
_DURATION_PART = re.compile(r"(\d+(?:\.\d+)?)(ms|h|m|s)")
_UNIT_SECONDS = {"ms": 0.001, "s": 1.0, "m": 60.0, "h": 3600.0}
MAX_HINTED_WAIT = 900.0  # a tokens-per-day limit can ask for long waits; never sleep more than 15 min at once


def retry_after_seconds(exc: BaseException) -> float | None:
    """The wait a provider asks for in its error text ("Please try again in 2m0.09s"), in seconds."""
    match = _TRY_AGAIN.search(str(exc))
    if not match:
        return None
    return sum(float(n) * _UNIT_SECONDS[u] for n, u in _DURATION_PART.findall(match.group(1)))


def retry_delay(exc: BaseException, attempt: int, base: float, cap: float, jitter: float = 0.0) -> float:
    """Seconds to wait before retry number `attempt`: exponential backoff (base*2^(attempt-1), capped, plus jitter),
    or longer if the provider's error text names a wait ("try again in 2m0s")."""
    backoff = min(cap, base * 2 ** (attempt - 1)) + jitter
    hinted = min(MAX_HINTED_WAIT, (retry_after_seconds(exc) or 0) + 1)
    return max(backoff, hinted)


def with_retry(fn: Callable[[], T], max_attempts: int = 6, base: float = 2.0, cap: float = 60.0) -> T:
    """Call fn; on 429/5xx wait base*2^n (+jitter, capped) and try again, up to max_attempts calls."""
    for attempt in range(1, max_attempts + 1):
        try:
            return fn()
        except Exception as exc:
            if attempt == max_attempts or not is_retryable(exc):
                raise
            delay = retry_delay(exc, attempt, base, cap, jitter=random.uniform(0, 0.5))
            print(f"  retry {attempt}/{max_attempts - 1} in {delay:.1f}s: {type(exc).__name__}: {str(exc)[:120]}", file=sys.stderr)
            sleep(delay)
    raise AssertionError("unreachable")


class ResultWriter:
    """Append-only JSONL of per-item results keyed by "id"; reopening it resumes where the last run stopped."""

    def __init__(self, path: Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._rows: list[dict[str, Any]] = []
        if self.path.exists():
            for line in self.path.read_text("utf-8").splitlines():
                if line.strip():
                    self._rows.append(json.loads(line))
        self._ids = {str(r["id"]) for r in self._rows}

    def done(self, item_id: str) -> bool:
        return str(item_id) in self._ids

    def write(self, row: dict[str, Any]) -> None:
        if self.done(row["id"]):
            return
        with self.path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
        self._rows.append(row)
        self._ids.add(str(row["id"]))

    def rows(self) -> list[dict[str, Any]]:
        return list(self._rows)


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    return [json.loads(line) for line in Path(path).read_text("utf-8").splitlines() if line.strip()]


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", "utf-8")


def rate(rows: list[dict[str, Any]], key: str) -> float | None:
    """Share of rows whose `key` is truthy (True / 1), rounded to 4 places; None for no rows."""
    if not rows:
        return None
    return round(sum(1 for r in rows if r.get(key)) / len(rows), 4)


def percentile(values: list[float], p: float) -> float:
    """Nearest-rank percentile (p in 0..100); 0.0 for an empty list."""
    if not values:
        return 0.0
    ordered = sorted(values)
    rank = max(1, min(len(ordered), round(p / 100 * len(ordered) + 0.5)))
    return ordered[rank - 1]
