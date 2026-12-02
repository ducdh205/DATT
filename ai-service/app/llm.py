from typing import Literal

from langchain.chat_models import init_chat_model
from langchain_core.language_models import BaseChatModel
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_core.runnables import Runnable

from app.config import get_settings

FAKE_PREFIX = "fake:"


def build_model(model_str: str) -> BaseChatModel:
    """'provider:model' → chat model (temperature 0). 'fake:<text>' → canned model for tests/load tests."""
    if model_str.startswith(FAKE_PREFIX):
        return FakeListChatModel(responses=[model_str[len(FAKE_PREFIX) :]])
    return init_chat_model(model_str, temperature=0)


def get_chat_model(role: Literal["main", "fast"]) -> BaseChatModel | Runnable:
    """Model for a role; wrapped with the fallback model (e.g. when Groq rate-limits) if one is configured."""
    s = get_settings()
    model = build_model(s.main_model if role == "main" else s.fast_model)
    if s.fallback_model:
        return model.with_fallbacks([build_model(s.fallback_model)])
    return model
