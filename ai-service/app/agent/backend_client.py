"""Async HTTP client to the Express backend, acting with the chatting user's own JWT.

It never raises for HTTP or network failures: tools turn an ApiResult into text the LLM can explain.
"""

import asyncio
import logging
import weakref
from typing import Any

import httpx
from pydantic import BaseModel

log = logging.getLogger(__name__)

# One connection pool per event loop and backend. Building an httpx.AsyncClient loads the CA bundle (~80 ms of
# CPU on the event loop): one per backend call stalled every chat under load (k6, 50 users). Pools carry no user
# identity; each request sends its own Authorization / X-Thread-Id headers.
_POOLS: "weakref.WeakKeyDictionary[asyncio.AbstractEventLoop, dict[tuple[str, float], httpx.AsyncClient]]" = weakref.WeakKeyDictionary()


def _pool(base_url: str, timeout: float) -> httpx.AsyncClient:
    clients = _POOLS.setdefault(asyncio.get_running_loop(), {})
    client = clients.get((base_url, timeout))
    if client is None or client.is_closed:
        client = clients[(base_url, timeout)] = httpx.AsyncClient(base_url=base_url, timeout=timeout)
    return client


class ApiResult(BaseModel):
    status: int
    data: Any = None
    error: dict | None = None

    @property
    def ok(self) -> bool:
        return 200 <= self.status < 300 and self.error is None


class BackendClient:
    def __init__(self, base_url: str, token: str | None, thread_id: str | None = None, timeout: float = 10):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self._headers = {"Accept": "application/json"}
        if token:
            self._headers["Authorization"] = f"Bearer {token}"
        if thread_id:
            self._headers["X-Thread-Id"] = thread_id

    @property
    def authenticated(self) -> bool:
        return "Authorization" in self._headers

    async def request(self, method: str, path: str, *, params: dict | None = None, json: Any = None) -> ApiResult:
        clean = {k: v for k, v in (params or {}).items() if v is not None} or None
        try:
            resp = await _pool(self.base_url, self.timeout).request(method, path, params=clean, json=json, headers=self._headers)
        except httpx.HTTPError as e:
            log.warning("backend %s %s failed: %s", method, path, e)
            return ApiResult(status=0, error={"code": "BACKEND_UNAVAILABLE", "message": "Hệ thống đặt phòng tạm thời không phản hồi"})
        try:
            body = resp.json()
        except ValueError:
            body = None
        if resp.is_success:
            return ApiResult(status=resp.status_code, data=body.get("data") if isinstance(body, dict) else body)
        err = body.get("error") if isinstance(body, dict) else None
        if not isinstance(err, dict) or "code" not in err:
            err = {"code": f"HTTP_{resp.status_code}", "message": resp.text[:200]}
        return ApiResult(status=resp.status_code, error=err)

    async def get(self, path: str, *, params: dict | None = None, json: Any = None) -> ApiResult:
        return await self.request("GET", path, params=params, json=json)

    async def post(self, path: str, *, params: dict | None = None, json: Any = None) -> ApiResult:
        return await self.request("POST", path, params=params, json=json)

    async def patch(self, path: str, *, params: dict | None = None, json: Any = None) -> ApiResult:
        return await self.request("PATCH", path, params=params, json=json)

    async def delete(self, path: str, *, params: dict | None = None, json: Any = None) -> ApiResult:
        return await self.request("DELETE", path, params=params, json=json)
