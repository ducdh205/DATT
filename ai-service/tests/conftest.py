import os

import pytest

# Deterministic settings for every test; never touch real Groq / backend.
os.environ.setdefault("SERVICE_KEY", "test-service-key")
os.environ.setdefault("JWT_SECRET", "test-jwt-secret")
os.environ["MAIN_MODEL"] = "fake:ok"
os.environ["FAST_MODEL"] = "fake:ok"
os.environ.pop("FALLBACK_MODEL", None)


@pytest.fixture(autouse=True)
def _fresh_settings():
    """Settings are lru_cached; clear around each test so monkeypatched env vars take effect."""
    from app.config import get_settings

    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
