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
