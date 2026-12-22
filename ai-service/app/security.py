"""Kiểm tra khóa dùng chung khi backend gọi sang ai-service."""

import hmac

from fastapi import Header, HTTPException, status

from app.config import get_settings


def require_service_key(x_service_key: str | None = Header(default=None)) -> None:
    expected = get_settings().service_key
    # compare_digest luôn so hết chuỗi, nên không đo thời gian để đoán dần khóa được.
    if not x_service_key or not hmac.compare_digest(x_service_key, expected):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid_service_key")
