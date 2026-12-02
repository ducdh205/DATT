"""Where ingestion reads documents from: the backend's /internal/docs feed, or a static list (tests)."""

from typing import Protocol

import httpx

from app.ingest.models import SourceDoc


class DocSource(Protocol):
    def fetch(self, homestay_id: int | None = None, doc_ids: list[str] | None = None) -> list[SourceDoc]: ...


class BackendDocSource:
    def __init__(self, base_url: str, service_key: str, timeout: float = 10.0):
        self.base_url = base_url.rstrip("/")
        self.service_key = service_key
        self.timeout = timeout

    def fetch(self, homestay_id: int | None = None, doc_ids: list[str] | None = None) -> list[SourceDoc]:
        params: dict[str, str | int] = {}
        if homestay_id is not None:
            params["homestayId"] = homestay_id
        if doc_ids:
            params["docIds"] = ",".join(doc_ids)
        r = httpx.get(f"{self.base_url}/internal/docs", params=params, headers={"X-Service-Key": self.service_key}, timeout=self.timeout)
        r.raise_for_status()
        return [SourceDoc.model_validate(d) for d in r.json()["data"]]


class StaticDocSource:
    def __init__(self, docs: list[SourceDoc]):
        self.docs = docs

    def fetch(self, homestay_id: int | None = None, doc_ids: list[str] | None = None) -> list[SourceDoc]:
        out = self.docs
        if homestay_id is not None:
            out = [d for d in out if d.metadata.homestay_id == homestay_id]
        if doc_ids:
            out = [d for d in out if d.doc_id in doc_ids]
        return list(out)
