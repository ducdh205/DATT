"""Sở thích lâu dài của từng khách (nơi thích đi, ngân sách...), lưu trong Redis qua `store` của LangGraph."""

import logging

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from langgraph.store.base import BaseStore
from pydantic import BaseModel, Field, field_validator

from app.agent.tools.summaries import vnd
from app.ingest.textnorm import canonical_province
from app.prompts import MEMORY_SYSTEM

log = logging.getLogger(__name__)

PROFILE_KEY = "profile"
MAX_PROVINCES = 3
MAX_NOTES = 10
MAX_NOTE_CHARS = 100


def profile_namespace(user_id: int) -> tuple[str, str]:
    return ("profiles", str(user_id))


def _dedupe(items: list[str]) -> list[str]:
    """Bỏ mục rỗng và mục trùng, giữ nguyên thứ tự."""
    return list(dict.fromkeys(item for item in items if item))


class UserProfile(BaseModel):
    """LLM điền các trường này dựa vào `description`."""

    preferred_provinces: list[str] = Field(default_factory=list, description="Tỉnh/thành khách thích (tối đa 3)")
    budget_per_night: int | None = Field(default=None, description="Ngân sách mỗi đêm (VND)")
    usual_guests: int | None = Field(default=None, description="Số người thường đi")
    notes: list[str] = Field(default_factory=list, description="Yêu cầu lặp lại, mỗi mục ngắn gọn")

    @field_validator("preferred_provinces")
    @classmethod
    def _clean_provinces(cls, names: list[str]) -> list[str]:
        return _dedupe([canonical_province(name) or name.strip() for name in names])[:MAX_PROVINCES]

    @field_validator("notes")
    @classmethod
    def _clean_notes(cls, notes: list[str]) -> list[str]:
        return _dedupe([note.strip()[:MAX_NOTE_CHARS] for note in notes])[-MAX_NOTES:]


def merge_profiles(current: UserProfile, new: UserProfile) -> UserProfile:
    """Thông tin mới được ưu tiên. UserProfile tự cắt bớt khi danh sách quá dài."""
    return UserProfile(
        preferred_provinces=[*new.preferred_provinces, *current.preferred_provinces],
        budget_per_night=new.budget_per_night if new.budget_per_night is not None else current.budget_per_night,
        usual_guests=new.usual_guests if new.usual_guests is not None else current.usual_guests,
        notes=[*current.notes, *new.notes],
    )


async def _get_item(store: BaseStore, namespace: tuple[str, ...], key: str):
    """Đọc một mục trong store.

    Với bản Redis đang dùng (Redis Stack 7.4), aget không tìm thấy dữ liệu dù dữ liệu có thật, nên phải tìm thêm
    bằng asearch. asearch tìm theo phần đầu của tên, nên cần so lại cho đúng, tránh lấy nhầm hồ sơ của người khác."""
    item = await store.aget(namespace, key)
    if item is not None:
        return item
    for found in await store.asearch(namespace, limit=50):
        if tuple(found.namespace) == namespace and found.key == key:
            return found
    return None


async def load_profile(store: BaseStore, user_id: int) -> UserProfile:
    item = await _get_item(store, profile_namespace(user_id), PROFILE_KEY)
    if item is None:
        return UserProfile()
    try:
        return UserProfile.model_validate(item.value)
    except ValueError:
        log.warning("ignoring malformed profile of user %s", user_id)
        return UserProfile()


async def save_profile(store: BaseStore, user_id: int, profile: UserProfile) -> None:
    await store.aput(profile_namespace(user_id), PROFILE_KEY, profile.model_dump())


async def extract_profile(fast_llm: BaseChatModel, current: UserProfile, recent: list[BaseMessage]) -> UserProfile:
    """Nhờ LLM tìm sở thích mới trong các tin nhắn gần đây. LLM lỗi thì giữ nguyên hồ sơ cũ."""
    conversation = "\n".join(f"{'Khách' if message.type == 'human' else 'Trợ lý'}: {message.content}" for message in recent)
    messages = [
        SystemMessage(MEMORY_SYSTEM),
        HumanMessage(f"Hồ sơ hiện có: {current.model_dump_json()}\n\nHội thoại gần nhất:\n{conversation}"),
    ]
    try:
        output = await fast_llm.with_structured_output(UserProfile).ainvoke(messages)
        found = output if isinstance(output, UserProfile) else UserProfile.model_validate(output)
    except Exception as error:  # noqa: BLE001
        log.warning("extract_profile failed, keeping the current profile: %s", error)
        return current
    return merge_profiles(current, found)


def describe_profile(profile: dict | None) -> str:
    """Câu tóm tắt sở thích để đưa vào prompt, chuỗi rỗng nếu chưa biết gì."""
    if not profile:
        return ""
    parts = []
    if profile.get("preferred_provinces"):
        parts.append("khu vực ưa thích: " + ", ".join(profile["preferred_provinces"]))
    if profile.get("budget_per_night"):
        parts.append(f"ngân sách khoảng {vnd(profile['budget_per_night'])}/đêm")
    if profile.get("usual_guests"):
        parts.append(f"thường đi {profile['usual_guests']} người")
    if profile.get("notes"):
        parts.append("ghi chú: " + "; ".join(profile["notes"]))
    if not parts:
        return ""
    return "Sở thích đã biết của khách: " + "; ".join(parts) + "."
