"""A client that goes away must stop its graph run.

sse_starlette cancels the response through an anyio cancel scope; LangGraph does not pass that on to the node
that is running, so before the fix an abandoned chat kept going (k6: abandoned reranks queued for minutes)."""

import asyncio
import time
from typing import TypedDict

import anyio
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph

from app.api.stream import stream_run
from app.inference import run_model


class _S(TypedDict):
    n: int


def _graph(ran: list[str]):
    async def search(s: _S) -> dict:
        await run_model(ran.append, "search")
        return {"n": s["n"] + 1}

    async def rerank(s: _S) -> dict:
        await run_model(ran.append, "rerank")
        return {"n": s["n"] + 1}

    g = StateGraph(_S)
    g.add_node("search", search)
    g.add_node("rerank", rerank)
    g.add_edge(START, "search")
    g.add_edge("search", "rerank")
    g.add_edge("rerank", END)
    return g.compile(checkpointer=MemorySaver())


def test_cancel_scope_on_the_consumer_stops_the_graph_run():
    ran: list[str] = []
    graph = _graph(ran)

    async def consume():
        async for _ in stream_run(graph, {"n": 0}, {"configurable": {"thread_id": "t"}}, emit_done=False):
            pass

    async def main():
        blocker = asyncio.ensure_future(run_model(time.sleep, 0.6))  # model worker busy: the graph's first call queues
        async with anyio.create_task_group() as tg:
            tg.start_soon(consume)
            await asyncio.sleep(0.2)
            tg.cancel_scope.cancel()  # what sse_starlette does when the client disconnects
        await blocker
        await asyncio.sleep(0.5)

    asyncio.run(main())
    assert ran == []


def test_a_normal_run_still_completes_and_errors_still_end_with_an_error_event():
    ran: list[str] = []

    async def collect(graph):
        return [e async for e in stream_run(graph, {"n": 0}, {"configurable": {"thread_id": "t2"}})]

    events = asyncio.run(collect(_graph(ran)))
    assert ran == ["search", "rerank"] and events[-1]["event"] == "done"

    async def boom(s: _S) -> dict:
        raise RuntimeError("provider down")

    g = StateGraph(_S)
    g.add_node("boom", boom)
    g.add_edge(START, "boom")
    g.add_edge("boom", END)
    events = asyncio.run(collect(g.compile(checkpointer=MemorySaver())))
    assert [e["event"] for e in events][-2:] == ["error", "done"]
