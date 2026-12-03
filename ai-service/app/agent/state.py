"""Graph state. Never holds the user's JWT: that travels only in config["configurable"]["token"]."""

from typing import Annotated, TypedDict

from langchain_core.messages import AnyMessage
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from langgraph.graph.message import add_messages

from app.agent.guardrails import InputCheck
from app.rag.answer import Source
from app.rag.models import RetrievedChunk, RewrittenQuery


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


def make_serde() -> JsonPlusSerializer:
    return JsonPlusSerializer(allowed_msgpack_modules=STATE_MSGPACK_TYPES)
