"""Graph state. Never holds the user's JWT: that travels only in config["configurable"]["token"]."""

from typing import Annotated, Any, TypedDict, TypeVar

from langchain_core.messages import AnyMessage
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from langgraph.graph.message import add_messages
from pydantic import BaseModel

from app.agent.guardrails import InputCheck
from app.rag.answer import Source
from app.rag.models import RetrievedChunk, RewrittenQuery

M = TypeVar("M", bound=BaseModel)


class AgentState(TypedDict, total=False):
    messages: Annotated[list[AnyMessage], add_messages]
    intent: str | None
    guard: InputCheck | None
    rewritten: RewrittenQuery | None
    retrieved: list[RetrievedChunk]
    sources: list[Source]
    tool_rounds: int
    approvals: dict[str, bool]  # tool_call_id → approved
    profile: dict
    flags: list[str]


# Our pydantic types stored in checkpoints; everything else deserialised must be on langgraph's safe list.
STATE_MSGPACK_TYPES = [
    ("app.agent.guardrails", "InputCheck"),
    ("app.rag.models", "RewrittenQuery"),
    ("app.rag.models", "RetrievedChunk"),
    ("app.rag.answer", "Source"),
]


def as_model(value: Any, cls: type[M]) -> M | None:
    """State value → model. Redis checkpoints restore our pydantic values as plain dicts or as langchain
    constructor dicts ({"lc": 1, "type": "constructor", "id": [...], "kwargs": {...}}); in-memory ones keep the object."""
    if value is None or isinstance(value, cls):
        return value
    if isinstance(value, dict):
        data = value["kwargs"] if value.get("type") == "constructor" and isinstance(value.get("kwargs"), dict) else value
        return cls.model_validate(data)
    raise TypeError(f"cannot read {type(value).__name__} as {cls.__name__}")


def as_models(values: Any, cls: type[M]) -> list[M]:
    return [m for m in (as_model(v, cls) for v in values or []) if m is not None]


def make_serde() -> JsonPlusSerializer:
    return JsonPlusSerializer(allowed_msgpack_modules=STATE_MSGPACK_TYPES)
