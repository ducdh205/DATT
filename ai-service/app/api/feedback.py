"""Nhận đánh giá 👍/👎 của người dùng và chuyển sang backend để lưu."""

from typing import Any, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import Field

from app.api.deps import CamelModel, get_http

router = APIRouter(tags=["chat"])


class FeedbackRequest(CamelModel):
    log_id: int = Field(gt=0)
    rating: Literal[1, -1]


@router.post("/feedback")
async def feedback(body: FeedbackRequest, http: Any = Depends(get_http)) -> dict:
    if http is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="backend_unavailable")
    try:
        response = await http.patch(f"/internal/chat-logs/{body.log_id}/feedback", json={"feedback": body.rating})
    except httpx.HTTPError as error:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail="backend_unavailable") from error
    if response.status_code == 404:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="log_not_found")
    if response.status_code >= 300:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail="backend_error")
    return {"ok": True}
