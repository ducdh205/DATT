"""Cấu hình của ai-service, đọc một lần từ biến môi trường và file .env ở thư mục gốc."""

import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV = Path(__file__).resolve().parents[2] / ".env"

# Thư viện của các nhà cung cấp tự tìm key trong os.environ, nên phải chép key từ .env sang đó.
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

    # LLM, viết dạng "nhà cung cấp:tên model" (xem app/llm.py)
    main_model: str = "openrouter:qwen/qwen3.8-27b"
    fast_model: str = "openrouter:openai/gpt-oss-20b"
    fallback_model: str | None = None
    # Giới hạn độ dài câu trả lời. Không đặt thì OpenRouter giữ trước số tiền ứng với độ dài tối đa của model.
    llm_max_tokens: int = 2048

    backend_url: str = "http://localhost:4000"
    service_key: str
    jwt_secret: str

    qdrant_url: str = "http://localhost:6333"
    redis_url: str = "redis://localhost:6379"
    collection: str = "homestay_kb"

    embed_model: str = "bge-m3"
    rerank_model: str = "BAAI/bge-reranker-v2-m3"
    # Tắt mặc định: chạy trên CPU thì thêm khoảng 20 giây mỗi câu hỏi và 2 GB RAM, độ chính xác chỉ tăng ít.
    use_rerank: bool = False
    chunk_size: int = 512
    chunk_overlap: int = 64

    # Key của các nhà cung cấp, chỉ cần điền cái đang dùng
    groq_api_key: str | None = None
    openrouter_api_key: str | None = None
    openai_api_key: str | None = None
    anthropic_api_key: str | None = None
    google_api_key: str | None = None
    langsmith_api_key: str | None = None
    langsmith_tracing: str | None = None
    langsmith_project: str | None = None


def _export_provider_keys(settings: Settings) -> None:
    for name in _EXPORTED_KEYS:
        value = getattr(settings, name.lower())
        if value and not os.environ.get(name):
            os.environ[name] = value


@lru_cache
def get_settings() -> Settings:
    settings = Settings()  # type: ignore[call-arg]  # các trường bắt buộc lấy từ biến môi trường
    _export_provider_keys(settings)
    return settings
