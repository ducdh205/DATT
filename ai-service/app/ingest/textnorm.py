"""Text normalisation shared by data cleaning, chunking, sparse encoding and metadata filters.

Vietnamese text copied from macOS often arrives in NFD (base letter + combining marks); without NFC
"Đà Lạt" (NFD) would not equal "Đà Lạt" (NFC) in filters or BM25 tokens.
"""

import html
import re
import unicodedata

_TAG = re.compile(r"<[^>]+>")
_EMPHASIS = re.compile(r"(\*\*|__)")
_SPACES = re.compile(r"[ \t  -​　]+")
_MANY_NEWLINES = re.compile(r"\n{3,}")


def normalize_text(s: str) -> str:
    """NFC, strip HTML tags/entities and markdown emphasis (keep '#' headings), collapse spaces, keep paragraph breaks."""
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
    """Accent-insensitive key: NFD, drop combining marks, đ→d, lowercase, keep only letters/digits."""
    s = unicodedata.normalize("NFD", s or "").replace("đ", "d").replace("Đ", "D")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]", "", s.lower())


CANONICAL_PROVINCES = ["Đà Lạt", "Sa Pa", "Hội An", "Hà Giang", "Phú Quốc", "Ninh Bình", "Mộc Châu", "Vũng Tàu"]
_PROVINCE_BY_KEY = {fold(p): p for p in CANONICAL_PROVINCES}
_ADMIN_PREFIXES = ("thanhpho", "tp", "tinh", "thixa", "huyen", "dao")


def canonical_province(name: str) -> str | None:
    """Map aliases ('Da Lat', 'TP. Đà Lạt', 'dalat', NFD text, ...) to the canonical name; None if unknown."""
    key = fold(name)
    if not key:
        return None
    if key in _PROVINCE_BY_KEY:
        return _PROVINCE_BY_KEY[key]
    for prefix in _ADMIN_PREFIXES:
        if key.startswith(prefix) and key[len(prefix) :] in _PROVINCE_BY_KEY:
            return _PROVINCE_BY_KEY[key[len(prefix) :]]
    return None
