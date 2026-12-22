"""Danh sách tất cả công cụ của trợ lý. Thêm công cụ mới thì phải thêm một dòng vào TOOLS."""

from typing import Literal, NamedTuple

from langchain_core.tools import BaseTool

from app.agent.tools.common import common_tools
from app.agent.tools.deps import ToolDeps
from app.agent.tools.guest import guest_tools
from app.agent.tools.host import host_tools

Role = Literal["guest", "host", "admin"]


class ToolInfo(NamedTuple):
    label: str  # dòng chữ hiện trong khung chat khi công cụ đang chạy
    needs_confirm: bool = False  # công cụ thay đổi dữ liệu thì phải hỏi người dùng trước


TOOLS: dict[str, ToolInfo] = {
    # ai cũng dùng được
    "search_knowledge": ToolInfo("Đang tra cứu tài liệu..."),
    "search_rooms": ToolInfo("Đang tìm phòng phù hợp..."),
    "get_homestay_detail": ToolInfo("Đang xem thông tin homestay..."),
    "get_room_detail": ToolInfo("Đang xem thông tin phòng..."),
    "check_availability": ToolInfo("Đang kiểm tra phòng trống..."),
    # khách
    "create_booking": ToolInfo("Đang tạo đơn đặt phòng...", needs_confirm=True),
    "list_my_bookings": ToolInfo("Đang lấy danh sách đơn của bạn..."),
    "get_booking": ToolInfo("Đang tra cứu đơn đặt phòng..."),
    "update_booking": ToolInfo("Đang sửa đơn đặt phòng...", needs_confirm=True),
    "cancel_booking": ToolInfo("Đang hủy đơn đặt phòng...", needs_confirm=True),
    "create_review": ToolInfo("Đang gửi đánh giá...", needs_confirm=True),
    # chủ nhà
    "create_homestay": ToolInfo("Đang tạo homestay...", needs_confirm=True),
    "update_homestay": ToolInfo("Đang cập nhật homestay...", needs_confirm=True),
    "create_room": ToolInfo("Đang thêm phòng...", needs_confirm=True),
    "update_room": ToolInfo("Đang cập nhật phòng...", needs_confirm=True),
    "delete_room": ToolInfo("Đang xóa phòng...", needs_confirm=True),
    "list_host_bookings": ToolInfo("Đang lấy danh sách đơn..."),
    "confirm_booking": ToolInfo("Đang xác nhận đơn...", needs_confirm=True),
    "reject_booking": ToolInfo("Đang từ chối đơn...", needs_confirm=True),
    "get_host_stats": ToolInfo("Đang tổng hợp thống kê..."),
}

WRITE_TOOLS = frozenset(name for name, info in TOOLS.items() if info.needs_confirm)


def tool_label(name: str) -> str:
    return TOOLS[name].label if name in TOOLS else "Đang xử lý..."


def build_tools(deps: ToolDeps, role: Role | None) -> list[BaseTool]:
    """Các công cụ một người được dùng, tùy vai trò. Chưa đăng nhập (role=None) thì chỉ tra cứu."""
    if role == "guest":
        return common_tools(deps) + guest_tools(deps)
    if role in ("host", "admin"):
        return common_tools(deps) + host_tools(deps)
    return common_tools(deps)
