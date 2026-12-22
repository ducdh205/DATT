"""Nơi lấy tài liệu: API /internal/docs của backend, hoặc một danh sách có sẵn (cho test)."""

import logging
from typing import Protocol

import httpx

from app.ingest.models import SourceDoc

log = logging.getLogger(__name__)


class DocSource(Protocol):
    """Bất kỳ lớp nào có hai hàm dưới đây đều dùng làm nguồn tài liệu được."""

    def fetch(self, homestay_id: int | None = None, doc_ids: list[str] | None = None) -> list[SourceDoc]: ...

    def mark_indexed(self, doc_ids: list[str]) -> None: ...


class BackendDocSource:
    def __init__(self, base_url: str, service_key: str, timeout: float = 10.0):
        self.base_url = base_url.rstrip("/")
        self.headers = {"X-Service-Key": service_key}
        self.timeout = timeout

    def fetch(self, homestay_id: int | None = None, doc_ids: list[str] | None = None) -> list[SourceDoc]:
        params: dict[str, str | int] = {}
        if homestay_id is not None:
            params["homestayId"] = homestay_id
        if doc_ids:
            params["docIds"] = ",".join(doc_ids)
        response = httpx.get(f"{self.base_url}/internal/docs", params=params, headers=self.headers, timeout=self.timeout)
        response.raise_for_status()
        return [SourceDoc.model_validate(doc) for doc in response.json()["data"]]

    def mark_indexed(self, doc_ids: list[str]) -> None:
        """Báo cho backend biết các tài liệu này đã tìm kiếm được. Chỉ để hiện trên trang admin, nên lỗi thì bỏ qua."""
        try:
            response = httpx.post(f"{self.base_url}/internal/docs/indexed", json={"docIds": doc_ids}, headers=self.headers, timeout=self.timeout)
            response.raise_for_status()
        except httpx.HTTPError as error:
            log.warning("could not mark %d docs as indexed: %s", len(doc_ids), error)


class StaticDocSource:
    def __init__(self, docs: list[SourceDoc]):
        self.docs = docs
        self.indexed: list[str] = []

    def fetch(self, homestay_id: int | None = None, doc_ids: list[str] | None = None) -> list[SourceDoc]:
        docs = list(self.docs)
        if homestay_id is not None:
            docs = [doc for doc in docs if doc.metadata.homestay_id == homestay_id]
        if doc_ids:
            docs = [doc for doc in docs if doc.doc_id in doc_ids]
        return docs

    def mark_indexed(self, doc_ids: list[str]) -> None:
        self.indexed.extend(doc_ids)
