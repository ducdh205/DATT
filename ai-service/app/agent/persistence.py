"""Nơi lưu trữ trên Redis: checkpointer (cuộc trò chuyện) và store (sở thích lâu dài của khách).

Tạo một lần khi ai-service khởi động và đóng khi tắt (xem app/main.py).
"""

import contextlib
from typing import Any

from langgraph.checkpoint.redis.aio import AsyncRedisSaver
from langgraph.checkpoint.redis.jsonplus_redis import JsonPlusRedisSerializer
from langgraph.store.redis.aio import AsyncRedisStore

from app.agent.state import STATE_MSGPACK_TYPES

CHECKPOINT_TTL_MINUTES = 30 * 24 * 60  # 30 ngày, tính lại mỗi khi mở cuộc trò chuyện


async def make_checkpointer(redis_url: str) -> AsyncRedisSaver:
    saver = AsyncRedisSaver(redis_url, ttl={"default_ttl": CHECKPOINT_TTL_MINUTES, "refresh_on_read": True})
    saver.serde = JsonPlusRedisSerializer(allowed_msgpack_modules=STATE_MSGPACK_TYPES)
    await saver.asetup()
    return saver


async def make_store(redis_url: str) -> AsyncRedisStore:
    store = AsyncRedisStore(redis_url)
    await store.setup()
    return store


async def close_persistence(*connections: Any) -> None:
    for connection in connections:
        with contextlib.suppress(Exception):
            await connection.__aexit__(None, None, None)
