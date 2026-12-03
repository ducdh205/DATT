"""Ingestion endpoints, called by the backend (X-Service-Key) when knowledge changes."""

import logging
from functools import lru_cache
from typing import Any

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, model_validator
from pydantic.alias_generators import to_camel

from app.api.deps import get_cache
from app.ingest.pipeline import Ingestor, IngestReport, build_ingestor
from app.security import require_service_key

log = logging.getLogger(__name__)

router = APIRouter(prefix="/ingest", tags=["ingest"], dependencies=[Depends(require_service_key)])


@lru_cache
def get_ingestor() -> Ingestor:
    return build_ingestor()  # one embedder/model per process


class SyncRequest(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    homestay_id: int | None = None
    doc_ids: list[str] | None = None
    deleted: bool = False

    @model_validator(mode="after")
    def _has_target(self):
        if self.homestay_id is None and not self.doc_ids:
            raise ValueError("homestayId or docIds is required")
        if self.homestay_id is not None and self.doc_ids:
            raise ValueError("send homestayId or docIds, not both")
        return self


async def _clear_cache(cache: Any) -> None:
    if cache is None:
        return
    try:
        await cache.clear()
    except Exception as e:  # noqa: BLE001
        log.warning("answer cache clear failed: %s", e)


# Cache invalidation is deliberately coarse: any re-index drops every cached answer instead of only the ones built
# from the changed documents (cached answers do not record which chunks they came from; re-indexing is rare).


@router.post("/full", status_code=status.HTTP_202_ACCEPTED)
def ingest_full(background: BackgroundTasks, ingestor: Ingestor = Depends(get_ingestor), cache: Any = Depends(get_cache)) -> dict[str, str]:
    background.add_task(ingestor.ingest_all)
    background.add_task(_clear_cache, cache)  # background tasks run in order: after the new index is in place
    return {"status": "started"}


@router.post("/sync")
def ingest_sync(
    body: SyncRequest, background: BackgroundTasks, ingestor: Ingestor = Depends(get_ingestor), cache: Any = Depends(get_cache)
) -> IngestReport:
    try:
        report = ingestor.sync(homestay_id=body.homestay_id, doc_ids=body.doc_ids, deleted=body.deleted)
    except httpx.HTTPError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="backend_unavailable") from e
    background.add_task(_clear_cache, cache)
    return report
