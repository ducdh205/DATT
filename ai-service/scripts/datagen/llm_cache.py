"""Disk cache in front of an LLM's structured output, so data generation is reproducible and re-runs are free."""

import hashlib
import json
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


def atomic_write_text(path: Path, text: str) -> None:
    """Write via a temp file + rename: an interrupted run never leaves a half-written file at `path`."""
    tmp = path.with_suffix(f".{threading.get_ident()}.tmp")
    try:
        tmp.write_text(text, "utf-8")
        tmp.replace(path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


class CachedLLM:
    """`generate(prompt, schema)` → schema instance. Key = sha256(schema name + JSON schema + prompt)."""

    def __init__(self, llm: Any, cache_dir: Path = Path("data/raw/cache")):
        self.llm = llm
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.hits = 0
        self.misses = 0
        self._lock = threading.Lock()

    @staticmethod
    def key(prompt: str, schema: type[BaseModel]) -> str:
        material = json.dumps(
            {"schema": schema.__name__, "json_schema": schema.model_json_schema(), "prompt": prompt},
            ensure_ascii=False,
            sort_keys=True,
        )
        return hashlib.sha256(material.encode("utf-8")).hexdigest()

    def generate(self, prompt: str, schema: type[T]) -> T:
        path = self.cache_dir / f"{self.key(prompt, schema)}.json"
        if path.exists():
            with self._lock:
                self.hits += 1
            return schema.model_validate_json(path.read_text("utf-8"))
        with self._lock:
            self.misses += 1
        result = self.llm.with_structured_output(schema).invoke(prompt)
        if not isinstance(result, schema):
            result = schema.model_validate(result)
        atomic_write_text(path, result.model_dump_json())
        return result

    def generate_many(self, jobs: list[tuple[str, type[T]]], workers: int = 1) -> list[T]:
        """Run several generate() calls concurrently; results keep the order of `jobs`."""
        if workers <= 1 or len(jobs) <= 1:
            return [self.generate(p, s) for p, s in jobs]
        with ThreadPoolExecutor(max_workers=workers) as ex:
            return list(ex.map(lambda job: self.generate(*job), jobs))
