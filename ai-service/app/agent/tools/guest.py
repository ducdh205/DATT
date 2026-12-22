"""Công cụ cho khách đã đăng nhập: đặt, xem, sửa, hủy đơn và gửi đánh giá."""

import re
from datetime import date
from typing import Literal

from langchain_core.tools import BaseTool
from pydantic import Field

from app.agent.tools.deps import API, NO_CHANGES, ToolArgs, ToolDeps, dumps, format_error, iso, make_tool, render
from app.agent.weekdays import today

BookingStatus = Literal["pending", "confirmed", "checked_in", "cancelled", "completed", "rejected"]
MAX_BOOKINGS = 50  # một trang lớn nhất của backend
MAX_PAST_ROWS = 10
UPCOMING_STATUSES = ("pending", "confirmed", "checked_in")
STATUS_LABELS = {
    "pending": "chờ chủ nhà xác nhận",
    "confirmed": "đã xác nhận",
    "checked_in": "đang ở",
    "completed": "đã ở xong",
    "cancelled": "đã hủy",
    "rejected": "bị chủ nhà từ chối",
}
_BOOKING_REF = re.compile(r"^(\d+|HS[A-Z0-9]{6})$")


class CreateBookingArgs(ToolArgs):
    room_id: int = Field(description="Id phòng muốn đặt")
    check_in: date = Field(description="Ngày nhận phòng YYYY-MM-DD")
    check_out: date = Field(description="Ngày trả phòng YYYY-MM-DD")
    num_guests: int = Field(ge=1, le=50, description="Số khách")
    note: str | None = Field(default=None, max_length=1000, description="Ghi chú cho chủ nhà (nếu có)")


class ListMyBookingsArgs(ToolArgs):
    status: BookingStatus | None = Field(default=None, description="Lọc theo trạng thái đơn")


class GetBookingArgs(ToolArgs):
    booking_ref: str = Field(description="Id đơn (số) hoặc mã đơn dạng HS + 6 ký tự, ví dụ HS7K2P9Q")


class UpdateBookingArgs(ToolArgs):
    booking_id: int = Field(description="Id đơn đặt phòng")
    check_in: date | None = Field(default=None, description="Ngày nhận phòng mới")
    check_out: date | None = Field(default=None, description="Ngày trả phòng mới")
    num_guests: int | None = Field(default=None, ge=1, le=50, description="Số khách mới")
    note: str | None = Field(default=None, max_length=1000, description="Ghi chú mới")


class CancelBookingArgs(ToolArgs):
    booking_id: int = Field(description="Id đơn đặt phòng cần hủy")
    reason: str | None = Field(default=None, max_length=1000, description="Lý do hủy (nếu khách nêu)")


class CreateReviewArgs(ToolArgs):
    booking_id: int = Field(description="Id đơn đặt phòng đã hoàn thành")
    rating: int = Field(ge=1, le=5, description="Số sao 1-5")
    comment: str = Field(min_length=1, max_length=2000, description="Nhận xét của khách")


def _booking_row(booking: dict) -> dict:
    """Chỉ giữ những gì cần để kể lại một đơn, vì danh sách có thể dài."""
    room = booking.get("room") or {}
    homestay = room.get("homestay") or {}
    return {
        **{key: booking.get(key) for key in ("id", "code", "roomId", "checkIn", "checkOut", "numGuests", "totalPrice")},
        "status": STATUS_LABELS.get(booking.get("status"), booking.get("status")),
        "room": room.get("name"),
        "homestay": homestay.get("name"),
        "province": homestay.get("province"),
    }


def split_by_time(bookings: list[dict], today_iso: str) -> dict:
    """Chia sẵn đơn sắp tới và đơn cũ. Để LLM tự so ngày thì có lúc nó kể thiếu hoặc kể nhầm đơn đã qua."""
    upcoming, past = [], []
    for booking in bookings:
        is_upcoming = booking.get("status") in UPCOMING_STATUSES and str(booking.get("checkOut")) >= today_iso
        (upcoming if is_upcoming else past).append(_booking_row(booking))
    return {
        "upcoming": sorted(upcoming, key=lambda row: str(row["checkIn"])),
        "pastOrCancelled": past[:MAX_PAST_ROWS],
        "pastOrCancelledTotal": len(past),
    }


def guest_tools(deps: ToolDeps) -> list[BaseTool]:
    client = deps.client

    async def create_booking(room_id: int, check_in: date, check_out: date, num_guests: int, note: str | None = None) -> str:
        body = {"roomId": room_id, "checkIn": iso(check_in), "checkOut": iso(check_out), "numGuests": num_guests}
        if note:
            body["note"] = note
        return render(await client.post(f"{API}/bookings", json=body))

    async def list_my_bookings(status: str | None = None) -> str:
        result = await client.get(f"{API}/bookings/mine", params={"status": status, "limit": MAX_BOOKINGS})
        return dumps(split_by_time(result.data or [], iso(today()))) if result.ok else format_error(result)

    async def get_booking(booking_ref: str) -> str:
        ref = booking_ref.strip().lstrip("#").upper()
        if not _BOOKING_REF.match(ref):
            return "LỖI INVALID_REF: Mã đơn không hợp lệ (cần id số hoặc mã dạng HS + 6 ký tự)."
        return render(await client.get(f"{API}/bookings/{ref}"))

    async def update_booking(
        booking_id: int, check_in: date | None = None, check_out: date | None = None, num_guests: int | None = None, note: str | None = None
    ) -> str:
        body = {"checkIn": iso(check_in), "checkOut": iso(check_out), "numGuests": num_guests, "note": note}
        body = {key: value for key, value in body.items() if value is not None}
        if not body:
            return NO_CHANGES
        result = await client.patch(f"{API}/bookings/{booking_id}", json=body)
        if result.status == 202:  # đơn đã xác nhận: chủ nhà phải đồng ý với ngày mới
            change = dumps((result.data or {}).get("dateChangeRequest"))
            return f"ĐÃ GỬI YÊU CẦU ĐỔI NGÀY đơn #{booking_id} cho chủ nhà duyệt: {change}. Đơn vẫn giữ ngày cũ cho tới khi được duyệt."
        return render(result)

    async def cancel_booking(booking_id: int, reason: str | None = None) -> str:
        result = await client.post(f"{API}/bookings/{booking_id}/cancel", json={"reason": reason} if reason else {})
        if not result.ok:
            return format_error(result)
        if result.status == 202:  # quá hạn hủy miễn phí
            return f"ĐÃ GỬI YÊU CẦU HỦY MUỘN #{booking_id} cho chủ nhà duyệt. Đơn vẫn giữ nguyên cho tới khi được duyệt."
        return f"ĐÃ HỦY đơn #{booking_id}. " + dumps(result.data)

    async def create_review(booking_id: int, rating: int, comment: str) -> str:
        return render(await client.post(f"{API}/reviews", json={"bookingId": booking_id, "rating": rating, "comment": comment}))

    return [
        make_tool(
            "create_booking",
            "Đặt phòng cho khách đang đăng nhập. Chỉ gọi khi đã biết chắc id phòng, ngày nhận/trả và số khách. Cần khách xác nhận.",
            CreateBookingArgs,
            create_booking,
        ),
        make_tool("list_my_bookings", "Liệt kê đơn đặt phòng của khách đang đăng nhập: upcoming là đơn sắp tới (gần nhất trước), pastOrCancelled là đơn đã ở, đã hủy hoặc bị từ chối.", ListMyBookingsArgs, list_my_bookings),
        make_tool("get_booking", "Xem chi tiết một đơn đặt phòng theo id hoặc mã đơn (HS...).", GetBookingArgs, get_booking),
        make_tool(
            "update_booking",
            "Sửa đơn đặt phòng của khách (đổi ngày, số khách, ghi chú). Chỉ truyền các trường cần đổi. Đổi ngày đơn đã xác nhận thì hệ thống gửi yêu cầu cho chủ nhà duyệt. Cần khách xác nhận.",
            UpdateBookingArgs,
            update_booking,
        ),
        make_tool(
            "cancel_booking",
            "Hủy đơn đặt phòng của khách. Nếu đã quá hạn hủy miễn phí, hệ thống gửi yêu cầu cho chủ nhà duyệt thay vì hủy ngay. Cần khách xác nhận.",
            CancelBookingArgs,
            cancel_booking,
        ),
        make_tool(
            "create_review",
            "Gửi đánh giá (1-5 sao và nhận xét) cho một đơn đặt phòng ĐÃ HOÀN THÀNH của khách; mỗi đơn chỉ đánh giá một lần. Cần khách xác nhận.",
            CreateReviewArgs,
            create_review,
        ),
    ]
