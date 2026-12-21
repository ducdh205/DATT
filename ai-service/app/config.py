"""Settings of the ai-service, read once from the environment and the repo-root .env (get_settings())."""

import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# The monorepo keeps one .env at the repo root (ai-service/app/config.py → ../../.env).
ROOT_ENV = Path(__file__).resolve().parents[2] / ".env"

# Provider SDKs read their keys from os.environ; values that only live in .env are exported once.
_EXPORTED_KEYS = (
    "GROQ_API_KEY",
    "OPENROUTER_API_KEY",
    "OPENAI_API_KEY",
    "ANTHROPIC_API_KEY",
    "GOOGLE_API_KEY",
    "LANGSMITH_API_KEY",
    "LANGSMITH_TRACING",
    "LANGSMITH_PROJECT",
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT_ENV, env_file_encoding="utf-8", extra="ignore")

    # LLM, as "provider:model" for init_chat_model; "fake:<text>" is a canned model for tests.
    main_model: str = "openrouter:qwen/qwen3.8-27b"
    fast_model: str = "openrouter:openai/gpt-oss-20b"
    fallback_model: str | None = None
    # Output cap; OpenRouter otherwise reserves the model maximum against the account credit.
    llm_max_tokens: int = 2048

    backend_url: str = "http://localhost:4000"
    service_key: str
    jwt_secret: str

    qdrant_url: str = "http://localhost:6333"
    redis_url: str = "redis://localhost:6379"
    collection: str = "homestay_kb"

    embed_model: str = "bge-m3"
    rerank_model: str = "BAAI/bge-reranker-v2-m3"
    # Off by default: on CPU the reranker adds ~20 s per question and ~2 GB RAM for a small accuracy gain.
    use_rerank: bool = False
    chunk_size: int = 512
    chunk_overlap: int = 64

    # Provider keys (optional; exported to os.environ for the SDKs).
    groq_api_key: str | None = None
    openrouter_api_key: str | None = None
    openai_api_key: str | None = None
    anthropic_api_key: str | None = None
    google_api_key: str | None = None
    langsmith_api_key: str | None = None
    langsmith_tracing: str | None = None
    langsmith_project: str | None = None


def _export_provider_keys(s: Settings) -> None:
    for name in _EXPORTED_KEYS:
        value = getattr(s, name.lower())
        if value and not os.environ.get(name):
            os.environ[name] = value


@lru_cache
def get_settings() -> Settings:
    s = Settings()  # type: ignore[call-arg]  # required fields come from the environment
    _export_provider_keys(s)
    return s
