"""Disk cache in front of an LLM's structured output, so data generation is reproducible and re-runs are free."""

import hashlib
import json
from pathlib import Path
from typing import Any, TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class CachedLLM:
    """`generate(prompt, schema)` → schema instance. Key = sha256(schema name + JSON schema + prompt)."""

    def __init__(self, llm: Any, cache_dir: Path = Path("data/raw/cache")):
        self.llm = llm
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.hits = 0
        self.misses = 0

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
            self.hits += 1
            return schema.model_validate_json(path.read_text("utf-8"))
        self.misses += 1
        result = self.llm.with_structured_output(schema).invoke(prompt)
        if not isinstance(result, schema):
            result = schema.model_validate(result)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(result.model_dump_json(), "utf-8")
        tmp.replace(path)  # atomic: an interrupted run never leaves a half-written cache entry
        return result
