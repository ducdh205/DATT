"""👍/👎 on an assistant answer, forwarded to the backend chat log (service key)."""

from typing import Any, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from app.api.deps import get_http

router = APIRouter(tags=["chat"])


class FeedbackRequest(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    log_id: int = Field(gt=0)
    rating: Literal[1, -1]


@router.post("/feedback")
async def feedback(body: FeedbackRequest, http: Any = Depends(get_http)) -> dict:
    if http is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="backend_unavailable")
    try:
        r = await http.patch(f"/internal/chat-logs/{body.log_id}/feedback", json={"feedback": body.rating})
    except httpx.HTTPError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail="backend_unavailable") from e
    if r.status_code == 404:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="log_not_found")
    if r.status_code >= 300:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail="backend_error")
    return {"ok": True}
