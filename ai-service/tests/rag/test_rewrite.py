from langchain_core.messages import AIMessage, HumanMessage

from app.rag.models import RewrittenQuery
from app.rag.rewrite import rewrite_query
from tests.fakes import ScriptedChatModel


def test_rewrite_resolves_followup_and_canonicalises_province():
    llm = ScriptedChatModel(responses=[RewrittenQuery(query="Homestay Mây Lang Thang có chỗ đậu ô tô không", province="da lat")])
    history = [HumanMessage("Homestay Mây Lang Thang ở Đà Lạt thế nào?"), AIMessage("Homestay khá yên tĩnh, view đồi thông.")]
    r = rewrite_query(llm, history, "còn chỗ đậu ô tô không?")
    assert r.query == "Homestay Mây Lang Thang có chỗ đậu ô tô không"
    assert r.province == "Đà Lạt"


def test_rewrite_only_sends_last_six_history_messages():
    llm = ScriptedChatModel(responses=[RewrittenQuery(query="q")])
    history = [HumanMessage(f"tin {i}") for i in range(10)]
    rewrite_query(llm, history, "câu hỏi")
    sent = "\n".join(str(m.content) for m in llm.calls[0])
    assert "tin 3" not in sent and "tin 4" in sent and "tin 9" in sent


def test_rewrite_falls_back_to_original_question_on_llm_error():
    llm = ScriptedChatModel(responses=[RuntimeError("groq 429")])
    r = rewrite_query(llm, [], "còn chỗ đậu ô tô không?")
    assert r == RewrittenQuery(query="còn chỗ đậu ô tô không?")


def test_rewrite_drops_unknown_province():
    llm = ScriptedChatModel(responses=[RewrittenQuery(query="q", province="Atlantis")])
    assert rewrite_query(llm, [], "q").province is None
