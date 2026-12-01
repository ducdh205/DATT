from fastapi import Depends
from fastapi.testclient import TestClient

from app.main import create_app
from app.security import require_service_key


def test_health():
    r = TestClient(create_app()).get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_require_service_key():
    app = create_app()

    @app.get("/probe", dependencies=[Depends(require_service_key)])
    def probe():
        return {"ok": True}

    c = TestClient(app)
    assert c.get("/probe").status_code == 401
    assert c.get("/probe", headers={"X-Service-Key": "wrong"}).status_code == 401
    assert c.get("/probe", headers={"X-Service-Key": "test-service-key"}).status_code == 200
