"""Long-term user memory: a small preference profile per user_id in the LangGraph store."""

import logging

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from langgraph.store.base import BaseStore
from pydantic import BaseModel, Field, field_validator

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
    seen: dict[str, None] = {}
    for it in items:
        if it and it not in seen:
            seen[it] = None
    return list(seen)


class UserProfile(BaseModel):
    preferred_provinces: list[str] = Field(default_factory=list, description="Tỉnh/thành khách thích (tối đa 3)")
    budget_per_night: int | None = Field(default=None, description="Ngân sách mỗi đêm (VND)")
    usual_guests: int | None = Field(default=None, description="Số người thường đi")
    notes: list[str] = Field(default_factory=list, description="Yêu cầu lặp lại, mỗi mục ngắn gọn")

    @field_validator("preferred_provinces")
    @classmethod
    def _provinces(cls, v: list[str]) -> list[str]:
        return _dedupe([canonical_province(p) or p.strip() for p in v])[:MAX_PROVINCES]

    @field_validator("notes")
    @classmethod
    def _notes(cls, v: list[str]) -> list[str]:
        return _dedupe([n.strip()[:MAX_NOTE_CHARS] for n in v])[-MAX_NOTES:]


def merge_profiles(current: UserProfile, new: UserProfile) -> UserProfile:
    return UserProfile(
        preferred_provinces=[*new.preferred_provinces, *current.preferred_provinces],  # newest first, capped by the validator
        budget_per_night=new.budget_per_night if new.budget_per_night is not None else current.budget_per_night,
        usual_guests=new.usual_guests if new.usual_guests is not None else current.usual_guests,
        notes=[*current.notes, *new.notes],  # validator keeps the latest 10
    )


async def _get_item(store: BaseStore, namespace: tuple[str, ...], key: str):
    """store.aget, falling back to asearch. AsyncRedisStore's GET query (RediSearch DIALECT 2 phrase on an escaped
    namespace) finds nothing on RediSearch 2.10 (Redis Stack 7.4), while its search query works; the exact
    namespace/key check keeps the prefix search from matching another user's namespace."""
    item = await store.aget(namespace, key)
    if item is not None:
        return item
    for it in await store.asearch(namespace, limit=50):
        if tuple(it.namespace) == namespace and it.key == key:
            return it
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
    """Preferences stated in `recent`, merged into `current`. Any LLM/parse failure → `current` unchanged."""
    convo = "\n".join(f"{'Khách' if m.type == 'human' else 'Trợ lý'}: {m.content}" for m in recent)
    messages = [
        SystemMessage(MEMORY_SYSTEM),
        HumanMessage(f"Hồ sơ hiện có: {current.model_dump_json()}\n\nHội thoại gần nhất:\n{convo}"),
    ]
    try:
        out = await fast_llm.with_structured_output(UserProfile).ainvoke(messages)
        found = out if isinstance(out, UserProfile) else UserProfile.model_validate(out)
    except Exception as e:  # noqa: BLE001
        log.warning("extract_profile failed, keeping the current profile: %s", e)
        return current
    return merge_profiles(current, found)
