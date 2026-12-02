"""Fill the datagen LLM cache by hand (e.g. by a coding agent) instead of calling Groq.

    uv run python -m scripts.datagen.agent_fill dump    # write every missing LLM call to ../data/raw/pending/<key>.json
    uv run python -m scripts.datagen.agent_fill ingest  # validate ../data/raw/answers/<key>.json and move them into the cache

`dump` runs the real generator with a stub LLM: cached calls are answered from the cache, missing ones are
recorded and answered with unique placeholders so the run can continue. Calls whose prompt depends on earlier
LLM output (room/review prompts need the homestay names) appear only after those earlier answers are ingested,
so repeat dump → answer → ingest until dump reports 0 pending. Then run `generate` normally: it is all cache hits.
"""

from __future__ import annotations

import argparse
import itertools
import json
import re
import shutil
import sys
import typing
from pathlib import Path

from pydantic import BaseModel, ValidationError

from scripts.datagen import prompts as P
from scripts.datagen.generate import GenConfig, generate_all
from scripts.datagen.llm_cache import CachedLLM, atomic_write_text

SCHEMAS: dict[str, type[BaseModel]] = {
    s.__name__: s for s in (P.HomestayText, P.RoomTexts, P.ReviewTexts, P.FaqBatch, P.ArticleBatch)
}
_counter = itertools.count()


def _stub(tp: typing.Any, n_items: int) -> typing.Any:
    if isinstance(tp, type) and issubclass(tp, BaseModel):
        return tp.model_validate({n: _stub(f.annotation, n_items) for n, f in tp.model_fields.items()})
    if typing.get_origin(tp) is list:
        (inner,) = typing.get_args(tp)
        # exactly as many items as the prompt asks for, so sequential collectors request the same follow-up
        # batches they will request with real answers — all of them get dumped in one round
        return [_stub(inner, n_items) for _ in range(n_items)]
    return f"__pending_{next(_counter)}__"  # unique, so dedup in _collect never asks for extra batches


def _requested_items(prompt: str) -> int:
    m = re.search(r"Viết (\d+) ", prompt) or re.search(r"có (\d+) phòng", prompt)
    return int(m.group(1)) if m else 12


class _Stub:
    """Stand-in for a chat model: `with_structured_output(schema).invoke(prompt)` records the call."""

    def __init__(self, pending_dir: Path):
        self.pending_dir = pending_dir
        self.recorded = 0

    def with_structured_output(self, schema: type[BaseModel]):
        stub = self

        class _Runner:
            def invoke(self, prompt: str):
                key = CachedLLM.key(prompt, schema)
                placeholder = _stub(schema, _requested_items(prompt))
                if "__pending_" in prompt:  # depends on an unanswered call; it will be dumped in a later round
                    raise _Recorded(placeholder)
                atomic_write_text(
                    stub.pending_dir / f"{key}.json",
                    json.dumps({"key": key, "schema": schema.__name__, "json_schema": schema.model_json_schema(), "prompt": prompt}, ensure_ascii=False, indent=1),
                )
                stub.recorded += 1
                raise _Recorded(placeholder)

        return _Runner()


class _Recorded(Exception):
    def __init__(self, value: BaseModel):
        self.value = value


class _DumpCache(CachedLLM):
    """CachedLLM that returns placeholders for misses without writing them to the cache."""

    def generate(self, prompt, schema):
        try:
            return super().generate(prompt, schema)
        except _Recorded as r:
            return r.value


def dump(args) -> int:
    pending = args.raw / "pending"
    if pending.exists():
        shutil.rmtree(pending)
    pending.mkdir(parents=True)
    stub = _Stub(pending)
    llm = _DumpCache(stub, cache_dir=args.raw / "cache")
    cfg = GenConfig.from_yaml(args.config).model_copy(update={"workers": 1})
    generate_all(cfg, llm, args.raw / "_dump_out", seed=args.seed)
    shutil.rmtree(args.raw / "_dump_out", ignore_errors=True)
    n = len(list(pending.glob("*.json")))
    print(f"cache hits: {llm.hits}, pending calls written to {pending}: {n}")
    return 0


def ingest(args) -> int:
    answers, pending, cache = args.raw / "answers", args.raw / "pending", args.raw / "cache"
    answers.mkdir(parents=True, exist_ok=True)
    ok = bad = 0
    for path in sorted(answers.glob("*.json")):
        key = path.stem
        job_path = pending / f"{key}.json"
        if not job_path.exists():
            print(f"SKIP {path.name}: no matching pending job")
            bad += 1
            continue
        job = json.loads(job_path.read_text("utf-8"))
        try:
            value = SCHEMAS[job["schema"]].model_validate_json(path.read_text("utf-8"))
        except ValidationError as e:
            print(f"INVALID {path.name}: {e.errors()[:2]}")
            bad += 1
            continue
        atomic_write_text(cache / f"{key}.json", value.model_dump_json())  # cache first: a crash after it only re-ingests
        path.unlink()
        job_path.unlink()
        ok += 1
    print(f"ingested {ok}, rejected {bad}, still pending {len(list(pending.glob('*.json')))}")
    return 1 if bad else 0


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["dump", "ingest"])
    ap.add_argument("--config", type=Path, default=Path("../data/generate_config.yaml"))
    ap.add_argument("--raw", type=Path, default=Path("../data/raw"))
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    sys.exit(dump(args) if args.command == "dump" else ingest(args))


if __name__ == "__main__":
    main()
