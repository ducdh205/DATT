"""Redis-backed checkpointer (conversation state per thread_id) and store (long-term memory per user_id).

Created once in the FastAPI lifespan (Plan 4) and closed on shutdown with close_persistence().
"""

import contextlib
from typing import Any

from langgraph.checkpoint.redis.aio import AsyncRedisSaver
from langgraph.checkpoint.redis.jsonplus_redis import JsonPlusRedisSerializer
from langgraph.store.redis.aio import AsyncRedisStore

from app.agent.state import STATE_MSGPACK_TYPES

CHECKPOINT_TTL_MINUTES = 30 * 24 * 60  # 30 days, refreshed whenever the thread is read


async def make_checkpointer(redis_url: str) -> AsyncRedisSaver:
    saver = AsyncRedisSaver(redis_url, ttl={"default_ttl": CHECKPOINT_TTL_MINUTES, "refresh_on_read": True})
    saver.serde = JsonPlusRedisSerializer(allowed_msgpack_modules=STATE_MSGPACK_TYPES)
    await saver.asetup()
    return saver


async def make_store(redis_url: str) -> AsyncRedisStore:
    store = AsyncRedisStore(redis_url)
    await store.setup()
    return store


async def close_persistence(*objs: Any) -> None:
    for obj in objs:
        with contextlib.suppress(Exception):
            await obj.__aexit__(None, None, None)
