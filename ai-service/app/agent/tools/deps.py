"""Shared plumbing for agent tools: dependencies, result rendering, tool construction."""

import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import date
from typing import Any

from langchain_core.tools import BaseTool, StructuredTool
from pydantic import BaseModel, ConfigDict

from app.agent.backend_client import ApiResult, BackendClient
from app.rag.reranker import Reranker
from app.rag.retriever import HybridRetriever

API = "/api/v1"
NO_CHANGES = "LỖI NO_CHANGES: Chưa có thông tin nào cần sửa."


@dataclass
class ToolDeps:
    client: BackendClient
    retriever: HybridRetriever
    reranker: Reranker


class ToolArgs(BaseModel):
    """Base for every tool's args schema: unknown arguments are an error, not silently dropped."""

    model_config = ConfigDict(extra="forbid")


def dumps(data: Any) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"), default=str)


def format_error(r: ApiResult) -> str:
    err = r.error or {}
    return f"LỖI {err.get('code', 'UNKNOWN')}: {err.get('message', '')}".rstrip()


def render(r: ApiResult) -> str:
    return dumps(r.data) if r.ok else format_error(r)


def iso(d: date | str | None) -> str | None:
    if d is None:
        return None
    return d.isoformat() if isinstance(d, date) else str(d)


def make_tool(name: str, description: str, schema: type[BaseModel], fn: Callable[..., Awaitable[str]]) -> BaseTool:
    return StructuredTool.from_function(coroutine=fn, name=name, description=description, args_schema=schema)
