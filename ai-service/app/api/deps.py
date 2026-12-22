"""Các thành phần được tạo một lần khi khởi động (xem app/main.py). API nhận chúng qua Depends, test thay bằng bản giả."""

from typing import Any

from fastapi import Request
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """Body gửi lên dùng tên camelCase (threadId), trong Python đọc là snake_case (thread_id)."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


def get_graph(request: Request) -> Any:
    return request.app.state.graph


def get_http(request: Request) -> Any:
    """Client gọi các API nội bộ của backend, None khi chạy test."""
    return getattr(request.app.state, "http", None)


def get_cache(request: Request) -> Any:
    """Cache câu trả lời, None khi chạy test."""
    return getattr(request.app.state, "cache", None)
