"""Các kiểu dữ liệu khi đưa tài liệu vào kho tìm kiếm.

SourceDoc phải giống backend/src/models/source-doc.model.ts. Backend gửi docId, bên này đọc thành doc_id.
"""

from typing import Any, Literal

from pydantic import AliasGenerator, BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

DocType = Literal[
    "homestay_overview",
    "house_rules",
    "cancellation_policy",
    "reviews",
    "room",
    "faq",
    "local_guide",
    "platform_policy",
]

_camel = ConfigDict(alias_generator=AliasGenerator(validation_alias=to_camel), populate_by_name=True)


class DocMetadata(BaseModel):
    model_config = _camel

    province: str | None = None
    homestay_id: int | None = None
    room_id: int | None = None
    updated_at: str
    source: str


class SourceDoc(BaseModel):
    model_config = _camel

    doc_id: str
    doc_type: DocType
    title: str
    content: str
    metadata: DocMetadata


class Chunk(BaseModel):
    chunk_id: str  # ví dụ "homestay:3:rules#0"
    doc_id: str
    text: str  # tiêu đề tài liệu + nội dung đoạn
    metadata: dict[str, Any]  # province, homestay_id, doc_type, title... dùng để lọc
