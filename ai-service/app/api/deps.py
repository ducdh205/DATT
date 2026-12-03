"""FastAPI dependencies on objects built once in the lifespan (app.state). Tests override them."""

from typing import Any

from fastapi import Request


def get_graph(request: Request) -> Any:
    return request.app.state.graph


def get_cache(request: Request) -> Any:
    """The knowledge answer cache, or None (tests, or the lifespan not run)."""
    return getattr(request.app.state, "cache", None)
