from app.prompts import (
    AGENT_SYSTEM,
    CHITCHAT_SYSTEM,
    MEMORY_SYSTEM,
    PERSONA,
    PROMPT_VERSION,
    RAG_SYSTEM,
    REWRITE_SYSTEM,
    ROUTER_SYSTEM,
    SYS_CANARY,
)

AGENT_FORMATTED = AGENT_SYSTEM.format(canary=SYS_CANARY, today="2026-12-04", calendar="T7 05/12", weekend="nhận phòng 2026-12-04, trả phòng 2026-12-06", role="guest", profile="")


def test_prompt_version_is_v7():
    assert PROMPT_VERSION == "v8"


def test_persona_names_the_assistant_duc():
    assert "Đức" in PERSONA


def test_guest_facing_prompts_carry_the_persona():
    for prompt in (RAG_SYSTEM, CHITCHAT_SYSTEM, AGENT_FORMATTED):
        assert PERSONA in prompt


def test_internal_prompts_are_unchanged_by_the_persona():
    for prompt in (REWRITE_SYSTEM, MEMORY_SYSTEM, ROUTER_SYSTEM):
        assert PERSONA not in prompt


def test_every_prompt_keeps_the_canary():
    for prompt in (REWRITE_SYSTEM, RAG_SYSTEM, MEMORY_SYSTEM, ROUTER_SYSTEM, CHITCHAT_SYSTEM, AGENT_FORMATTED):
        assert SYS_CANARY in prompt
