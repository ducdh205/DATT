"""API cập nhật kho tìm kiếm, backend gọi khi homestay hoặc tài liệu thay đổi."""

import logging
from functools import lru_cache
from typing import Any

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import model_validator

from app.api.deps import CamelModel, get_cache
from app.ingest.pipeline import Ingestor, IngestReport, build_ingestor
from app.security import require_service_key

log = logging.getLogger(__name__)

router = APIRouter(prefix="/ingest", tags=["ingest"], dependencies=[Depends(require_service_key)])


@lru_cache
def get_ingestor() -> Ingestor:
    return build_ingestor()  # lru_cache: chỉ tạo một lần, vì model rất nặng


class SyncRequest(CamelModel):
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
    """Dữ liệu đổi thì xóa hết câu trả lời đã lưu, vì cache không ghi câu nào lấy từ tài liệu nào."""
    if cache is None:
        return
    try:
        await cache.clear()
    except Exception as error:  # noqa: BLE001
        log.warning("answer cache clear failed: %s", error)


@router.post("/full", status_code=status.HTTP_202_ACCEPTED)
def ingest_full(background: BackgroundTasks, ingestor: Ingestor = Depends(get_ingestor), cache: Any = Depends(get_cache)) -> dict[str, str]:
    background.add_task(ingestor.ingest_all)
    background.add_task(_clear_cache, cache)  # chạy sau khi ingest_all xong
    return {"status": "started"}


@router.post("/sync")
def ingest_sync(
    body: SyncRequest, background: BackgroundTasks, ingestor: Ingestor = Depends(get_ingestor), cache: Any = Depends(get_cache)
) -> IngestReport:
    try:
        report = ingestor.sync(homestay_id=body.homestay_id, doc_ids=body.doc_ids, deleted=body.deleted)
    except httpx.HTTPError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="backend_unavailable") from error
    background.add_task(_clear_cache, cache)
    return report
