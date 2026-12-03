import httpx
import pytest
from fastapi.testclient import TestClient

from app.api.ingest import get_ingestor
from app.main import create_app
from tests.ingest_fixtures import make_ingestor, three_docs

KEY = {"X-Service-Key": "test-service-key"}


@pytest.fixture
def ingestor():
    return make_ingestor(three_docs())


@pytest.fixture
def client(ingestor):
    app = create_app()
    app.dependency_overrides[get_ingestor] = lambda: ingestor
    return TestClient(app)


def test_ingest_requires_service_key(client):
    assert client.post("/ingest/sync", json={"homestayId": 1}).status_code == 401
    assert client.post("/ingest/full").status_code == 401


def test_sync_returns_counts(client, ingestor):
    r = client.post("/ingest/sync", json={"homestayId": 1}, headers=KEY)
    assert r.status_code == 200
    assert r.json()["docs"] == 2 and r.json()["chunks"] > 0


def test_sync_deleted_doc_ids(client, ingestor):
    ingestor.ingest_all()
    r = client.post("/ingest/sync", json={"docIds": ["kb:1"], "deleted": True}, headers=KEY)
    assert r.status_code == 200 and r.json() == {"docs": 0, "chunks": 0}


def test_sync_backend_down_is_502(client, ingestor):
    def boom(**_):
        raise httpx.ConnectError("down")

    ingestor.source.fetch = boom
    r = client.post("/ingest/sync", json={"homestayId": 1}, headers=KEY)
    assert r.status_code == 502 and r.json() == {"detail": "backend_unavailable"}


def test_sync_needs_a_target(client):
    assert client.post("/ingest/sync", json={}, headers=KEY).status_code == 422


def test_full_starts_in_background(client, ingestor):
    r = client.post("/ingest/full", headers=KEY)
    assert r.status_code == 202 and r.json() == {"status": "started"}
    assert ingestor.client.count(ingestor.collection).count > 0  # TestClient runs background tasks before returning


def test_sync_rejects_homestay_and_doc_ids_together(client):
    r = client.post("/ingest/sync", json={"homestayId": 1, "docIds": ["kb:1"]}, headers=KEY)
    assert r.status_code == 422


class SpyCache:
    def __init__(self):
        self.cleared = 0

    async def clear(self):
        self.cleared += 1


def _with_cache(ingestor):
    from app.api.deps import get_cache

    app = create_app()
    cache = SpyCache()
    app.dependency_overrides[get_ingestor] = lambda: ingestor
    app.dependency_overrides[get_cache] = lambda: cache
    return TestClient(app), cache


def test_sync_clears_answer_cache(ingestor):
    client, cache = _with_cache(ingestor)
    assert client.post("/ingest/sync", json={"homestayId": 1}, headers=KEY).status_code == 200
    assert cache.cleared == 1


def test_full_clears_answer_cache_after_ingest(ingestor):
    client, cache = _with_cache(ingestor)
    assert client.post("/ingest/full", headers=KEY).status_code == 202
    assert cache.cleared == 1
