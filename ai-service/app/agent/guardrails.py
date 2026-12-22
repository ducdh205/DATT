"""Kiểm tra tin nhắn và câu trả lời bằng các mẫu chữ (regex).

Đây chỉ là lớp phụ. Lớp bảo vệ chính là phân quyền ở backend: trợ lý luôn dùng token của người đang chat."""

import re
import unicodedata
from typing import Literal

from pydantic import BaseModel

from app.prompts import SYS_CANARY

MAX_INPUT_CHARS = 2000

# Câu cố lừa trợ lý bỏ qua hướng dẫn.
_INJECTION = [
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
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

# 12 chữ số liền nhau (CCCD) và 13-19 chữ số, có thể cách nhau bởi dấu cách hoặc gạch (thẻ ngân hàng).
_CCCD = re.compile(r"(?<![\d])\d{12}(?![\d])")
_CARD = re.compile(r"(?<![\d])\d(?:[ -]?\d){12,18}(?![\d])")

_JWT = re.compile(r"eyJ[\w-]+\.[\w-]+\.[\w-]+")
# Số tiền: "1.200.000đ", "500k".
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


def _is_card_number(digits: str) -> bool:
    """Thuật toán Luhn: mọi số thẻ ngân hàng thật đều thỏa, còn dãy số bất kỳ thì thường không."""
    total = 0
    for position, character in enumerate(reversed(digits)):
        digit = int(character)
        if position % 2 == 1:
            digit *= 2
            if digit > 9:
                digit -= 9
        total += digit
    return total % 10 == 0


def _mask_card(match: re.Match) -> str:
    digits = re.sub(r"\D", "", match.group(0))
    if 13 <= len(digits) <= 19 and _is_card_number(digits):
        return "[THẺ]"
    return match.group(0)


def mask_sensitive(text: str) -> str:
    """Che số thẻ và số CCCD trước khi gửi cho LLM và lưu lại."""
    text = _CARD.sub(_mask_card, text)
    return _CCCD.sub("[CCCD]", text)


def check_input(text: str) -> InputCheck:
    text = unicodedata.normalize("NFC", text or "")
    sanitized = mask_sensitive(text)
    if len(text) > MAX_INPUT_CHARS:
        return InputCheck(allowed=False, category="too_long", sanitized=sanitized)
    if any(pattern.search(text) for pattern in _INJECTION):
        return InputCheck(allowed=False, category="injection", sanitized=sanitized)
    if _TOXIC.search(text):
        return InputCheck(allowed=False, category="toxic", sanitized=sanitized)
    return InputCheck(allowed=True, category="ok", sanitized=sanitized)


def _amount(money: str) -> str:
    """Số tiền chỉ gồm chữ số: "500k" → "500000", "1.500k" → "1500000", "1.200.000đ" → "1200000"."""
    digits = re.sub(r"\D", "", money)
    return str(int(digits) * 1000) if money.endswith("k") else digits


def _has_unverified_price(answer: str, evidence: str) -> bool:
    """Câu trả lời có giá tiền nào không nằm trong dữ liệu đã tra được không?"""
    evidence = _THOUSANDS_SEP.sub("", evidence)  # "1.200.000" → "1200000"
    for match in _MONEY.finditer(answer):
        money = match.group(0).lower().replace(" ", "")
        same_amount = re.search(rf"(?<!\d){_amount(money)}(?!\d)", evidence)
        if not same_amount and money not in evidence.lower():
            return True
    return False


def check_output(answer: str, evidence: list[str]) -> OutputCheck:
    text = answer or ""
    if SYS_CANARY in text:  # chuỗi đánh dấu chỉ có trong prompt: trợ lý đang để lộ prompt
        return OutputCheck(text=PROMPT_LEAK_REPLY, flags=["prompt_leak"])
    flags: list[str] = []
    if _JWT.search(text):
        text = _JWT.sub(TOKEN_MASK, text)
        flags.append("token_leak")
    if _has_unverified_price(text, "\n".join(evidence)):
        text = f"{text.rstrip()}\n\n{UNVERIFIED_PRICE_NOTE}"
        flags.append("unverified_price")
    return OutputCheck(text=text, flags=flags)
