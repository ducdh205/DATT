"""Per-turn run statistics and the chat log written to MySQL through the backend (POST /internal/chat-logs)."""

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


async def post_chat_log(
    client: httpx.AsyncClient | None,
    thread_id: str,
    user_id: int | None,
    role: str | None,
    user_message: str,
    answer: str,
    stats: RunStats,
) -> int | None:
    """Never raises: a logging failure must not break the chat stream. Returns the log id, or None."""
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
        r = await client.post("/internal/chat-logs", json=body)
        if r.status_code >= 300:
            log.warning("chat log rejected by backend: %s %s", r.status_code, r.text[:200])
            return None
        return int(r.json()["data"]["id"])
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as e:
        log.warning("chat log failed: %s", e)
        return None
