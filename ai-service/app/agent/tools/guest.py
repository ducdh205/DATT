"""Guest tools: bookings of the signed-in guest. Write tools here go through the confirmation gate."""

import re
from datetime import date
from typing import Literal

from langchain_core.tools import BaseTool
from pydantic import Field

from app.agent.tools.deps import API, ToolArgs, ToolDeps, dumps, format_error, iso, make_tool, render

BookingStatus = Literal["pending", "confirmed", "cancelled", "completed", "rejected"]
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


def guest_tools(deps: ToolDeps) -> list[BaseTool]:
    c = deps.client

    async def create_booking(room_id: int, check_in: date, check_out: date, num_guests: int, note: str | None = None) -> str:
        body = {"roomId": room_id, "checkIn": iso(check_in), "checkOut": iso(check_out), "numGuests": num_guests}
        if note:
            body["note"] = note
        return render(await c.post(f"{API}/bookings", json=body))

    async def list_my_bookings(status: str | None = None) -> str:
        return render(await c.get(f"{API}/bookings/mine", params={"status": status, "limit": 10}))

    async def get_booking(booking_ref: str) -> str:
        ref = booking_ref.strip().lstrip("#").upper()
        if not _BOOKING_REF.match(ref):
            return "LỖI INVALID_REF: Mã đơn không hợp lệ (cần id số hoặc mã dạng HS + 6 ký tự)."
        return render(await c.get(f"{API}/bookings/{ref}"))

    async def update_booking(
        booking_id: int, check_in: date | None = None, check_out: date | None = None, num_guests: int | None = None, note: str | None = None
    ) -> str:
        body = {"checkIn": iso(check_in), "checkOut": iso(check_out), "numGuests": num_guests, "note": note}
        body = {k: v for k, v in body.items() if v is not None}
        if not body:
            return "LỖI NO_CHANGES: Chưa có thông tin nào cần sửa."
        return render(await c.patch(f"{API}/bookings/{booking_id}", json=body))

    async def cancel_booking(booking_id: int, reason: str | None = None) -> str:
        r = await c.post(f"{API}/bookings/{booking_id}/cancel", json={"reason": reason} if reason else {})
        if not r.ok:
            return format_error(r)
        if r.status == 202:
            return f"ĐÃ GỬI YÊU CẦU HỦY MUỘN #{booking_id} cho chủ nhà duyệt. Đơn vẫn giữ nguyên cho tới khi được duyệt."
        return f"ĐÃ HỦY đơn #{booking_id}. " + dumps(r.data)

    return [
        make_tool(
            "create_booking",
            "Đặt phòng cho khách đang đăng nhập. Chỉ gọi khi đã biết chắc id phòng, ngày nhận/trả và số khách. Cần khách xác nhận.",
            CreateBookingArgs,
            create_booking,
        ),
        make_tool("list_my_bookings", "Liệt kê các đơn đặt phòng của khách đang đăng nhập (tối đa 10 đơn mới nhất).", ListMyBookingsArgs, list_my_bookings),
        make_tool("get_booking", "Xem chi tiết một đơn đặt phòng theo id hoặc mã đơn (HS...).", GetBookingArgs, get_booking),
        make_tool(
            "update_booking",
            "Sửa đơn đặt phòng của khách (đổi ngày, số khách, ghi chú). Chỉ truyền các trường cần đổi. Cần khách xác nhận.",
            UpdateBookingArgs,
            update_booking,
        ),
        make_tool(
            "cancel_booking",
            "Hủy đơn đặt phòng của khách. Nếu đã quá hạn hủy miễn phí, hệ thống gửi yêu cầu cho chủ nhà duyệt thay vì hủy ngay. Cần khách xác nhận.",
            CancelBookingArgs,
            cancel_booking,
        ),
    ]
