"""A deterministic streaming chat model for load tests: MAIN_MODEL / FAST_MODEL = "fake-stream:<ms per token>".

It behaves just enough like a real provider for the whole graph to run without an API key:
- streams a fixed Vietnamese answer token by token, sleeping <ms> before each token;
- when search_rooms is bound and the user asks about rooms, it first calls search_rooms (a real backend read);
- with_structured_output() fills the router / rewrite / memory schemas from keywords in the last user message.
"""

from __future__ import annotations

import asyncio
import json
import time
import uuid
from collections.abc import AsyncIterator, Iterator, Sequence
from typing import Any

from langchain_core.callbacks import AsyncCallbackManagerForLLMRun, CallbackManagerForLLMRun
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk, BaseMessage, HumanMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult
from langchain_core.runnables import Runnable, RunnableLambda
from langchain_core.utils.function_calling import convert_to_openai_tool
from pydantic import BaseModel

from app.ingest.textnorm import CANONICAL_PROVINCES, fold

FAKE_STREAM_PREFIX = "fake-stream:"
ANSWER = (
    "Mình đã xem qua thông tin cho bạn. Hiện có một vài lựa chọn phù hợp với yêu cầu, "
    "bạn có thể xem chi tiết từng phòng ở danh sách bên dưới. Nếu cần, mình kiểm tra phòng trống "
    "theo ngày cụ thể hoặc giải thích chính sách hủy giúp bạn nhé."
)
ACTION_WORDS = ("phong", "dat", "don", "gia", "trong", "booking")


def _tokens(text: str) -> list[str]:
    words = text.split(" ")
    return [w if i == 0 else " " + w for i, w in enumerate(words)]


def _text_of(value: Any) -> str:
    if isinstance(value, str):
        return value
    if isinstance(value, BaseMessage):
        return value.content if isinstance(value.content, str) else ""
    if isinstance(value, Sequence):
        humans = [m for m in value if isinstance(m, HumanMessage)]
        return _text_of(humans[-1]) if humans else ""
    return str(value)


def _words(text: str) -> set[str]:
    return {fold(w) for w in text.split()}


def _province_in(text: str) -> str | None:
    key = fold(text)
    return next((p for p in CANONICAL_PROVINCES if fold(p) in key), None)


def _fake_structured(schema: type[BaseModel], text: str) -> BaseModel:
    fields = schema.model_fields
    data: dict[str, Any] = {}
    if "intent" in fields:
        data["intent"] = "action" if _words(text) & set(ACTION_WORDS) else "knowledge"
    if "query" in fields:
        data["query"] = text
    if "province" in fields:
        data["province"] = _province_in(text)
    try:
        return schema.model_validate(data)
    except Exception:  # noqa: BLE001 — a schema this fake does not know: best-effort instance
        return schema.model_construct(**data)


class FakeStreamChatModel(BaseChatModel):
    delay_ms: int = 5
    tool_names: list[str] = []

    @property
    def _llm_type(self) -> str:
        return "fake-stream"

    def bind_tools(self, tools: Sequence[Any], **kwargs: Any) -> Runnable:  # type: ignore[override]
        names = [convert_to_openai_tool(t)["function"]["name"] for t in tools]
        return self.model_copy(update={"tool_names": names})

    def with_structured_output(self, schema: Any, **kwargs: Any) -> Runnable:  # type: ignore[override]
        return RunnableLambda(lambda inp: _fake_structured(schema, _text_of(inp)))

    def _tool_call(self, messages: list[BaseMessage]) -> dict | None:
        """search_rooms once per user turn, when it is bound and the user talks about rooms."""
        if "search_rooms" not in self.tool_names or not messages:
            return None
        last_human = max((i for i, m in enumerate(messages) if isinstance(m, HumanMessage)), default=-1)
        if last_human < 0 or any(isinstance(m, ToolMessage) for m in messages[last_human:]):
            return None
        text = _text_of(messages[last_human])
        if "phong" not in _words(text):
            return None
        args = {"province": p} if (p := _province_in(text)) else {}
        return {"name": "search_rooms", "args": args, "id": f"call_{uuid.uuid4().hex[:12]}", "type": "tool_call"}

    def _generate(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: CallbackManagerForLLMRun | None = None, **kwargs: Any) -> ChatResult:
        call = self._tool_call(messages)
        if call:
            return _tool_call_result(call)
        time.sleep(self.delay_ms * len(_tokens(ANSWER)) / 1000)
        return _answer_result()

    def _stream(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: CallbackManagerForLLMRun | None = None, **kwargs: Any) -> Iterator[ChatGenerationChunk]:
        call = self._tool_call(messages)
        if call:
            yield _tool_call_chunk(call)
            return
        for tok in _tokens(ANSWER):
            time.sleep(self.delay_ms / 1000)
            chunk = _token_chunk(tok)
            if run_manager:
                run_manager.on_llm_new_token(tok, chunk=chunk)
            yield chunk

    async def _astream(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: AsyncCallbackManagerForLLMRun | None = None, **kwargs: Any) -> AsyncIterator[ChatGenerationChunk]:
        call = self._tool_call(messages)
        if call:
            yield _tool_call_chunk(call)
            return
        for tok in _tokens(ANSWER):
            await asyncio.sleep(self.delay_ms / 1000)
            chunk = _token_chunk(tok)
            if run_manager:
                await run_manager.on_llm_new_token(tok, chunk=chunk)
            yield chunk

    async def _agenerate(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: AsyncCallbackManagerForLLMRun | None = None, **kwargs: Any) -> ChatResult:
        call = self._tool_call(messages)
        if call:
            return _tool_call_result(call)
        await asyncio.sleep(self.delay_ms * len(_tokens(ANSWER)) / 1000)
        return _answer_result()


def _answer_result() -> ChatResult:
    return ChatResult(generations=[ChatGeneration(message=AIMessage(content=ANSWER))])


def _token_chunk(tok: str) -> ChatGenerationChunk:
    return ChatGenerationChunk(message=AIMessageChunk(content=tok))


def _tool_call_result(call: dict) -> ChatResult:
    return ChatResult(generations=[ChatGeneration(message=AIMessage(content="", tool_calls=[call]))])


def _tool_call_chunk(call: dict) -> ChatGenerationChunk:
    tool_chunk = {"name": call["name"], "args": json.dumps(call["args"], ensure_ascii=False), "id": call["id"], "index": 0, "type": "tool_call_chunk"}
    return ChatGenerationChunk(message=AIMessageChunk(content="", tool_call_chunks=[tool_chunk]))
