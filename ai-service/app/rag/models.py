"""Các kiểu dữ liệu của phần tìm kiếm tài liệu."""

from typing import Any

from pydantic import BaseModel, Field


class RewrittenQuery(BaseModel):
    query: str = Field(description="Câu hỏi độc lập, đủ ngữ cảnh, không cần đọc lịch sử vẫn hiểu")
    province: str | None = Field(default=None, description="Tỉnh/thành người dùng nhắc tới (nếu có)")
    homestay_id: int | None = Field(default=None, description="Id homestay nếu người dùng nêu rõ (nếu có)")


class SearchFilters(BaseModel):
    province: str | None = None
    homestay_id: int | None = None
    doc_types: list[str] | None = None


class RetrievedChunk(BaseModel):
    """Một đoạn tài liệu tìm được."""

    chunk_id: str
    doc_id: str
    text: str
    score: float
    rerank_score: float | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
