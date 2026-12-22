"""Chat models from "provider:model" strings (settings MAIN_MODEL / FAST_MODEL / FALLBACK_MODEL)."""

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
    """'provider:model' → chat model (temperature 0). 'fake:<text>' → canned model for tests;
    'fake-stream:<ms>' → streaming fake with <ms> per token that can call search_rooms (k6 load tests)."""
    from app.fake_llm import FAKE_STREAM_PREFIX, FakeStreamChatModel

    if model_str.startswith(FAKE_STREAM_PREFIX):
        return FakeStreamChatModel(delay_ms=int(model_str[len(FAKE_STREAM_PREFIX) :] or 5))
    if model_str.startswith(FAKE_PREFIX):
        return FakeListChatModel(responses=[model_str[len(FAKE_PREFIX) :]])
    if model_str.startswith(OPENROUTER_PREFIX):
        # OpenRouter speaks the OpenAI chat API; the model id keeps its own "vendor/model" slash.
        from langchain_openai import ChatOpenAI

        s = get_settings()
        return ChatOpenAI(
            model=model_str[len(OPENROUTER_PREFIX) :],
            base_url=OPENROUTER_BASE_URL,
            api_key=s.openrouter_api_key,
            temperature=0,
            max_tokens=s.llm_max_tokens,
            stream_usage=True,  # off by default for a custom base_url; the token metrics need it
        )
    return init_chat_model(model_str, temperature=0)


def get_chat_model(role: Literal["main", "fast"]) -> BaseChatModel | Runnable:
    """Model for a role; wrapped with the fallback model (e.g. when the provider rate-limits) if one is configured."""
    s = get_settings()
    model = build_model(s.main_model if role == "main" else s.fast_model)
    if s.fallback_model:
        return model.with_fallbacks([build_model(s.fallback_model)])
    return model
