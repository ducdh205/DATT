"""Xác định ai đang chat, từ token do backend cấp (hai bên dùng chung JWT_SECRET)."""

import logging

import jwt
from fastapi import Header
from pydantic import BaseModel

from app.config import get_settings

log = logging.getLogger(__name__)


class Principal(BaseModel):
    """Người đang chat. Chưa đăng nhập thì cả ba trường đều là None."""

    user_id: int | None = None
    role: str | None = None
    token: str | None = None


ANONYMOUS = Principal()
BEARER = "bearer "


def get_principal(authorization: str | None) -> Principal:
    """Token sai hoặc hết hạn thì coi như chưa đăng nhập, vẫn chat được."""
    if not authorization or not authorization.lower().startswith(BEARER):
        return ANONYMOUS
    token = authorization[len(BEARER) :].strip()
    try:
        # Backend ghi `sub` là số, còn PyJWT đòi chuỗi, nên phải tắt bước kiểm tra kiểu của sub.
        payload = jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"], options={"require": ["exp", "sub"], "verify_sub": False})
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, TypeError, ValueError) as error:
        log.info("rejected chat token, treating caller as anonymous: %s", type(error).__name__)
        return ANONYMOUS
    role = payload.get("role")
    if role not in ("guest", "host", "admin"):
        role = None
    return Principal(user_id=user_id, role=role, token=token)


def current_principal(authorization: str | None = Header(default=None)) -> Principal:
    return get_principal(authorization)


def thread_key(user: Principal, thread_id: str) -> str:
    """Tên lưu cuộc trò chuyện, có gắn id người dùng để không ai mở được cuộc trò chuyện của người khác."""
    if user.user_id is None:
        return f"anon:{thread_id}"
    return f"u{user.user_id}:{thread_id}"
