"""FastAPI dependency that checks the shared service key on backend → ai-service calls."""

import hmac

from fastapi import Header, HTTPException, status

from app.config import get_settings


def require_service_key(x_service_key: str | None = Header(default=None)) -> None:
    """Service-to-service auth (backend → ai-service), shared SERVICE_KEY, constant-time compare."""
    expected = get_settings().service_key
    if not x_service_key or not hmac.compare_digest(x_service_key, expected):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid_service_key")
