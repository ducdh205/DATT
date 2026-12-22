"""One Vietnamese sentence per pending write action, shown on the confirmation card."""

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


def vnd(n: int | float) -> str:
    return f"{int(n):,}".replace(",", ".") + "đ"


def _d(v: Any) -> date | None:
    if isinstance(v, date):
        return v
    try:
        return date.fromisoformat(str(v))
    except (TypeError, ValueError):
        return None


def _range(check_in: Any, check_out: Any) -> str:
    a, b = _d(check_in), _d(check_out)
    if not (a and b):
        return f"từ {check_in} đến {check_out}"
    start = f"{a:%d/%m}" if a.year == b.year else f"{a:%d/%m/%Y}"
    return f"từ {start} đến {b:%d/%m/%Y}"


def _date_change(check_in: Any, check_out: Any) -> str:
    """An update may move only one end of the stay; name just the date that changes."""
    if check_in and check_out:
        return f"đổi ngày {_range(check_in, check_out)}"
    label, value = ("nhận", check_in) if check_in else ("trả", check_out)
    day = _d(value)
    return f"đổi ngày {label} phòng thành {f'{day:%d/%m/%Y}' if day else value}"


async def _room_label(client: BackendClient, room_id: Any) -> str:
    r = await client.get(f"{API}/rooms/{room_id}")
    name = r.data.get("name") if r.ok and isinstance(r.data, dict) else None
    return f"phòng {name} (#{room_id})" if name else f"phòng #{room_id}"


def _changes(args: dict[str, Any], skip: set[str]) -> str:
    parts = []
    for k, v in args.items():
        if k in skip or v is None:
            continue
        if k == "price_per_night":
            parts.append(f"giá {vnd(v)}/đêm")
        elif k == "num_guests":
            parts.append(f"{v} khách")
        else:
            parts.append(f"{_FIELD_LABELS.get(k, k)}: {v}")
    return ", ".join(parts)


def _reason(args: dict[str, Any]) -> str:
    return f" (lý do: {args['reason']})" if args.get("reason") else ""


async def _total_price(client: BackendClient, args: dict[str, Any]) -> Any:
    params = {"checkIn": str(args.get("check_in")), "checkOut": str(args.get("check_out"))}
    r = await client.get(f"{API}/rooms/{args.get('room_id')}/availability", params=params)
    return r.data.get("totalPrice") if r.ok and isinstance(r.data, dict) else None


async def _summarize_create_booking(args: dict[str, Any], client: BackendClient) -> str:
    # the room name and the price are independent lookups: fetch them at the same time
    room, total = await asyncio.gather(_room_label(client, args.get("room_id")), _total_price(client, args))
    s = f"Đặt {room} {_range(args.get('check_in'), args.get('check_out'))} cho {args.get('num_guests')} khách"
    if total is not None:
        s += f", tổng {vnd(total)}"
    if args.get("note"):
        s += f", ghi chú: {args['note']}"
    return s[0].upper() + s[1:]


async def summarize_action(name: str, args: dict, client: BackendClient) -> str:
    if name == "create_booking":
        return await _summarize_create_booking(args, client)
    if name == "update_booking":
        parts = []
        if args.get("check_in") or args.get("check_out"):
            parts.append(_date_change(args.get("check_in"), args.get("check_out")))
        rest = _changes(args, {"booking_id", "check_in", "check_out"})
        if rest:
            parts.append(rest)
        return f"Sửa đơn đặt phòng #{args.get('booking_id')}: " + ", ".join(parts)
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
