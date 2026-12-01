"""Records written to data/generated/*.json. Field names are the snake_case of the Prisma columns
(backend/src/models/schema.prisma); the backend seeder maps them 1:1."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

Role = Literal["guest", "host", "admin"]
Policy = Literal["flexible", "moderate", "strict"]
BookingStatus = Literal["pending", "confirmed", "cancelled", "completed", "rejected"]
KnowledgeType = Literal["faq", "local_guide", "platform_policy"]


class UserRec(BaseModel):
    id: int
    name: str
    email: str
    phone: str | None = None
    role: Role


class HomestayRec(BaseModel):
    id: int
    host_id: int
    name: str
    province: str
    district: str | None = None
    address: str
    description: str
    house_rules: str
    cancellation_policy: Policy
    check_in_time: str = "14:00"
    check_out_time: str = "12:00"
    lat: float | None = None
    lng: float | None = None
    status: Literal["published", "pending_review", "hidden"] = "published"


class RoomRec(BaseModel):
    id: int
    homestay_id: int
    name: str
    room_type: str
    capacity: int = Field(ge=1, le=50)
    price_per_night: int
    weekend_price: int | None = None
    area_m2: float | None = None
    description: str
    amenity_codes: list[str] = []


class BookingRec(BaseModel):
    id: int
    code: str = Field(pattern=r"^HS[A-Z0-9]{6}$")
    room_id: int
    guest_id: int
    check_in: date
    check_out: date
    num_guests: int = Field(ge=1)
    total_price: int
    status: BookingStatus
    note: str | None = None
    status_reason: str | None = None


class ReviewRec(BaseModel):
    id: int
    booking_id: int
    rating: int = Field(ge=1, le=5)
    comment: str


class KnowledgeDocRec(BaseModel):
    id: int
    title: str
    doc_type: KnowledgeType
    province: str | None = None
    source: str
    content: str
