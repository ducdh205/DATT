"""Nhánh hỏi đáp dạng một chuỗi độc lập, không cần graph. Các script trong eval/ dùng nó để đo chất lượng,
bật tắt từng thành phần (BM25, rerank, viết lại câu hỏi) để so sánh."""

from typing import Any

from langchain_core.language_models import BaseChatModel
from langchain_core.runnables import Runnable, RunnableLambda

from app.rag.answer import generate_answer, sources_from
from app.rag.models import RewrittenQuery, SearchFilters
from app.rag.reranker import RERANK_TOP_N, Reranker
from app.rag.retriever import RETRIEVE_K, HybridRetriever
from app.rag.rewrite import rewrite_query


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
    """Vào: {"question", "history"}. Ra: {"answer", "sources", "contexts", "retrieved_doc_ids"}."""

    def run(inputs: dict[str, Any]) -> dict[str, Any]:
        question = inputs["question"]
        history = inputs.get("history") or []

        # 1. Viết lại câu hỏi
        rewritten = RewrittenQuery(query=question)
        if use_rewrite:
            rewritten = rewrite_query(fast_llm, history, question)

        # 2. Tìm tài liệu
        filters = SearchFilters(province=rewritten.province, homestay_id=rewritten.homestay_id)
        chunks = retriever.search(rewritten.query, filters, k=RETRIEVE_K, use_sparse=use_sparse)
        if use_rerank:
            chunks = reranker.rerank(rewritten.query, chunks, top_n=RERANK_TOP_N)
        else:
            chunks = chunks[:RERANK_TOP_N]

        # 3. Trả lời
        reply = generate_answer(main_llm, question, chunks, history)
        return {
            "answer": str(reply.content),
            "sources": sources_from(chunks),
            "contexts": [chunk.text for chunk in chunks],
            "retrieved_doc_ids": [chunk.doc_id for chunk in chunks],
        }

    return RunnableLambda(run).with_config(run_name="rag_chain")
