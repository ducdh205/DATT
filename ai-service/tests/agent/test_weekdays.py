from datetime import date

import pytest
from langchain_core.messages import AIMessage, HumanMessage

from app.agent import weekdays
from app.agent.router import RouteDecision
from app.agent.weekdays import calendar_text, fix_weekdays, weekend_text
from tests.agent.graph_helpers import cfg, make

NOW = date(2026, 12, 22)  # Thứ Ba


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Thứ Bảy 27/12", "Chủ Nhật 27/12"),
        ("từ thứ bảy, ngày 27/12 nhé", "từ chủ nhật, ngày 27/12 nhé"),
        ("**Thứ 7** (27/12/2026)", "**Chủ Nhật** (27/12/2026)"),
        ("27/12 (Thứ Bảy)", "27/12 (Chủ Nhật)"),
        ("Thứ Bảy 26/12 đến Chủ nhật 27/12", "Thứ Bảy 26/12 đến Chủ nhật 27/12"),  # đúng thì để yên
        ("thứ 7 26/12", "thứ 7 26/12"),
        ("Thứ Hai 2/1", "Thứ Bảy 2/1"),  # không ghi năm: ngày gần nhất là năm sau
        ("Thứ Hai 31/2", "Thứ Hai 31/2"),  # ngày không có thật
        ("giá cuối tuần áp dụng đêm thứ Sáu", "giá cuối tuần áp dụng đêm thứ Sáu"),
    ],
)
def test_the_weekday_is_corrected_to_match_the_date(text, expected):
    assert fix_weekdays(text, NOW) == expected


def test_the_calendar_covers_the_next_two_weeks(monkeypatch):
    monkeypatch.setattr(weekdays, "today", lambda: NOW)
    assert calendar_text().startswith("T4 23/12, T5 24/12, T6 25/12, T7 26/12, CN 27/12, T2 28/12")
    assert calendar_text().endswith("T3 05/01")


@pytest.mark.parametrize(
    ("now", "expected"),
    [
        (date(2026, 12, 22), "nhận phòng 2026-12-25, trả phòng 2026-12-27"),  # Thứ Ba
        (date(2026, 12, 25), "nhận phòng 2026-12-25, trả phòng 2026-12-27"),  # Thứ Sáu
        (date(2026, 12, 26), "nhận phòng 2026-12-26, trả phòng 2026-12-27"),  # Thứ Bảy
        (date(2026, 12, 27), "nhận phòng 2027-01-01, trả phòng 2027-01-03"),  # Chủ Nhật
    ],
)
def test_this_weekend_is_the_same_as_on_the_website(monkeypatch, now, expected):
    """Phải khớp nextWeekend trong frontend/src/lib/stay.ts."""
    monkeypatch.setattr(weekdays, "today", lambda: now)
    assert weekend_text() == expected


async def test_the_agent_is_told_the_dates_of_this_weekend(monkeypatch):
    monkeypatch.setattr(weekdays, "today", lambda: NOW)
    harness = make(main=[AIMessage("Bạn muốn đi đâu?")], fast=[RouteDecision(intent="action")])
    await harness.graph.ainvoke({"messages": [HumanMessage("tìm phòng cuối tuần này")]}, cfg())
    assert "nhận phòng 2026-12-25, trả phòng 2026-12-27" in harness.main.calls[0][0].content


async def test_a_wrong_weekday_never_reaches_the_guest():
    harness = make(main=[AIMessage("Hẹn bạn Thứ Hai 27/12/2026.")], fast=[RouteDecision(intent="chitchat")])
    out = await harness.graph.ainvoke({"messages": [HumanMessage("chào")]}, cfg())
    assert out["messages"][-1].content == "Hẹn bạn Chủ Nhật 27/12/2026."
