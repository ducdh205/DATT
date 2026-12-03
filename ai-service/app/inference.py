"""One worker for local model inference (bge-m3 embedder, cross-encoder reranker).

A single torch call already spreads over every core. Run side by side, calls oversubscribe the CPU, and each one
parks a thread of asyncio's default executor, which the router, rewrite and LLM calls share: under 50 concurrent
chats (k6, fake LLM) a burst of cache misses held all 12 default workers in the reranker and every other request
queued behind them past 60 s. Model calls therefore queue here, one at a time, outside the default executor.
"""

import asyncio
import contextvars
import functools
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from typing import Any, TypeVar

T = TypeVar("T")

_MODEL_EXECUTOR = ThreadPoolExecutor(max_workers=1, thread_name_prefix="model")


async def run_model(fn: Callable[..., T], *args: Any) -> T:
    """asyncio.to_thread for model calls: same context propagation, but on the single model worker."""
    ctx = contextvars.copy_context()
    return await asyncio.get_running_loop().run_in_executor(_MODEL_EXECUTOR, functools.partial(ctx.run, fn, *args))
