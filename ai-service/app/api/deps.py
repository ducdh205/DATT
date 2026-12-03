"""FastAPI dependencies on objects built once in the lifespan (app.state), which tests override, and the shared
request-body base class."""

from typing import Any

from fastapi import Request
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """Request body that accepts camelCase JSON (the frontend/backend style) and snake_case field names."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


def get_graph(request: Request) -> Any:
    return request.app.state.graph


def get_http(request: Request) -> Any:
    """httpx.AsyncClient for service-to-service calls to the backend (X-Service-Key), or None."""
    return getattr(request.app.state, "http", None)


def get_cache(request: Request) -> Any:
    """The knowledge answer cache, or None (tests, or the lifespan not run)."""
    return getattr(request.app.state, "cache", None)
