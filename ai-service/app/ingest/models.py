"""Ingestion data contracts. SourceDoc mirrors backend/src/models/source-doc.model.ts
(camelCase on the wire, snake_case in Python)."""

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
    chunk_id: str  # f"{doc_id}#{index}"
    doc_id: str
    text: str  # f"{title}\n{chunk_body}" — the title gives every chunk its context
    metadata: dict[str, Any]  # doc metadata (snake_case, None dropped) + doc_type, title, chunk_index
