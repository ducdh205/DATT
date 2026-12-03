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
