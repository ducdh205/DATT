"""Scripted chat model shared by the rag/agent tests: each call returns the next scripted response."""

from typing import Any

from langchain_core.callbacks import CallbackManagerForLLMRun
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.runnables import RunnableLambda
from pydantic import BaseModel, Field


class ScriptedChatModel(BaseChatModel):
    """`responses` are consumed in order by invoke / structured-output calls alike.

    An AIMessage is returned as the chat reply, a BaseModel by `with_structured_output`, an Exception is raised.
    Every call's input messages are recorded in `calls`. Running out of responses raises AssertionError.
    """

    responses: list[Any] = Field(default_factory=list)
    calls: list[list[BaseMessage]] = Field(default_factory=list)

    @property
    def _llm_type(self) -> str:
        return "scripted"

    def _next(self, messages: list[BaseMessage]) -> Any:
        self.calls.append(list(messages))
        if not self.responses:
            raise AssertionError("ScriptedChatModel: no scripted response left")
        r = self.responses.pop(0)
        if isinstance(r, Exception):
            raise r
        return r

    def _generate(self, messages: list[BaseMessage], stop: list[str] | None = None, run_manager: CallbackManagerForLLMRun | None = None, **kwargs: Any) -> ChatResult:
        r = self._next(messages)
        if not isinstance(r, AIMessage):
            raise AssertionError(f"ScriptedChatModel: expected AIMessage for a chat call, got {type(r).__name__}")
        return ChatResult(generations=[ChatGeneration(message=r)])

    def bind_tools(self, tools: Any, **kwargs: Any) -> "ScriptedChatModel":  # type: ignore[override]
        return self

    def with_structured_output(self, schema: Any, **kwargs: Any) -> RunnableLambda:  # type: ignore[override]
        def run(value: Any) -> Any:
            messages = value.to_messages() if hasattr(value, "to_messages") else value
            r = self._next(messages if isinstance(messages, list) else [messages])
            if isinstance(schema, type) and issubclass(schema, BaseModel) and not isinstance(r, schema):
                raise AssertionError(f"ScriptedChatModel: expected {schema.__name__}, got {type(r).__name__}")
            return r

        return RunnableLambda(run)


class FakeRetriever:
    """HybridRetriever stand-in: returns the given chunks for any query and records each call."""

    def __init__(self, chunks: list[Any] | None = None):
        self.chunks = list(chunks or [])
        self.calls: list[dict[str, Any]] = []

    def search(self, query: str, filters: Any = None, k: int = 20, use_sparse: bool = True) -> list[Any]:
        self.calls.append({"query": query, "filters": filters, "k": k, "use_sparse": use_sparse})
        return list(self.chunks)
