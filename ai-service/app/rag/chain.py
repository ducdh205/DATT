"""The standalone LCEL RAG chain (week 18) — also what the evaluation scripts run with components toggled."""

from typing import Any

from langchain_core.language_models import BaseChatModel
from langchain_core.runnables import Runnable, RunnableLambda

from app.rag.answer import generate_answer, sources_from
from app.rag.models import RetrievedChunk, RewrittenQuery, SearchFilters
from app.rag.reranker import Reranker
from app.rag.retriever import HybridRetriever
from app.rag.rewrite import rewrite_query

RETRIEVE_K = 20
RERANK_TOP_N = 5


def build_rag_chain(
    retriever: HybridRetriever,
    reranker: Reranker,
    fast_llm: BaseChatModel,
    main_llm: BaseChatModel,
    *,
    use_sparse: bool = True,
    use_rerank: bool = True,
    use_rewrite: bool = True,
) -> Runnable:
    """{"question", "history"} → {"answer", "sources", "contexts", "retrieved_doc_ids"}."""

    def rewrite(x: dict[str, Any]) -> dict[str, Any]:
        history = x.get("history") or []
        q = rewrite_query(fast_llm, history, x["question"]) if use_rewrite else RewrittenQuery(query=x["question"])
        return {**x, "history": history, "rewritten": q}

    def retrieve(x: dict[str, Any]) -> dict[str, Any]:
        q: RewrittenQuery = x["rewritten"]
        filters = SearchFilters(province=q.province, homestay_id=q.homestay_id)
        found = retriever.search(q.query, filters, k=RETRIEVE_K, use_sparse=use_sparse)
        top = reranker.rerank(q.query, found, top_n=RERANK_TOP_N) if use_rerank else found[:RERANK_TOP_N]
        return {**x, "chunks": top}

    def answer(x: dict[str, Any]) -> dict[str, Any]:
        chunks: list[RetrievedChunk] = x["chunks"]
        msg = generate_answer(main_llm, x["question"], chunks, x["history"])
        return {
            "answer": str(msg.content),
            "sources": sources_from(chunks),
            "contexts": [c.text for c in chunks],
            "retrieved_doc_ids": [c.doc_id for c in chunks],
        }

    return (RunnableLambda(rewrite) | RunnableLambda(retrieve) | RunnableLambda(answer)).with_config(run_name="rag_chain")
