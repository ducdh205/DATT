"""Host tools: manage own homestays/rooms and decide bookings. Backend checks ownership; write tools need confirmation."""

from typing import Any, Literal

from langchain_core.tools import BaseTool
from pydantic import Field
from pydantic.alias_generators import to_camel

from app.agent.tools.common import AmenityCode
from app.agent.tools.deps import API, ToolArgs, ToolDeps, make_tool, render
from app.agent.tools.guest import BookingStatus

CancellationPolicy = Literal["flexible", "moderate", "strict"]
_TIME = r"^([01]\d|2[0-3]):[0-5]\d$"


def _body(fields: dict[str, Any]) -> dict[str, Any]:
    """snake_case tool args → backend camelCase body, dropping unset fields; `amenities` → `amenityCodes`."""
    out = {}
    for k, v in fields.items():
        if v is None:
            continue
        out["amenityCodes" if k == "amenities" else to_camel(k)] = v
    return out


class HomestayFields(ToolArgs):
    name: str | None = Field(default=None, max_length=255, description="Tên homestay")
    province: str | None = Field(default=None, max_length=100, description="Tỉnh/thành")
    district: str | None = Field(default=None, max_length=100, description="Quận/huyện/xã")
    address: str | None = Field(default=None, max_length=512, description="Địa chỉ")
    description: str | None = Field(default=None, description="Mô tả")
    house_rules: str | None = Field(default=None, description="Nội quy")
    cancellation_policy: CancellationPolicy | None = Field(default=None, description="Chính sách hủy: flexible | moderate | strict")
    check_in_time: str | None = Field(default=None, pattern=_TIME, description="Giờ nhận phòng HH:mm")
    check_out_time: str | None = Field(default=None, pattern=_TIME, description="Giờ trả phòng HH:mm")


class CreateHomestayArgs(ToolArgs):
    name: str = Field(max_length=255, description="Tên homestay")
    province: str = Field(max_length=100, description="Tỉnh/thành")
    address: str = Field(max_length=512, description="Địa chỉ")
    description: str = Field(description="Mô tả")
    house_rules: str = Field(description="Nội quy")
    cancellation_policy: CancellationPolicy = Field(description="Chính sách hủy: flexible | moderate | strict")
    district: str | None = Field(default=None, max_length=100, description="Quận/huyện/xã")


class UpdateHomestayArgs(HomestayFields):
    homestay_id: int = Field(description="Id homestay cần sửa")


class RoomFields(ToolArgs):
    name: str | None = Field(default=None, max_length=191, description="Tên phòng")
    room_type: str | None = Field(default=None, max_length=50, description="Loại phòng, ví dụ double, family, dorm")
    capacity: int | None = Field(default=None, ge=1, le=50, description="Sức chứa (người)")
    price_per_night: int | None = Field(default=None, ge=0, description="Giá mỗi đêm ngày thường (VND)")
    weekend_price: int | None = Field(default=None, ge=0, description="Giá mỗi đêm cuối tuần (VND)")
    area_m2: float | None = Field(default=None, gt=0, description="Diện tích m²")
    description: str | None = Field(default=None, description="Mô tả phòng")
    status: Literal["active", "inactive"] | None = Field(default=None, description="Mở bán (active) hoặc tạm ngưng (inactive)")
    amenities: list[AmenityCode] | None = Field(default=None, description="Danh sách tiện ích (thay toàn bộ)")


class CreateRoomArgs(ToolArgs):
    homestay_id: int = Field(description="Id homestay chứa phòng")
    name: str = Field(max_length=191, description="Tên phòng")
    room_type: str = Field(max_length=50, description="Loại phòng")
    capacity: int = Field(ge=1, le=50, description="Sức chứa (người)")
    price_per_night: int = Field(ge=0, description="Giá mỗi đêm ngày thường (VND)")
    description: str = Field(description="Mô tả phòng")
    weekend_price: int | None = Field(default=None, ge=0, description="Giá cuối tuần (VND)")
    area_m2: float | None = Field(default=None, gt=0, description="Diện tích m²")
    amenities: list[AmenityCode] | None = Field(default=None, description="Danh sách tiện ích")


class UpdateRoomArgs(RoomFields):
    room_id: int = Field(description="Id phòng cần sửa")


class RoomIdArgs(ToolArgs):
    room_id: int = Field(description="Id phòng")


class ListHostBookingsArgs(ToolArgs):
    status: BookingStatus | None = Field(default=None, description="Lọc theo trạng thái đơn")


class BookingIdArgs(ToolArgs):
    booking_id: int = Field(description="Id đơn đặt phòng")


class RejectBookingArgs(ToolArgs):
    booking_id: int = Field(description="Id đơn đặt phòng")
    reason: str = Field(max_length=1000, description="Lý do từ chối (gửi cho khách)")


def host_tools(deps: ToolDeps) -> list[BaseTool]:
    c = deps.client

    async def create_homestay(**fields: Any) -> str:
        return render(await c.post(f"{API}/homestays", json=_body(fields)))

    async def update_homestay(homestay_id: int, **fields: Any) -> str:
        body = _body(fields)
        if not body:
            return "LỖI NO_CHANGES: Chưa có thông tin nào cần sửa."
        return render(await c.patch(f"{API}/homestays/{homestay_id}", json=body))

    async def create_room(homestay_id: int, **fields: Any) -> str:
        return render(await c.post(f"{API}/homestays/{homestay_id}/rooms", json=_body(fields)))

    async def update_room(room_id: int, **fields: Any) -> str:
        body = _body(fields)
        if not body:
            return "LỖI NO_CHANGES: Chưa có thông tin nào cần sửa."
        return render(await c.patch(f"{API}/rooms/{room_id}", json=body))

    async def delete_room(room_id: int) -> str:
        return render(await c.delete(f"{API}/rooms/{room_id}"))

    async def list_host_bookings(status: str | None = None) -> str:
        return render(await c.get(f"{API}/host/bookings", params={"status": status, "limit": 10}))

    async def confirm_booking(booking_id: int) -> str:
        return render(await c.post(f"{API}/bookings/{booking_id}/confirm", json={}))

    async def reject_booking(booking_id: int, reason: str) -> str:
        return render(await c.post(f"{API}/bookings/{booking_id}/reject", json={"reason": reason}))

    need = " Cần chủ nhà xác nhận."
    return [
        make_tool("create_homestay", "Tạo homestay mới (ở trạng thái chờ admin duyệt)." + need, CreateHomestayArgs, create_homestay),
        make_tool("update_homestay", "Sửa thông tin homestay của chủ nhà. Chỉ truyền các trường cần đổi." + need, UpdateHomestayArgs, update_homestay),
        make_tool("create_room", "Thêm phòng mới vào một homestay của chủ nhà." + need, CreateRoomArgs, create_room),
        make_tool(
            "update_room", "Sửa phòng (tên, giá, sức chứa, tiện ích, mở/ngưng bán). Chỉ truyền các trường cần đổi." + need, UpdateRoomArgs, update_room
        ),
        make_tool("delete_room", "Xóa một phòng (không xóa được nếu còn đơn sắp tới)." + need, RoomIdArgs, delete_room),
        make_tool("list_host_bookings", "Liệt kê đơn đặt phòng vào các homestay của chủ nhà (tối đa 10 đơn mới nhất).", ListHostBookingsArgs, list_host_bookings),
        make_tool("confirm_booking", "Xác nhận một đơn đặt phòng đang chờ." + need, BookingIdArgs, confirm_booking),
        make_tool("reject_booking", "Từ chối một đơn đặt phòng đang chờ, kèm lý do." + need, RejectBookingArgs, reject_booking),
    ]
