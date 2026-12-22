"""Viết một câu tiếng Việt cho mỗi thao tác đang chờ, hiện trên thẻ xác nhận."""

import asyncio
from datetime import date
from typing import Any

from app.agent.backend_client import BackendClient
from app.agent.tools.deps import API

_FIELD_LABELS = {
    "name": "tên",
    "province": "tỉnh",
    "district": "quận/huyện",
    "address": "địa chỉ",
    "description": "mô tả",
    "house_rules": "nội quy",
    "cancellation_policy": "chính sách hủy",
    "check_in_time": "giờ nhận phòng",
    "check_out_time": "giờ trả phòng",
    "room_type": "loại phòng",
    "capacity": "sức chứa",
    "weekend_price": "giá cuối tuần",
    "area_m2": "diện tích",
    "status": "trạng thái",
    "amenities": "tiện ích",
    "note": "ghi chú",
}


def vnd(amount: int | float) -> str:
    return f"{int(amount):,}".replace(",", ".") + "đ"


def _parse_date(value: Any) -> date | None:
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value))
    except (TypeError, ValueError):
        return None


def _date_range(check_in: Any, check_out: Any) -> str:
    start, end = _parse_date(check_in), _parse_date(check_out)
    if not (start and end):
        return f"từ {check_in} đến {check_out}"
    start_text = f"{start:%d/%m}" if start.year == end.year else f"{start:%d/%m/%Y}"
    return f"từ {start_text} đến {end:%d/%m/%Y}"


def _date_change(check_in: Any, check_out: Any) -> str:
    """Khách có thể chỉ đổi một đầu của kỳ ở, khi đó chỉ nói ngày được đổi."""
    if check_in and check_out:
        return f"đổi ngày {_date_range(check_in, check_out)}"
    label, value = ("nhận", check_in) if check_in else ("trả", check_out)
    day = _parse_date(value)
    return f"đổi ngày {label} phòng thành {f'{day:%d/%m/%Y}' if day else value}"


def _changes(args: dict[str, Any], skip: set[str]) -> str:
    """Liệt kê các trường được sửa: "tên: Phòng Mây, giá 500.000đ/đêm"."""
    parts = []
    for name, value in args.items():
        if name in skip or value is None:
            continue
        if name == "price_per_night":
            parts.append(f"giá {vnd(value)}/đêm")
        elif name == "num_guests":
            parts.append(f"{value} khách")
        else:
            parts.append(f"{_FIELD_LABELS.get(name, name)}: {value}")
    return ", ".join(parts)


def _reason(args: dict[str, Any]) -> str:
    return f" (lý do: {args['reason']})" if args.get("reason") else ""


async def _get_field(client: BackendClient, path: str, field: str, params: dict | None = None) -> Any:
    """Đọc một trường từ backend, None nếu không đọc được."""
    result = await client.get(path, params=params)
    return result.data.get(field) if result.ok and isinstance(result.data, dict) else None


async def _room_label(client: BackendClient, room_id: Any) -> str:
    name = await _get_field(client, f"{API}/rooms/{room_id}", "name")
    return f"phòng {name} (#{room_id})" if name else f"phòng #{room_id}"


async def _room_and_homestay_label(client: BackendClient, room_id: Any) -> str:
    """Kèm tên homestay và tỉnh: nhiều homestay có phòng trùng tên, khách cần thấy để nhận ra nếu trợ lý chọn nhầm."""
    result = await client.get(f"{API}/rooms/{room_id}")
    room = result.data if result.ok and isinstance(result.data, dict) else {}
    label = f"phòng {room['name']} (#{room_id})" if room.get("name") else f"phòng #{room_id}"
    homestay = room.get("homestay")
    return f"{label} của {homestay['name']}, {homestay['province']}" if homestay else label


async def _total_price(client: BackendClient, args: dict[str, Any]) -> Any:
    params = {"checkIn": str(args.get("check_in")), "checkOut": str(args.get("check_out"))}
    return await _get_field(client, f"{API}/rooms/{args.get('room_id')}/availability", "totalPrice", params)


async def _summarize_create_booking(args: dict[str, Any], client: BackendClient) -> str:
    # Tên phòng và tổng tiền không phụ thuộc nhau nên lấy cùng lúc cho nhanh.
    room, total = await asyncio.gather(_room_and_homestay_label(client, args.get("room_id")), _total_price(client, args))
    text = f"Đặt {room} {_date_range(args.get('check_in'), args.get('check_out'))} cho {args.get('num_guests')} khách"
    if total is not None:
        text += f", tổng {vnd(total)}"
    if args.get("note"):
        text += f", ghi chú: {args['note']}"
    return text


def _summarize_update_booking(args: dict[str, Any]) -> str:
    parts = []
    if args.get("check_in") or args.get("check_out"):
        parts.append(_date_change(args.get("check_in"), args.get("check_out")))
    other_changes = _changes(args, skip={"booking_id", "check_in", "check_out"})
    if other_changes:
        parts.append(other_changes)
    return f"Sửa đơn đặt phòng #{args.get('booking_id')}: " + ", ".join(parts)


async def summarize_action(name: str, args: dict, client: BackendClient) -> str:
    if name == "create_booking":
        return await _summarize_create_booking(args, client)
    if name == "update_booking":
        return _summarize_update_booking(args)
    if name == "cancel_booking":
        return f"Hủy đơn đặt phòng #{args.get('booking_id')}{_reason(args)}"
    if name == "create_review":
        return f"Đánh giá đơn đặt phòng #{args.get('booking_id')}: {args.get('rating')}/5 sao, \"{args.get('comment')}\""
    if name == "confirm_booking":
        return f"Xác nhận đơn đặt phòng #{args.get('booking_id')}"
    if name == "reject_booking":
        return f"Từ chối đơn đặt phòng #{args.get('booking_id')}{_reason(args)}"
    if name == "create_homestay":
        return f"Tạo homestay {args.get('name')} tại {args.get('province')} (chờ admin duyệt)"
    if name == "update_homestay":
        return f"Cập nhật homestay #{args.get('homestay_id')}: {_changes(args, {'homestay_id'})}"
    if name == "create_room":
        return (
            f"Thêm phòng {args.get('name')} vào homestay #{args.get('homestay_id')}, "
            f"sức chứa {args.get('capacity')} khách, giá {vnd(args.get('price_per_night') or 0)}/đêm"
        )
    if name == "update_room":
        room = await _room_label(client, args.get("room_id"))
        return f"Cập nhật {room}: {_changes(args, {'room_id'})}"
    if name == "delete_room":
        room = await _room_label(client, args.get("room_id"))
        return f"Xóa {room}"
    return f"Thực hiện {name}"
