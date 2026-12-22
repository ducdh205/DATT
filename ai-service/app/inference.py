"""Chạy các model trên máy (embedder, reranker) lần lượt từng cái một.

Mỗi lần chạy model đã dùng hết CPU, nên chạy nhiều cái cùng lúc chỉ làm tất cả chậm hơn. Chúng có luồng riêng,
không dùng chung với các lần gọi LLM, để khi model bận thì phần còn lại của trợ lý vẫn chạy.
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
    """Giống asyncio.to_thread nhưng chạy trên luồng riêng của model.

    copy_context giúp LangSmith vẫn biết lần gọi này thuộc lượt chat nào."""
    context = contextvars.copy_context()
    return await asyncio.get_running_loop().run_in_executor(_MODEL_EXECUTOR, functools.partial(context.run, fn, *args))
