"""Who is chatting. The ai-service verifies the backend's JWT itself (shared JWT_SECRET); a bad token = anonymous."""

import logging

import jwt
from fastapi import Header
from pydantic import BaseModel

from app.config import get_settings

log = logging.getLogger(__name__)


class Principal(BaseModel):
    user_id: int | None = None
    role: str | None = None
    token: str | None = None

    @property
    def anonymous(self) -> bool:
        return self.user_id is None


ANONYMOUS = Principal()


def get_principal(authorization: str | None) -> Principal:
    if not authorization or not authorization.lower().startswith("bearer "):
        return ANONYMOUS
    token = authorization[7:].strip()
    try:
        # the backend signs sub as a number; PyJWT ≥2.10 would reject a non-string sub unless told not to check it
        payload = jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"], options={"require": ["exp", "sub"], "verify_sub": False})
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, TypeError, ValueError) as e:
        log.info("rejected chat token, treating caller as anonymous: %s", type(e).__name__)
        return ANONYMOUS
    role = payload.get("role")
    return Principal(user_id=user_id, role=role if role in ("guest", "host", "admin") else None, token=token)


def current_principal(authorization: str | None = Header(default=None)) -> Principal:
    return get_principal(authorization)


def thread_key(p: Principal, thread_id: str) -> str:
    """Checkpoint key: a thread belongs to whoever created it, so another user's id never reaches it."""
    return f"u{p.user_id}:{thread_id}" if p.user_id is not None else f"anon:{thread_id}"
