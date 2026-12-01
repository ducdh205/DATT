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
