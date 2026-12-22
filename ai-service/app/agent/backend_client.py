"""Gọi API của backend bằng token của người đang chat.

Không ném lỗi khi backend báo lỗi hay mất mạng: kết quả luôn là ApiResult, để công cụ đổi lỗi thành chữ cho LLM đọc.
"""

import asyncio
import logging
import weakref
from typing import Any

import httpx
from pydantic import BaseModel

log = logging.getLogger(__name__)

# Dùng lại httpx.AsyncClient thay vì tạo mới cho mỗi lần gọi, vì tạo một cái tốn khoảng 80 ms và làm mọi cuộc chat
# phải chờ. Client dùng chung không giữ thông tin ai đang chat: mỗi request tự gửi kèm token của mình.
# Mỗi event loop cần client riêng (test tạo nhiều event loop). WeakKeyDictionary tự xóa client khi event loop mất.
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
    meta: dict | None = None  # phân trang: total, page, limit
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

    async def request(self, method: str, path: str, *, params: dict | None = None, json: Any = None) -> ApiResult:
        params = {key: value for key, value in (params or {}).items() if value is not None} or None
        try:
            response = await _pool(self.base_url, self.timeout).request(method, path, params=params, json=json, headers=self._headers)
        except httpx.HTTPError as error:
            log.warning("backend %s %s failed: %s", method, path, error)
            return ApiResult(status=0, error={"code": "BACKEND_UNAVAILABLE", "message": "Hệ thống đặt phòng tạm thời không phản hồi"})
        try:
            body = response.json()
        except ValueError:
            body = None

        # Backend trả { "data": ..., "meta": ... } khi thành công và { "error": { "code", "message" } } khi lỗi.
        if response.is_success:
            if not isinstance(body, dict):
                return ApiResult(status=response.status_code, data=body)
            return ApiResult(status=response.status_code, data=body.get("data"), meta=body.get("meta"))
        error = body.get("error") if isinstance(body, dict) else None
        if not isinstance(error, dict) or "code" not in error:
            error = {"code": f"HTTP_{response.status_code}", "message": response.text[:200]}
        return ApiResult(status=response.status_code, error=error)

    async def get(self, path: str, *, params: dict | None = None, json: Any = None) -> ApiResult:
        return await self.request("GET", path, params=params, json=json)

    async def post(self, path: str, *, params: dict | None = None, json: Any = None) -> ApiResult:
        return await self.request("POST", path, params=params, json=json)

    async def patch(self, path: str, *, params: dict | None = None, json: Any = None) -> ApiResult:
        return await self.request("PATCH", path, params=params, json=json)

    async def delete(self, path: str, *, params: dict | None = None, json: Any = None) -> ApiResult:
        return await self.request("DELETE", path, params=params, json=json)
