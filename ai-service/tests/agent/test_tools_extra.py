import json
from datetime import date

import httpx
import respx

from app.agent.backend_client import BackendClient
from app.agent.tools.deps import ToolDeps
from app.agent.tools.registry import WRITE_TOOLS, build_tools
from app.agent.tools.summaries import summarize_action
from app.rag.reranker import IdentityReranker
from tests.fakes import FakeRetriever

BASE = "http://backend"
API = f"{BASE}/api/v1"


def _deps() -> ToolDeps:
    return ToolDeps(client=BackendClient(BASE, "tok"), retriever=FakeRetriever(), reranker=IdentityReranker())


def _tools(role):
    return {t.name: t for t in build_tools(_deps(), role)}


def test_roles_get_the_extra_tools():
    assert "create_review" in _tools("guest") and "get_host_stats" not in _tools("guest")
    assert "get_host_stats" in _tools("host") and "create_review" not in _tools("host")
    assert "create_review" not in _tools(None) and "get_host_stats" not in _tools(None)


def test_create_review_is_a_confirmed_write_tool_and_stats_is_read_only():
    assert "create_review" in WRITE_TOOLS
    assert "get_host_stats" not in WRITE_TOOLS


@respx.mock
async def test_create_review_posts_camel_case_body():
    route = respx.post(f"{API}/reviews").mock(return_value=httpx.Response(201, json={"data": {"id": 3, "bookingId": 20, "rating": 5}}))
    out = await _tools("guest")["create_review"].ainvoke({"booking_id": 20, "rating": 5, "comment": "Rất sạch sẽ"})
    assert json.loads(route.calls.last.request.content) == {"bookingId": 20, "rating": 5, "comment": "Rất sạch sẽ"}
    assert json.loads(out)["id"] == 3


@respx.mock
async def test_create_review_error_is_reported():
    respx.post(f"{API}/reviews").mock(
        return_value=httpx.Response(400, json={"error": {"code": "BOOKING_NOT_COMPLETED", "message": "Chỉ đánh giá được đơn đã hoàn thành"}})
    )
    out = await _tools("guest")["create_review"].ainvoke({"booking_id": 20, "rating": 4, "comment": "ok"})
    assert out.startswith("LỖI BOOKING_NOT_COMPLETED")


@respx.mock
async def test_get_host_stats_queries_the_range():
    route = respx.get(f"{API}/stats/host", params={"from": "2026-01-01", "to": "2026-03-31"}).mock(
        return_value=httpx.Response(200, json={"data": {"revenue": 3500000, "bookings": 3, "occupancyRate": 0.04, "byMonth": []}})
    )
    out = await _tools("host")["get_host_stats"].ainvoke({"from_date": date(2026, 1, 1), "to_date": date(2026, 3, 31)})
    assert route.called
    assert json.loads(out)["revenue"] == 3500000


async def test_review_confirmation_summary():
    text = await summarize_action("create_review", {"booking_id": 20, "rating": 5, "comment": "Rất sạch sẽ"}, BackendClient(BASE, "tok"))
    assert "#20" in text and "5/5" in text and "Rất sạch sẽ" in text
