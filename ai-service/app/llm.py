"""Tạo LLM từ chuỗi "nhà cung cấp:tên model" trong .env (MAIN_MODEL, FAST_MODEL, FALLBACK_MODEL)."""

from typing import Literal

from langchain.chat_models import init_chat_model
from langchain_core.language_models import BaseChatModel
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_core.runnables import Runnable

from app.config import get_settings

FAKE_PREFIX = "fake:"
OPENROUTER_PREFIX = "openrouter:"
OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"


def build_model(model_str: str) -> BaseChatModel:
    """Ví dụ "groq:openai/gpt-oss-20b". temperature=0 để câu trả lời ổn định.

    Hai loại giả, không tốn tiền: "fake:<câu trả lời>" cho test, "fake-stream:<ms>" cho thử tải bằng k6."""
    from app.fake_llm import FAKE_STREAM_PREFIX, FakeStreamChatModel

    if model_str.startswith(FAKE_STREAM_PREFIX):
        return FakeStreamChatModel(delay_ms=int(model_str[len(FAKE_STREAM_PREFIX) :] or 5))
    if model_str.startswith(FAKE_PREFIX):
        return FakeListChatModel(responses=[model_str[len(FAKE_PREFIX) :]])
    if model_str.startswith(OPENROUTER_PREFIX):
        # OpenRouter dùng cùng kiểu API với OpenAI nên dùng được ChatOpenAI.
        from langchain_openai import ChatOpenAI

        settings = get_settings()
        return ChatOpenAI(
            model=model_str[len(OPENROUTER_PREFIX) :],
            base_url=OPENROUTER_BASE_URL,
            api_key=settings.openrouter_api_key,
            temperature=0,
            max_tokens=settings.llm_max_tokens,
            stream_usage=True,  # để đếm được số token đã dùng
        )
    return init_chat_model(model_str, temperature=0)


def get_chat_model(role: Literal["main", "fast"]) -> BaseChatModel | Runnable:
    """main: viết câu trả lời, fast: việc nhỏ. Có FALLBACK_MODEL thì tự chuyển sang nó khi model chính lỗi."""
    settings = get_settings()
    model = build_model(settings.main_model if role == "main" else settings.fast_model)
    if settings.fallback_model:
        return model.with_fallbacks([build_model(settings.fallback_model)])
    return model
