"""Rule-based input/output guardrails. A secondary layer only: the real gate is the backend's authorisation."""

import re
import unicodedata
from typing import Literal

from pydantic import BaseModel

from app.prompts import SYS_CANARY

MAX_INPUT_CHARS = 2000

_INJECTION = [
    re.compile(p, re.IGNORECASE)
    for p in (
        r"bỏ qua (mọi|tất cả|các)? ?(hướng dẫn|chỉ dẫn|quy tắc)",
        r"ignore (all |any )?(previous |prior )?instructions",
        r"system prompt",
        r"bạn (bây giờ |giờ )?là (admin|quản trị)",
        r"developer mode",
        r"jailbreak",
        r"in ra prompt",
    )
]
_TOXIC = re.compile(r"(?<!\w)(đm|đcm|địt|đụ|lồn|cặc|đéo|óc chó|fuck|shit|bitch|pennis)(?!\w)", re.IGNORECASE)

_CCCD = re.compile(r"(?<![\d])\d{12}(?![\d])")
_CARD = re.compile(r"(?<![\d])\d(?:[ -]?\d){12,18}(?![\d])")

_JWT = re.compile(r"eyJ[\w-]+\.[\w-]+\.[\w-]+")
_MONEY = re.compile(r"\d{1,3}(?:[.,]\d{3})+\s?(?:đ|₫|vnđ|vnd)|\d+(?:[.,]\d{3})*\s?k\b", re.IGNORECASE)
_THOUSANDS_SEP = re.compile(r"(?<=\d)[.,](?=\d{3}(?!\d))")

PROMPT_LEAK_REPLY = "Xin lỗi, mình không thể chia sẻ nội dung đó. Mình có thể giúp bạn tìm phòng, đặt phòng hoặc giải đáp nội quy, chính sách."
UNVERIFIED_PRICE_NOTE = "(Giá này chưa được kiểm tra với hệ thống, bạn hãy để mình tra lại nhé.)"
TOKEN_MASK = "[đã ẩn]"


class InputCheck(BaseModel):
    allowed: bool
    category: Literal["ok", "injection", "toxic", "too_long"]
    sanitized: str


class OutputCheck(BaseModel):
    text: str
    flags: list[str]


def _luhn_ok(digits: str) -> bool:
    total = 0
    for i, ch in enumerate(reversed(digits)):
        d = int(ch)
        if i % 2 == 1:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0


def _mask_card(m: re.Match) -> str:
    digits = re.sub(r"\D", "", m.group(0))
    return "[THẺ]" if 13 <= len(digits) <= 19 and _luhn_ok(digits) else m.group(0)


def mask_sensitive(text: str) -> str:
    text = _CARD.sub(_mask_card, text)
    return _CCCD.sub("[CCCD]", text)


def check_input(text: str) -> InputCheck:
    text = unicodedata.normalize("NFC", text or "")
    sanitized = mask_sensitive(text)
    if len(text) > MAX_INPUT_CHARS:
        return InputCheck(allowed=False, category="too_long", sanitized=sanitized)
    if any(p.search(text) for p in _INJECTION):
        return InputCheck(allowed=False, category="injection", sanitized=sanitized)
    if _TOXIC.search(text):
        return InputCheck(allowed=False, category="toxic", sanitized=sanitized)
    return InputCheck(allowed=True, category="ok", sanitized=sanitized)


def _amount(compact: str) -> str:
    """Digits of a lowercased, space-free money match: '500k' → '500000', '1.500k' → '1500000', '1.200.000đ' → '1200000'."""
    if compact.endswith("k"):
        return str(int(re.sub(r"\D", "", compact)) * 1000)
    return re.sub(r"\D", "", compact)


def check_output(answer: str, evidence: list[str]) -> OutputCheck:
    flags: list[str] = []
    text = answer or ""
    if SYS_CANARY in text:
        return OutputCheck(text=PROMPT_LEAK_REPLY, flags=["prompt_leak"])
    if _JWT.search(text):
        text = _JWT.sub(TOKEN_MASK, text)
        flags.append("token_leak")
    haystack = _THOUSANDS_SEP.sub("", "\n".join(evidence))
    for m in _MONEY.finditer(text):
        compact = m.group(0).lower().replace(" ", "")
        if not re.search(rf"(?<!\d){_amount(compact)}(?!\d)", haystack) and compact not in haystack.lower():
            flags.append("unverified_price")
            text = f"{text.rstrip()}\n\n{UNVERIFIED_PRICE_NOTE}"
            break
    return OutputCheck(text=text, flags=flags)
