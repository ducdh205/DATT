"""Ingestion endpoints, called by the backend (X-Service-Key) when knowledge changes."""

from functools import lru_cache

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, model_validator
from pydantic.alias_generators import to_camel

from app.ingest.pipeline import Ingestor, IngestReport, build_ingestor
from app.security import require_service_key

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


@router.post("/full", status_code=status.HTTP_202_ACCEPTED)
def ingest_full(background: BackgroundTasks, ingestor: Ingestor = Depends(get_ingestor)) -> dict[str, str]:
    background.add_task(ingestor.ingest_all)
    return {"status": "started"}


@router.post("/sync")
def ingest_sync(body: SyncRequest, ingestor: Ingestor = Depends(get_ingestor)) -> IngestReport:
    try:
        return ingestor.sync(homestay_id=body.homestay_id, doc_ids=body.doc_ids, deleted=body.deleted)
    except httpx.HTTPError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="backend_unavailable") from e
