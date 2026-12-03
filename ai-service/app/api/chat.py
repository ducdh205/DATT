"""Chat endpoints: POST /chat and POST /chat/resume stream SSE; GET /threads/{id} restores a conversation."""

import json
import uuid
from collections.abc import AsyncIterator
from typing import Any

from fastapi import APIRouter, Depends
from langchain_core.messages import AIMessage, HumanMessage
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel
from sse_starlette.sse import EventSourceResponse

from app.agent.hitl import get_pending_confirm, resume_input
from app.agent.nodes import chat_config
from app.api.auth import Principal, current_principal, thread_key
from app.api.deps import get_graph, get_http
from app.api.stream import confirm_payload, stream_run
from app.chatlog import RunStats, post_chat_log

router = APIRouter(tags=["chat"])

THREAD_ID = r"^[A-Za-z0-9_-]{1,100}$"
MAX_AUTO_REJECTS = 3  # a rejected action could, in theory, make the agent ask again


class _Camel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class ChatRequest(_Camel):
    thread_id: str | None = Field(default=None, pattern=THREAD_ID)
    message: str = Field(min_length=1, max_length=2000)


class ResumeRequest(_Camel):
    thread_id: str = Field(pattern=THREAD_ID)
    approved: bool


def _config(p: Principal, thread_id: str) -> dict:
    return chat_config(thread_key(p, thread_id), p.token, p.role, p.user_id)


def _sse(events: AsyncIterator[dict]) -> EventSourceResponse:
    async def gen():
        async for e in events:
            yield {"event": e["event"], "data": json.dumps(e["data"], ensure_ascii=False)}

    return EventSourceResponse(gen(), headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache"})


async def _reject_pending(graph: Any, config: dict) -> AsyncIterator[dict]:
    """The user typed instead of clicking: reject whatever is waiting; only the cancelled tool_end events go out."""
    for _ in range(MAX_AUTO_REJECTS):
        if await get_pending_confirm(graph, config) is None:
            return
        async for e in stream_run(graph, resume_input(False), config, emit_done=False):
            if e["event"] == "tool_end":
                yield e


def _logger(http: Any, p: Principal, key: str, user_message: str):
    async def on_finish(stats: RunStats, answer: str) -> int | None:
        return await post_chat_log(http, key, p.user_id, p.role, user_message, answer, stats)

    return on_finish


@router.post("/chat")
async def chat(
    body: ChatRequest, p: Principal = Depends(current_principal), graph: Any = Depends(get_graph), http: Any = Depends(get_http)
) -> EventSourceResponse:
    thread_id = body.thread_id or uuid.uuid4().hex
    config = _config(p, thread_id)
    on_finish = _logger(http, p, thread_key(p, thread_id), body.message)

    async def events() -> AsyncIterator[dict]:
        async for e in _reject_pending(graph, config):
            yield e
        async for e in stream_run(graph, {"messages": [HumanMessage(body.message)]}, config, thread_id=thread_id, on_finish=on_finish):
            yield e

    return _sse(events())


@router.post("/chat/resume")
async def chat_resume(
    body: ResumeRequest, p: Principal = Depends(current_principal), graph: Any = Depends(get_graph), http: Any = Depends(get_http)
) -> EventSourceResponse:
    config = _config(p, body.thread_id)
    note = "(xác nhận thao tác)" if body.approved else "(từ chối thao tác)"
    on_finish = _logger(http, p, thread_key(p, body.thread_id), note)

    async def events() -> AsyncIterator[dict]:
        if await get_pending_confirm(graph, config) is None:
            yield {"event": "error", "data": {"code": "NO_PENDING", "message": "Không có thao tác nào đang chờ xác nhận."}}
            yield {"event": "done", "data": {"threadId": body.thread_id, "logId": None}}
            return
        async for e in stream_run(graph, resume_input(body.approved), config, thread_id=body.thread_id, on_finish=on_finish):
            yield e

    return _sse(events())


@router.get("/threads/{thread_id}")
async def get_thread(thread_id: str, p: Principal = Depends(current_principal), graph: Any = Depends(get_graph)) -> dict:
    """Only the caller's own thread is ever read: the checkpoint key embeds the caller's identity."""
    empty = {"messages": [], "pendingConfirm": None}
    if not _valid_thread_id(thread_id):
        return empty
    config = _config(p, thread_id)
    snapshot = await graph.aget_state(config)
    msgs = (snapshot.values or {}).get("messages", []) if snapshot else []
    out = []
    for m in msgs:
        if isinstance(m, HumanMessage):
            out.append({"role": "user", "content": str(m.content)})
        elif isinstance(m, AIMessage) and m.content and not m.tool_calls:
            out.append({"role": "assistant", "content": str(m.content)})
    pending = await get_pending_confirm(graph, config)
    return {"messages": out, "pendingConfirm": confirm_payload(pending.model_dump()) if pending else None}


def _valid_thread_id(thread_id: str) -> bool:
    import re

    return re.match(THREAD_ID, thread_id) is not None
