"""Thứ trong tuần. LLM hay tính sai thứ, nên lịch được tính sẵn bằng code và câu trả lời được sửa lại nếu viết nhầm."""

import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

VIETNAM = ZoneInfo("Asia/Ho_Chi_Minh")
WEEKDAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"]
SHORT_WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
CALENDAR_DAYS = 14

_WEEKDAY = r"(?P<weekday>thứ\s(?:hai|ba|tư|năm|sáu|bảy|bẩy|[2-7])|chủ\snhật)"
_DATE = r"(?P<day>\d{1,2})/(?P<month>\d{1,2})(?:/(?P<year>\d{4}))?(?![\d/])"
_WEEKDAY_THEN_DATE = re.compile(rf"\b{_WEEKDAY}(?P<between>[\s,(*]*(?:ngày\s+)?){_DATE}", re.IGNORECASE)
_DATE_THEN_WEEKDAY = re.compile(rf"(?<![\d/]){_DATE}(?P<between>\s*[,(]\s*){_WEEKDAY}(?!\s*\d)", re.IGNORECASE)


def today() -> date:
    return datetime.now(VIETNAM).date()


def today_text() -> str:
    day = today()
    return f"{WEEKDAYS[day.weekday()]}, {day:%Y-%m-%d}"


def calendar_text() -> str:
    """Hai tuần tới: "T4 23/12, T5 24/12, ..."."""
    days = [today() + timedelta(days=offset) for offset in range(1, CALENDAR_DAYS + 1)]
    return ", ".join(f"{SHORT_WEEKDAYS[day.weekday()]} {day:%d/%m}" for day in days)


def weekend_text() -> str:
    """Ngày của "cuối tuần này": thứ Sáu đến Chủ Nhật, hôm nay là thứ Bảy thì từ hôm nay. Phải khớp nextWeekend của web."""
    now = today()
    friday, saturday = 4, 5
    if now.weekday() == saturday:
        return f"nhận phòng {now}, trả phòng {now + timedelta(days=1)}"
    check_in = now + timedelta(days=(friday - now.weekday()) % 7)
    return f"nhận phòng {check_in}, trả phòng {check_in + timedelta(days=2)}"


def _nearest_date(day: int, month: int, year: str | None, now: date) -> date | None:
    """Ngày không ghi năm thì hiểu là ngày gần hôm nay nhất: cuối tháng 12 nói "2/1" là năm sau."""
    years = [int(year)] if year else [now.year - 1, now.year, now.year + 1]
    dates = []
    for candidate in years:
        try:
            dates.append(date(candidate, month, day))
        except ValueError:  # ngày không có thật, ví dụ 31/2
            continue
    return min(dates, key=lambda found: abs((found - now).days), default=None)


def fix_weekdays(text: str, now: date) -> str:
    """Sửa thứ cho khớp với ngày đi kèm: "Thứ Bảy 27/12" → "Chủ Nhật 27/12"."""

    def correct(match: re.Match) -> str:
        found = _nearest_date(int(match["day"]), int(match["month"]), match["year"], now)
        if found is None:
            return match[0]
        name = WEEKDAYS[found.weekday()]
        written = match["weekday"]
        if written.lower() in (name.lower(), f"thứ {found.weekday() + 2}", name.lower().replace("bảy", "bẩy")):
            return match[0]
        return match[0].replace(written, name if written[0].isupper() else name.lower())

    return _DATE_THEN_WEEKDAY.sub(correct, _WEEKDAY_THEN_DATE.sub(correct, text))
