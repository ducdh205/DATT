import httpx
import respx

from app.agent.backend_client import ApiResult, BackendClient

BASE = "http://backend"


@respx.mock
async def test_sends_bearer_and_thread_headers():
    route = respx.get(f"{BASE}/api/v1/bookings/mine").mock(return_value=httpx.Response(200, json={"data": []}))
    r = await BackendClient(BASE, "tok-123", thread_id="t-1").get("/api/v1/bookings/mine")
    assert r == ApiResult(status=200, data=[])
    req = route.calls.last.request
    assert req.headers["Authorization"] == "Bearer tok-123" and req.headers["X-Thread-Id"] == "t-1"


@respx.mock
async def test_anonymous_client_sends_no_authorization():
    route = respx.get(f"{BASE}/api/v1/rooms/1").mock(return_value=httpx.Response(200, json={"data": {"id": 1}}))
    await BackendClient(BASE, None).get("/api/v1/rooms/1")
    assert "Authorization" not in route.calls.last.request.headers
    assert "X-Thread-Id" not in route.calls.last.request.headers


@respx.mock
async def test_http_error_returns_result_not_exception():
    respx.post(f"{BASE}/api/v1/bookings").mock(
        return_value=httpx.Response(409, json={"error": {"code": "BOOKING_OVERLAP", "message": "Phòng đã có người đặt"}})
    )
    r = await BackendClient(BASE, "t").post("/api/v1/bookings", json={"roomId": 1})
    assert r.status == 409 and r.error == {"code": "BOOKING_OVERLAP", "message": "Phòng đã có người đặt"}


@respx.mock
async def test_non_json_error_body_gets_http_code():
    respx.get(f"{BASE}/api/v1/rooms/1").mock(return_value=httpx.Response(502, text="Bad Gateway"))
    r = await BackendClient(BASE, None).get("/api/v1/rooms/1")
    assert r.status == 502 and r.error["code"] == "HTTP_502"


@respx.mock
async def test_network_error_is_backend_unavailable():
    respx.get(f"{BASE}/api/v1/rooms/1").mock(side_effect=httpx.ConnectError("refused"))
    r = await BackendClient(BASE, None).get("/api/v1/rooms/1")
    assert r.status == 0 and r.error["code"] == "BACKEND_UNAVAILABLE"


@respx.mock
async def test_clients_share_one_connection_pool_but_send_their_own_identity(monkeypatch):
    """Building an httpx.AsyncClient costs ~80 ms of CPU on the event loop (SSL context); one per backend call
    stalled every chat under load. The pool is shared; the user's token stays per request."""
    import app.agent.backend_client as bc

    made = []
    real = httpx.AsyncClient

    class Counting(real):
        def __init__(self, *a, **k):
            made.append(1)
            super().__init__(*a, **k)

    monkeypatch.setattr(bc.httpx, "AsyncClient", Counting)
    route = respx.get(f"{BASE}/api/v1/bookings/mine").mock(return_value=httpx.Response(200, json={"data": []}))
    await BackendClient(BASE, "tok-a", thread_id="t-a").get("/api/v1/bookings/mine")
    await BackendClient(BASE, "tok-b").get("/api/v1/bookings/mine")
    await BackendClient(BASE, None).get("/api/v1/bookings/mine")
    assert len(made) == 1
    sent = [(c.request.headers.get("Authorization"), c.request.headers.get("X-Thread-Id")) for c in route.calls]
    assert sent == [("Bearer tok-a", "t-a"), ("Bearer tok-b", None), (None, None)]
