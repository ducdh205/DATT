"""API chat: /chat gửi tin nhắn, /chat/resume trả lời thẻ xác nhận, /threads/{id} mở lại cuộc trò chuyện.

Hai API đầu trả kết quả dạng SSE: server gửi dần từng sự kiện trên cùng một kết nối.
"""

import json
import re
import uuid
from collections.abc import AsyncIterator
from typing import Any

from fastapi import APIRouter, Depends
from langchain_core.messages import HumanMessage
from pydantic import Field
from sse_starlette.sse import EventSourceResponse

from app.agent.context import chat_config
from app.agent.hitl import get_pending_confirm, resume_input
from app.agent.messages import dialogue
from app.api.auth import Principal, current_principal, thread_key
from app.api.deps import CamelModel, get_graph, get_http
from app.api.events import Event, confirm_payload, make_event
from app.api.stream import stream_run
from app.chatlog import RunStats, post_chat_log

router = APIRouter(tags=["chat"])

THREAD_ID = r"^[A-Za-z0-9_-]{1,100}$"
MAX_AUTO_REJECTS = 3  # sau khi bị từ chối, trợ lý có thể lại xin xác nhận: chỉ tự từ chối tối đa 3 lần


class ChatRequest(CamelModel):
    thread_id: str | None = Field(default=None, pattern=THREAD_ID)
    message: str = Field(min_length=1, max_length=2000)


class ResumeRequest(CamelModel):
    thread_id: str = Field(pattern=THREAD_ID)
    approved: bool


def _config(user: Principal, thread_id: str) -> dict:
    return chat_config(thread_key(user, thread_id), user.token, user.role, user.user_id)


def _sse(events: AsyncIterator[Event]) -> EventSourceResponse:
    async def lines():
        async for event in events:
            yield {"event": event["event"], "data": json.dumps(event["data"], ensure_ascii=False)}

    # X-Accel-Buffering: nginx phải chuyển ngay từng sự kiện, không gom lại.
    return EventSourceResponse(lines(), headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache"})


async def _reject_pending(graph: Any, config: dict) -> AsyncIterator[Event]:
    """Đang có thẻ xác nhận mà người dùng lại gõ tin mới thì coi như họ từ chối thao tác đó."""
    for _ in range(MAX_AUTO_REJECTS):
        if await get_pending_confirm(graph, config) is None:
            return
        async for event in stream_run(graph, resume_input(False), config, emit_done=False):
            if event["event"] == "tool_end":
                yield event


def _chat_logger(http: Any, user: Principal, thread_id: str, user_message: str):
    """Tạo hàm on_finish cho stream_run: lưu lượt chat vào MySQL qua backend."""

    async def on_finish(stats: RunStats, answer: str) -> int | None:
        return await post_chat_log(http, thread_key(user, thread_id), user.user_id, user.role, user_message, answer, stats)

    return on_finish


@router.post("/chat")
async def chat(
    body: ChatRequest, user: Principal = Depends(current_principal), graph: Any = Depends(get_graph), http: Any = Depends(get_http)
) -> EventSourceResponse:
    thread_id = body.thread_id or uuid.uuid4().hex
    config = _config(user, thread_id)
    on_finish = _chat_logger(http, user, thread_id, body.message)

    async def events() -> AsyncIterator[Event]:
        async for event in _reject_pending(graph, config):
            yield event
        graph_input = {"messages": [HumanMessage(body.message)]}
        async for event in stream_run(graph, graph_input, config, thread_id=thread_id, on_finish=on_finish):
            yield event

    return _sse(events())


@router.post("/chat/resume")
async def chat_resume(
    body: ResumeRequest, user: Principal = Depends(current_principal), graph: Any = Depends(get_graph), http: Any = Depends(get_http)
) -> EventSourceResponse:
    config = _config(user, body.thread_id)
    note = "(xác nhận thao tác)" if body.approved else "(từ chối thao tác)"
    on_finish = _chat_logger(http, user, body.thread_id, note)

    async def events() -> AsyncIterator[Event]:
        if await get_pending_confirm(graph, config) is None:
            yield make_event("error", {"code": "NO_PENDING", "message": "Không có thao tác nào đang chờ xác nhận."})
            yield make_event("done", {"threadId": body.thread_id, "logId": None})
            return
        async for event in stream_run(graph, resume_input(body.approved), config, thread_id=body.thread_id, on_finish=on_finish):
            yield event

    return _sse(events())


@router.get("/threads/{thread_id}")
async def get_thread(thread_id: str, user: Principal = Depends(current_principal), graph: Any = Depends(get_graph)) -> dict:
    """Chỉ đọc được cuộc trò chuyện của chính mình, vì thread_key có gắn id người dùng."""
    if not re.match(THREAD_ID, thread_id):
        return {"messages": [], "pendingConfirm": None}
    config = _config(user, thread_id)
    snapshot = await graph.aget_state(config)
    saved_messages = (snapshot.values or {}).get("messages", []) if snapshot else []
    messages = [
        {"role": "user" if isinstance(message, HumanMessage) else "assistant", "content": message.content}
        for message in dialogue(saved_messages)
    ]
    pending = await get_pending_confirm(graph, config)
    return {"messages": messages, "pendingConfirm": confirm_payload(pending.model_dump()) if pending else None}
