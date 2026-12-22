"""Số liệu của một lượt chat, và việc lưu nhật ký chat vào MySQL qua backend."""

import logging
from dataclasses import dataclass, field

import httpx

log = logging.getLogger(__name__)


@dataclass
class RunStats:
    intent: str | None = None
    tools_called: list[str] = field(default_factory=list)
    latency_ms: int = 0
    first_token_ms: int | None = None
    tokens_in: int = 0
    tokens_out: int = 0
    cached: bool = False
    error: bool = False


async def list_thread_logs(client: httpx.AsyncClient | None, thread_id: str) -> list[dict]:
    """Nhật ký của một cuộc trò chuyện: [{id, answer, feedback}], cũ trước. Không đọc được thì trả về danh sách rỗng."""
    if client is None:
        return []
    try:
        response = await client.get("/internal/chat-logs", params={"threadId": thread_id[:191]})
        return response.json()["data"] if response.status_code == 200 else []
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
        log.warning("reading chat logs failed: %s", error)
        return []


async def post_chat_log(
    client: httpx.AsyncClient | None,
    thread_id: str,
    user_id: int | None,
    role: str | None,
    user_message: str,
    answer: str,
    stats: RunStats,
) -> int | None:
    """Trả về id của dòng nhật ký. Lưu không được thì chỉ ghi log và trả về None, không làm hỏng cuộc chat."""
    if client is None:
        return None
    body = {
        "threadId": thread_id[:191],
        "userId": user_id,
        "role": role or "anonymous",
        "intent": stats.intent or "unknown",
        "userMessage": user_message[:20_000],
        "answer": answer[:50_000],
        "toolsCalled": stats.tools_called[:50],
        "latencyMs": stats.latency_ms,
        "firstTokenMs": stats.first_token_ms,
        "tokensIn": stats.tokens_in or None,
        "tokensOut": stats.tokens_out or None,
        "cached": stats.cached,
    }
    try:
        response = await client.post("/internal/chat-logs", json=body)
        if response.status_code >= 300:
            log.warning("chat log rejected by backend: %s %s", response.status_code, response.text[:200])
            return None
        return int(response.json()["data"]["id"])
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
        log.warning("chat log failed: %s", error)
        return None
