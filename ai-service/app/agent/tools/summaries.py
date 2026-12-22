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


async def _load_booking(client: BackendClient, booking_id: Any) -> dict:
    """Đơn đang được nhắc tới, dict rỗng nếu không đọc được (thẻ khi đó chỉ ghi số đơn)."""
    result = await client.get(f"{API}/bookings/{booking_id}")
    return result.data if result.ok and isinstance(result.data, dict) else {}


def _booking_label(booking: dict, booking_id: Any) -> str:
    """Khách nhận ra đơn nhờ mã HS... và tên phòng, không phải nhờ số thứ tự trong database."""
    if not booking.get("code"):
        return f"đơn đặt phòng #{booking_id}"
    room = booking.get("room") or {}
    homestay = (room.get("homestay") or {}).get("name")
    place = ", ".join(name for name in (room.get("name"), homestay) if name)
    return f"đơn {booking['code']}" + (f" ({place})" if place else "")


async def _price_change(client: BackendClient, booking: dict, check_in: str, check_out: str) -> str:
    params = {"checkIn": check_in, "checkOut": check_out, "movingBookingId": booking.get("id")}
    new_price = await _get_field(client, f"{API}/rooms/{booking.get('roomId')}/availability", "totalPrice", params)
    old_price = booking.get("totalPrice")
    if new_price is None or old_price is None:
        return ""
    if new_price == old_price:
        return f"giá giữ nguyên {vnd(old_price)}"
    return f"giá {vnd(old_price)} → {vnd(new_price)}"


async def _summarize_update_booking(args: dict[str, Any], client: BackendClient) -> str:
    booking = await _load_booking(client, args.get("booking_id"))
    parts = []
    note = ""
    if args.get("check_in") or args.get("check_out"):
        if booking:
            check_in = str(args.get("check_in") or booking.get("checkIn"))
            check_out = str(args.get("check_out") or booking.get("checkOut"))
            old_dates = _date_range(booking.get("checkIn"), booking.get("checkOut"))
            parts.append(f"đổi ngày {old_dates} thành {_date_range(check_in, check_out)}")
            parts.append(await _price_change(client, booking, check_in, check_out))
        else:
            parts.append(_date_change(args.get("check_in"), args.get("check_out")))
        if booking.get("status") == "confirmed":
            note = ". Chủ nhà cần đồng ý với ngày mới, trong lúc chờ đơn vẫn giữ ngày cũ"
    parts.append(_changes(args, skip={"booking_id", "check_in", "check_out"}))
    label = _booking_label(booking, args.get("booking_id"))
    return f"Sửa {label}: " + ", ".join(part for part in parts if part) + note


async def _summarize_cancel_booking(args: dict[str, Any], client: BackendClient) -> str:
    booking = await _load_booking(client, args.get("booking_id"))
    text = f"Hủy {_booking_label(booking, args.get('booking_id'))}"
    if booking.get("checkIn"):
        text += f" {_date_range(booking['checkIn'], booking.get('checkOut'))}"
    if booking.get("totalPrice") is not None:
        text += f", tổng {vnd(booking['totalPrice'])}"
    text += _reason(args)
    if booking.get("freeCancellation") is True:
        return text + ". Đơn được hủy ngay, không mất phí"
    if booking.get("freeCancellation") is False:
        return text + ". Đã quá hạn hủy miễn phí nên yêu cầu sẽ gửi cho chủ nhà, đơn chỉ hủy khi chủ nhà đồng ý"
    return text


async def _summarize_booking_action(verb: str, args: dict[str, Any], client: BackendClient) -> str:
    booking = await _load_booking(client, args.get("booking_id"))
    return f"{verb} {_booking_label(booking, args.get('booking_id'))}"


async def summarize_action(name: str, args: dict, client: BackendClient) -> str:
    if name == "create_booking":
        return await _summarize_create_booking(args, client)
    if name == "update_booking":
        return await _summarize_update_booking(args, client)
    if name == "cancel_booking":
        return await _summarize_cancel_booking(args, client)
    if name == "create_review":
        return f"{await _summarize_booking_action('Đánh giá', args, client)}: {args.get('rating')}/5 sao, \"{args.get('comment')}\""
    if name == "confirm_booking":
        return await _summarize_booking_action("Xác nhận", args, client)
    if name == "reject_booking":
        return await _summarize_booking_action("Từ chối", args, client) + _reason(args)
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
