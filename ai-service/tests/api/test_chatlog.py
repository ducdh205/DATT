import json

import httpx
import pytest
import respx
from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage

from app.agent.router import RouteDecision
from app.api.deps import get_graph, get_http
from app.main import create_app
from tests.agent.graph_helpers import API, BACKEND, call, make
from tests.api.sse_helpers import parse_sse

LOGS = f"{BACKEND}/internal/chat-logs"


@pytest.fixture
def client_for():
    def build(main=None, fast=None):
        h = make(main=main, fast=fast)
        app = create_app()
        app.dependency_overrides[get_graph] = lambda: h.graph
        app.dependency_overrides[get_http] = lambda: httpx.AsyncClient(base_url=BACKEND, headers={"X-Service-Key": "test-service-key"})
        return TestClient(app)

    return build


@respx.mock
def test_one_chat_log_per_turn_with_intent_and_tools(client_for):
    respx.get(f"{API}/rooms/search").mock(return_value=httpx.Response(200, json={"data": []}))
    log = respx.post(LOGS).mock(return_value=httpx.Response(201, json={"data": {"id": 55}}))
    c = client_for(main=[call("search_rooms", {"province": "Sa Pa"}, "s1"), AIMessage("Chưa có phòng phù hợp.")], fast=[RouteDecision(intent="action")])
    ev = parse_sse(c.post("/chat", json={"threadId": "th-log", "message": "tìm phòng Sa Pa"}).text)
    name, done = ev[-1]
    assert name == "done" and done["threadId"] == "th-log" and done["logId"] == 55
    # server-side timings for load tests (k6 cannot read an SSE stream incrementally)
    assert isinstance(done["firstTokenMs"], int) and done["latencyMs"] >= done["firstTokenMs"] >= 0
    assert log.call_count == 1
    body = json.loads(log.calls.last.request.content)
    assert body["intent"] == "action" and body["toolsCalled"] == ["search_rooms"]
    assert body["threadId"] == "anon:th-log" and body["userId"] is None and body["role"] == "anonymous"
    assert body["userMessage"] == "tìm phòng Sa Pa" and body["answer"] == "Chưa có phòng phù hợp."
    assert body["cached"] is False and body["latencyMs"] >= 0
    assert log.calls.last.request.headers["X-Service-Key"] == "test-service-key"


@respx.mock
def test_log_failure_still_ends_with_done(client_for):
    respx.post(LOGS).mock(return_value=httpx.Response(500, json={"error": {"code": "INTERNAL_ERROR", "message": "x"}}))
    c = client_for(main=[AIMessage("Chào!")], fast=[RouteDecision(intent="chitchat")])
    ev = parse_sse(c.post("/chat", json={"message": "xin chào"}).text)
    assert ev[-1][0] == "done" and ev[-1][1]["logId"] is None


@respx.mock
def test_backend_down_for_log_still_ends_with_done(client_for):
    respx.post(LOGS).mock(side_effect=httpx.ConnectError("down"))
    c = client_for(main=[AIMessage("Chào!")], fast=[RouteDecision(intent="chitchat")])
    ev = parse_sse(c.post("/chat", json={"message": "xin chào"}).text)
    assert ev[-1][0] == "done" and ev[-1][1]["logId"] is None


@respx.mock
def test_feedback_is_forwarded(client_for):
    fb = respx.patch(f"{LOGS}/55/feedback").mock(return_value=httpx.Response(200, json={"data": {"id": 55, "feedback": -1}}))
    r = client_for().post("/feedback", json={"logId": 55, "rating": -1})
    assert r.status_code == 200
    assert json.loads(fb.calls.last.request.content) == {"feedback": -1}


def test_feedback_rejects_other_ratings(client_for):
    assert client_for().post("/feedback", json={"logId": 55, "rating": 5}).status_code == 422


@respx.mock
def test_metrics_exposed_after_a_chat(client_for):
    respx.post(LOGS).mock(return_value=httpx.Response(201, json={"data": {"id": 1}}))
    c = client_for(main=[AIMessage("Chào!")], fast=[RouteDecision(intent="chitchat")])
    c.post("/chat", json={"message": "xin chào"})
    text = c.get("/metrics").text
    assert 'chat_requests_total{intent="chitchat"}' in text
    assert "chat_latency_seconds_bucket" in text and "cache_hits_total" in text
