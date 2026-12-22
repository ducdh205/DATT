"""Where ingestion reads documents from: the backend's /internal/docs feed, or a static list (tests)."""

import logging
from typing import Protocol

import httpx

from app.ingest.models import SourceDoc

log = logging.getLogger(__name__)


class DocSource(Protocol):
    def fetch(self, homestay_id: int | None = None, doc_ids: list[str] | None = None) -> list[SourceDoc]: ...

    def mark_indexed(self, doc_ids: list[str]) -> None: ...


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


    def mark_indexed(self, doc_ids: list[str]) -> None:
        """Tell the backend these docs are searchable now. Only a status for the admin page, so a failure is just logged."""
        try:
            r = httpx.post(f"{self.base_url}/internal/docs/indexed", json={"docIds": doc_ids}, headers={"X-Service-Key": self.service_key}, timeout=self.timeout)
            r.raise_for_status()
        except httpx.HTTPError as e:
            log.warning("could not mark %d docs as indexed: %s", len(doc_ids), e)


class StaticDocSource:
    def __init__(self, docs: list[SourceDoc]):
        self.docs = docs
        self.indexed: list[str] = []

    def fetch(self, homestay_id: int | None = None, doc_ids: list[str] | None = None) -> list[SourceDoc]:
        out = self.docs
        if homestay_id is not None:
            out = [d for d in out if d.metadata.homestay_id == homestay_id]
        if doc_ids:
            out = [d for d in out if d.doc_id in doc_ids]
        return list(out)

    def mark_indexed(self, doc_ids: list[str]) -> None:
        self.indexed.extend(doc_ids)
