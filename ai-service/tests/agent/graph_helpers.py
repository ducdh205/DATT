"""Builds a test graph with scripted models, in-memory checkpointer/store and a fake retriever."""

from dataclasses import dataclass
from typing import Any

from langchain_core.messages import AIMessage
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.store.memory import InMemoryStore

from app.agent.context import chat_config
from app.agent.graph import GraphDeps, build_graph
from app.agent.state import make_serde
from app.rag.models import RetrievedChunk
from app.rag.reranker import IdentityReranker
from tests.fakes import FakeRetriever, ScriptedChatModel

BACKEND = "http://backend"
API = f"{BACKEND}/api/v1"


@dataclass
class Harness:
    graph: Any
    main: ScriptedChatModel
    fast: ScriptedChatModel
    retriever: FakeRetriever
    checkpointer: InMemorySaver
    store: InMemoryStore


def chunk(doc_id: str, text: str = "Homestay có hồ bơi nước ấm.") -> RetrievedChunk:
    return RetrievedChunk(chunk_id=f"{doc_id}#0", doc_id=doc_id, text=text, score=1.0, metadata={"title": f"Tài liệu {doc_id}"})


def make(
    main: list | None = None, fast: list | None = None, chunks: list | None = None, store: InMemoryStore | None = None, cache: Any = None
) -> Harness:
    m, f = ScriptedChatModel(responses=list(main or [])), ScriptedChatModel(responses=list(fast or []))
    r = FakeRetriever(chunks)
    cp, st = InMemorySaver(serde=make_serde()), store or InMemoryStore()
    deps = GraphDeps(main_llm=m, fast_llm=f, retriever=r, reranker=IdentityReranker(), backend_url=BACKEND, cache=cache)
    g = build_graph(deps, cp, st)
    return Harness(g, m, f, r, cp, st)


def cfg(thread: str = "t1", token: str | None = None, role: str | None = None, user_id: int | None = None) -> dict:
    return chat_config(thread, token, role, user_id)


def call(name: str, args: dict, cid: str) -> AIMessage:
    return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": cid, "type": "tool_call"}])
