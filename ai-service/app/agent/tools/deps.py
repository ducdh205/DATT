"""Phần dùng chung của các công cụ: tạo công cụ và đổi kết quả của backend thành chữ cho LLM đọc."""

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
    """Lớp cha của tham số mọi công cụ. LLM điền tham số lạ thì báo lỗi, không lặng lẽ bỏ qua."""

    model_config = ConfigDict(extra="forbid")


def dumps(data: Any) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"), default=str)


def format_error(result: ApiResult) -> str:
    error = result.error or {}
    return f"LỖI {error.get('code', 'UNKNOWN')}: {error.get('message', '')}".rstrip()


def render(result: ApiResult) -> str:
    return dumps(result.data) if result.ok else format_error(result)


def iso(day: date | str | None) -> str | None:
    if day is None:
        return None
    return day.isoformat() if isinstance(day, date) else str(day)


def make_tool(name: str, description: str, schema: type[BaseModel], fn: Callable[..., Awaitable[str]]) -> BaseTool:
    return StructuredTool.from_function(coroutine=fn, name=name, description=description, args_schema=schema)
