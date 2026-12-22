from langchain_core.messages import AIMessage, HumanMessage, SystemMessage

from app.prompts import SYS_CANARY
from app.rag.answer import NO_CONTEXT_ANSWER, format_context, generate_answer, sources_from
from app.rag.chain import build_rag_chain
from app.rag.models import RetrievedChunk, RewrittenQuery
from tests.fakes import FakeRetriever, ScriptedChatModel


def _c(doc_id: str, idx: int = 0, homestay_id: int | None = None, text: str = "nội dung") -> RetrievedChunk:
    meta = {"title": f"Tài liệu {doc_id}", "doc_type": "faq"}
    if homestay_id is not None:
        meta["homestay_id"] = homestay_id
    return RetrievedChunk(chunk_id=f"{doc_id}#{idx}", doc_id=doc_id, text=text, score=1.0, metadata=meta)


class SpyReranker:
    def __init__(self):
        self.calls = 0

    def rerank(self, query, chunks, top_n=5):
        self.calls += 1
        return list(reversed(chunks))[:top_n]


def test_sources_dedupe_by_doc_keep_order():
    s = sources_from([_c("homestay:1", 0, 1), _c("faq:2"), _c("homestay:1", 1, 1)])
    assert [x.doc_id for x in s] == ["homestay:1", "faq:2"]
    assert s[0].title == "Tài liệu homestay:1" and s[0].homestay_id == 1 and s[1].homestay_id is None


def test_format_context_numbers_blocks():
    ctx = format_context([_c("a", text="A"), _c("b", text="B")])
    assert ctx.startswith("[1] Tài liệu a\nA") and "[2] Tài liệu b\nB" in ctx


def test_passages_of_one_document_share_its_number_in_the_source_list():
    chunks = [_c("a", 0, text="A1"), _c("a", 1, text="A2"), _c("b", text="B")]
    context = format_context(chunks)
    assert context.startswith("[1] Tài liệu a\nA1") and "[1] Tài liệu a\nA2" in context and "[2] Tài liệu b\nB" in context
    assert [source.doc_id for source in sources_from(chunks)] == ["a", "b"]


def test_no_chunks_returns_fixed_answer_without_calling_llm():
    llm = ScriptedChatModel(responses=[])
    msg = generate_answer(llm, "có hồ bơi không?", [], [])
    assert msg.content == NO_CONTEXT_ANSWER and llm.calls == []


def test_generate_answer_uses_rag_prompt_and_context():
    llm = ScriptedChatModel(responses=[AIMessage("Có hồ bơi [1].")])
    msg = generate_answer(llm, "có hồ bơi không?", [_c("a", text="Có hồ bơi nước ấm")], [HumanMessage("chào")])
    assert msg.content == "Có hồ bơi [1]."
    sent = llm.calls[0]
    assert isinstance(sent[0], SystemMessage) and SYS_CANARY in sent[0].content
    assert "Có hồ bơi nước ấm" in sent[-1].content and "có hồ bơi không?" in sent[-1].content


def test_chain_end_to_end_returns_four_keys():
    retr = FakeRetriever([_c("a", text="A"), _c("b", text="B")])
    fast = ScriptedChatModel(responses=[RewrittenQuery(query="câu độc lập", province="Đà Lạt")])
    main = ScriptedChatModel(responses=[AIMessage("Trả lời [1]")])
    out = build_rag_chain(retr, SpyReranker(), fast, main).invoke({"question": "q", "history": []})
    assert set(out) == {"answer", "sources", "contexts", "retrieved_doc_ids"}
    assert out["answer"] == "Trả lời [1]"
    assert out["retrieved_doc_ids"] == ["b", "a"] and out["contexts"] == ["B", "A"]
    assert retr.calls[0]["query"] == "câu độc lập" and retr.calls[0]["filters"].province == "Đà Lạt"


def test_chain_without_rewrite_never_calls_fast_llm():
    retr = FakeRetriever([_c("a")])
    fast = ScriptedChatModel(responses=[])
    main = ScriptedChatModel(responses=[AIMessage("ok")])
    build_rag_chain(retr, SpyReranker(), fast, main, use_rewrite=False).invoke({"question": "q gốc", "history": []})
    assert fast.calls == [] and retr.calls[0]["query"] == "q gốc"


def test_chain_without_rerank_skips_reranker_and_dense_only_flag():
    retr = FakeRetriever([_c(f"d{i}") for i in range(8)])
    rr = SpyReranker()
    main = ScriptedChatModel(responses=[AIMessage("ok")])
    out = build_rag_chain(retr, rr, ScriptedChatModel(), main, use_rerank=False, use_rewrite=False, use_sparse=False).invoke(
        {"question": "q", "history": []}
    )
    assert rr.calls == 0 and out["retrieved_doc_ids"] == ["d0", "d1", "d2", "d3", "d4"]
    assert retr.calls[0]["use_sparse"] is False
