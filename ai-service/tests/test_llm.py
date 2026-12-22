from langchain_core.runnables import RunnableWithFallbacks

from app.config import get_settings
from app.llm import get_chat_model


def test_fake_model_returns_configured_text(monkeypatch):
    monkeypatch.setenv("MAIN_MODEL", "fake:xin chào")
    assert get_chat_model("main").invoke("hi").content == "xin chào"


def test_fast_role_uses_fast_model(monkeypatch):
    monkeypatch.setenv("FAST_MODEL", "fake:nhanh")
    assert get_chat_model("fast").invoke("hi").content == "nhanh"


def test_fallback_model_wraps_with_fallbacks(monkeypatch):
    monkeypatch.setenv("MAIN_MODEL", "fake:chính")
    monkeypatch.setenv("FALLBACK_MODEL", "fake:dự phòng")
    model = get_chat_model("main")
    assert isinstance(model, RunnableWithFallbacks)
    assert model.invoke("hi").content == "chính"


def test_settings_defaults(monkeypatch):
    for var in ("BACKEND_URL", "QDRANT_URL", "COLLECTION", "CHUNK_SIZE", "CHUNK_OVERLAP", "EMBED_MODEL"):
        monkeypatch.delenv(var, raising=False)
    s = get_settings()
    assert s.collection == "homestay_kb"
    assert (s.chunk_size, s.chunk_overlap) == (512, 64)
    assert s.embed_model == "bge-m3"
    assert s.rerank_model == "BAAI/bge-reranker-v2-m3"
    assert s.backend_url.startswith("http")


def test_openrouter_model_uses_openai_compatible_client(monkeypatch):
    from langchain_openai import ChatOpenAI

    from app.llm import OPENROUTER_BASE_URL, build_model

    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-test")
    model = build_model("openrouter:qwen/qwen3.8-27b")
    assert isinstance(model, ChatOpenAI)
    assert model.model_name == "qwen/qwen3.8-27b"
    assert model.openai_api_base == OPENROUTER_BASE_URL
    assert model.openai_api_key.get_secret_value() == "sk-or-test"
    assert model.temperature == 0
    assert model.max_tokens == 2048


def test_fake_stream_model_streams_tokens_with_delay(monkeypatch):
    import time

    monkeypatch.setenv("MAIN_MODEL", "fake-stream:5")
    model = get_chat_model("main")
    t0 = time.perf_counter()
    chunks, first = [], None
    for chunk in model.stream("xin chào"):
        if first is None:
            first = time.perf_counter() - t0
        chunks.append(chunk.content)
    assert len(chunks) >= 10
    assert first is not None and first < 0.05
    assert "".join(chunks).strip()
    assert time.perf_counter() - t0 >= len(chunks) * 0.005 * 0.8  # the per-token delay is real


async def test_fake_stream_model_astream_and_tool_call(monkeypatch):
    from langchain_core.messages import HumanMessage, ToolMessage
    from langchain_core.tools import tool

    from app.llm import build_model

    @tool
    def search_rooms(province: str | None = None) -> str:
        """Tìm phòng."""
        return "[]"

    model = build_model("fake-stream:1").bind_tools([search_rooms])
    first = await model.ainvoke([HumanMessage("Tìm phòng ở Đà Lạt cho 2 người")])
    assert first.tool_calls and first.tool_calls[0]["name"] == "search_rooms"
    assert first.tool_calls[0]["args"].get("province") == "Đà Lạt"
    after = [HumanMessage("Tìm phòng ở Đà Lạt"), first, ToolMessage("[]", tool_call_id=first.tool_calls[0]["id"])]
    parts = [c.content async for c in model.astream(after)]
    assert len(parts) >= 10 and not (await model.ainvoke(after)).tool_calls


def test_fake_stream_structured_output_for_router(monkeypatch):
    from app.agent.router import RouteDecision
    from app.llm import build_model

    model = build_model("fake-stream:0")
    assert model.with_structured_output(RouteDecision).invoke("Tìm phòng ở Sa Pa").intent == "action"
    assert model.with_structured_output(RouteDecision).invoke("Nội quy giờ giấc yên tĩnh thế nào?").intent == "knowledge"


def test_openrouter_model_reports_token_usage_while_streaming(monkeypatch):
    """ChatOpenAI leaves stream_usage off for a custom base URL, and every chat turn is streamed."""
    from app.llm import build_model

    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-test")
    assert build_model("openrouter:qwen/qwen3.8-27b").stream_usage is True
