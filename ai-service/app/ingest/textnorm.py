"""Chuẩn hóa chữ tiếng Việt.

Cùng một chữ "ạ" có hai cách lưu: một ký tự (NFC), hoặc "a" + dấu nặng (NFD, hay gặp khi chép từ macOS).
Nhìn giống nhau nhưng máy so sánh thì khác nhau, nên phải đổi hết về NFC.
"""

import html
import re
import unicodedata

_TAG = re.compile(r"<[^>]+>")
_EMPHASIS = re.compile(r"(\*\*|__)")
_SPACES = re.compile(r"[ \t  -​　]+")
_MANY_NEWLINES = re.compile(r"\n{3,}")


def normalize_text(s: str) -> str:
    """Bỏ thẻ HTML, dấu in đậm và khoảng trắng thừa. Giữ tiêu đề # và các đoạn văn."""
    s = unicodedata.normalize("NFC", s or "")
    s = _TAG.sub(" ", s)
    s = html.unescape(s)
    s = _EMPHASIS.sub("", s)
    s = s.replace("\r\n", "\n").replace("\r", "\n")
    lines = [_SPACES.sub(" ", line).strip() for line in s.split("\n")]
    s = "\n".join(lines)
    s = _MANY_NEWLINES.sub("\n\n", s)
    return unicodedata.normalize("NFC", s.strip())


def fold(s: str) -> str:
    """Bỏ dấu, viết thường, chỉ giữ chữ và số: "TP. Đà Lạt" → "tpdalat"."""
    s = unicodedata.normalize("NFD", s or "").replace("đ", "d").replace("Đ", "D")
    s = "".join(character for character in s if not unicodedata.combining(character))
    return re.sub(r"[^a-z0-9]", "", s.lower())


CANONICAL_PROVINCES = ["Đà Lạt", "Sa Pa", "Hội An", "Hà Giang", "Phú Quốc", "Ninh Bình", "Mộc Châu", "Vũng Tàu"]
_PROVINCE_BY_KEY = {fold(province): province for province in CANONICAL_PROVINCES}
_ADMIN_PREFIXES = ("thanhpho", "tp", "tinh", "thixa", "huyen", "dao")


def canonical_province(name: str) -> str | None:
    """Tên tỉnh viết thống nhất: 'Da Lat', 'TP. Đà Lạt', 'dalat' đều thành 'Đà Lạt'. Tỉnh lạ thì trả về None."""
    key = fold(name)
    if key in _PROVINCE_BY_KEY:
        return _PROVINCE_BY_KEY[key]
    for prefix in _ADMIN_PREFIXES:
        without_prefix = key.removeprefix(prefix)
        if without_prefix in _PROVINCE_BY_KEY:
            return _PROVINCE_BY_KEY[without_prefix]
    return None
