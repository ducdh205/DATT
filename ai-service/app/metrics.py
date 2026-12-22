"""Số liệu cho Prometheus (số lượt chat, thời gian chờ, số token...), xem ở GET /metrics."""

from fastapi import APIRouter, Response
from prometheus_client import CONTENT_TYPE_LATEST, Counter, Histogram, generate_latest

from app.chatlog import RunStats

CHAT_REQUESTS = Counter("chat_requests_total", "Chat turns processed", ["intent"])
CHAT_ERRORS = Counter("chat_errors_total", "Chat turns that ended with an error")
FIRST_TOKEN = Histogram("chat_first_token_seconds", "Time to the first streamed token", buckets=(0.25, 0.5, 1, 2, 3, 5, 8, 13, 20, 30))
LATENCY = Histogram("chat_latency_seconds", "Full chat turn latency", buckets=(0.5, 1, 2, 3, 5, 8, 13, 20, 30, 60))
LLM_TOKENS = Counter("llm_tokens_total", "LLM tokens reported by providers", ["direction"])
CACHE_HITS = Counter("cache_hits_total", "Knowledge answers served from the semantic cache")

router = APIRouter(tags=["ops"])


def observe_run(stats: RunStats) -> None:
    CHAT_REQUESTS.labels(intent=stats.intent or "unknown").inc()
    LATENCY.observe(stats.latency_ms / 1000)
    if stats.first_token_ms is not None:
        FIRST_TOKEN.observe(stats.first_token_ms / 1000)
    if stats.tokens_in:
        LLM_TOKENS.labels(direction="in").inc(stats.tokens_in)
    if stats.tokens_out:
        LLM_TOKENS.labels(direction="out").inc(stats.tokens_out)
    if stats.cached:
        CACHE_HITS.inc()
    if stats.error:
        CHAT_ERRORS.inc()


@router.get("/metrics")
def metrics() -> Response:
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)
