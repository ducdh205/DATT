"""Needs Redis Stack running (bash infra/local/start.sh). Run: uv run pytest -m integration -v"""

import uuid

import pytest
from langchain_core.messages import HumanMessage

from app.agent.graph import GraphDeps, build_graph
from app.agent.nodes import OUT_OF_SCOPE_REPLY, chat_config
from app.agent.persistence import close_persistence, make_checkpointer, make_store
from app.agent.router import RouteDecision
from app.config import get_settings
from app.rag.reranker import IdentityReranker
from tests.fakes import FakeRetriever, ScriptedChatModel

pytestmark = pytest.mark.integration


async def _graph(fast_responses):
    url = get_settings().redis_url
    cp, st = await make_checkpointer(url), await make_store(url)
    deps = GraphDeps(
        main_llm=ScriptedChatModel(),
        fast_llm=ScriptedChatModel(responses=list(fast_responses)),
        retriever=FakeRetriever(),
        reranker=IdentityReranker(),
        backend_url="http://backend",
    )
    return build_graph(deps, cp, st), cp, st


async def test_thread_survives_graph_restart_and_token_is_not_stored():
    config = chat_config(f"it-{uuid.uuid4()}", token="eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOjd9.sig", role="guest")
    g1, cp1, st1 = await _graph([RouteDecision(intent="out_of_scope")])
    await g1.ainvoke({"messages": [HumanMessage("làm thơ giúp tôi")]}, config)
    await close_persistence(cp1, st1)

    g2, cp2, st2 = await _graph([])  # "restart": brand-new saver, store and graph
    try:
        snap = await g2.aget_state(config)
        contents = [m.content for m in snap.values["messages"]]
        assert contents == ["làm thơ giúp tôi", OUT_OF_SCOPE_REPLY]
        tup = await cp2.aget_tuple(config)
        assert "eyJ" not in str(tup)
    finally:
        await close_persistence(cp2, st2)


async def test_store_roundtrip():
    from app.agent.memory import UserProfile, load_profile, save_profile

    st = await make_store(get_settings().redis_url)
    uid = int(uuid.uuid4().int % 1_000_000_000) + 1000
    try:
        await save_profile(st, uid, UserProfile(preferred_provinces=["Hội An"]))
        await save_profile(st, uid * 10 + 1, UserProfile(preferred_provinces=["Sa Pa"]))  # namespace with uid as prefix
        assert (await load_profile(st, uid)).preferred_provinces == ["Hội An"]
        assert (await load_profile(st, uid * 10 + 1)).preferred_provinces == ["Sa Pa"]
        assert (await load_profile(st, uid * 10 + 2)).preferred_provinces == []
    finally:
        for u in (uid, uid * 10 + 1):
            await st.adelete(("profiles", str(u)), "profile")
        await close_persistence(st)
