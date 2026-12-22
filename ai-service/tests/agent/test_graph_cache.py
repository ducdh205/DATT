import httpx
import respx
from langchain_core.messages import AIMessage, HumanMessage

from app.agent.router import RouteDecision
from app.cache import InMemorySemanticCache
from app.ingest.embeddings import HashEmbedder
from app.rag.models import RewrittenQuery
from tests.agent.graph_helpers import API, call, cfg, chunk, make


class SpyCache(InMemorySemanticCache):
    def __init__(self):
        super().__init__(HashEmbedder())
        self.gets: list[str] = []
        self.puts: list[str] = []

    async def get(self, query):
        self.gets.append(query)
        return await super().get(query)

    async def put(self, query, value):
        self.puts.append(query)
        await super().put(query, value)


def _knowledge_turn() -> list:
    return [RouteDecision(intent="knowledge"), RewrittenQuery(query="chính sách hủy của homestay Mây")]


async def test_second_identical_knowledge_question_is_served_from_cache():
    cache = SpyCache()
    h = make(main=[AIMessage("Hủy trước 1 ngày được hoàn tiền [1].")], fast=_knowledge_turn() + _knowledge_turn(), chunks=[chunk("faq:1")], cache=cache)
    first = await h.graph.ainvoke({"messages": [HumanMessage("chính sách hủy?")]}, cfg("c1"))
    assert "cached" not in first["flags"] and cache.puts == ["chính sách hủy của homestay Mây"]

    second = await h.graph.ainvoke({"messages": [HumanMessage("cho hỏi chính sách hủy")]}, cfg("c2"))
    assert "cached" in second["flags"]
    assert second["messages"][-1].content == "Hủy trước 1 ngày được hoàn tiền [1]."
    assert [s.doc_id for s in second["sources"]] == ["faq:1"]
    assert len(h.main.calls) == 1 and len(h.retriever.calls) == 1


async def test_no_source_answer_is_not_cached():
    cache = SpyCache()
    h = make(fast=_knowledge_turn(), chunks=[], cache=cache)
    await h.graph.ainvoke({"messages": [HumanMessage("chính sách hủy?")]}, cfg("c3"))
    assert cache.puts == []


@respx.mock
async def test_action_branch_never_touches_cache():
    respx.get(f"{API}/rooms/search").mock(return_value=httpx.Response(200, json={"data": []}))
    cache = SpyCache()
    h = make(fast=[RouteDecision(intent="action")], main=[call("search_rooms", {}, "s1"), AIMessage("Không có phòng.")], cache=cache)
    await h.graph.ainvoke({"messages": [HumanMessage("tìm phòng")]}, cfg("c4"))
    assert cache.gets == [] and cache.puts == []


async def test_cache_failure_falls_back_to_retrieval():
    class Broken(SpyCache):
        async def get(self, query):
            raise ConnectionError("redis down")

        async def put(self, query, value):
            raise ConnectionError("redis down")

    h = make(main=[AIMessage("Có [1].")], fast=_knowledge_turn(), chunks=[chunk("faq:1")], cache=Broken())
    out = await h.graph.ainvoke({"messages": [HumanMessage("chính sách hủy?")]}, cfg("c5"))
    assert out["messages"][-1].content == "Có [1]." and len(h.retriever.calls) == 1


async def test_cached_answer_keeps_a_price_its_documents_support():
    text = "Phụ thu trẻ em là 100.000đ mỗi đêm [1]."
    h = make(main=[AIMessage(text)], fast=_knowledge_turn() * 2, chunks=[chunk("faq:1", "Phụ thu trẻ em: 100.000đ mỗi đêm.")], cache=SpyCache())
    for thread in ("p1", "p2"):
        out = await h.graph.ainvoke({"messages": [HumanMessage("phụ thu trẻ em?")]}, cfg(thread))
        assert out["messages"][-1].content == text
    assert out["flags"] == ["cached"]


async def test_answer_with_an_unsupported_price_is_not_cached():
    cache = SpyCache()
    h = make(main=[AIMessage("Phụ thu là 999.000đ [1].")], fast=_knowledge_turn(), chunks=[chunk("faq:1", "Có phụ thu trẻ em.")], cache=cache)
    out = await h.graph.ainvoke({"messages": [HumanMessage("phụ thu trẻ em?")]}, cfg("p3"))
    assert "unverified_price" in out["flags"]
    assert cache.puts == []
