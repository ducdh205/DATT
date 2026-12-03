from datetime import date

import pytest
from run_tool_eval import ProviderUnavailable, failed_case, render_case, score_case


def call(name: str, **args) -> dict:
    return {"name": name, "args": args}


def test_render_case_replaces_relative_dates_everywhere():
    case = {
        "id": "g-1",
        "message": "Tìm phòng từ {today+20} đến {today+22}",
        "expect": {"tools": ["search_rooms"], "args": {"search_rooms": {"check_in": "{today+20}", "guests": 2}}},
    }
    out = render_case(case, today=date(2026, 12, 1))
    assert out["message"] == "Tìm phòng từ 2026-12-21 đến 2026-12-23"
    assert out["expect"]["args"]["search_rooms"] == {"check_in": "2026-12-21", "guests": 2}
    assert case["message"].startswith("Tìm phòng từ {today+20}")  # input untouched


def test_tool_ok_when_calls_start_with_expected_sequence():
    assert score_case({"tools": ["search_rooms"]}, [call("search_rooms"), call("get_room_detail")])["tool_ok"] is True


def test_tool_not_ok_for_wrong_tool():
    assert score_case({"tools": ["search_rooms"]}, [call("search_knowledge")])["tool_ok"] is False


def test_two_tool_sequence_must_match_in_order():
    expected = {"tools": ["search_rooms", "check_availability"]}
    assert score_case(expected, [call("search_rooms"), call("check_availability")])["tool_ok"] is True
    assert score_case(expected, [call("check_availability"), call("search_rooms")])["tool_ok"] is False


def test_no_tool_expected_means_no_call_made():
    assert score_case({"tools": []}, [])["tool_ok"] is True
    assert score_case({"tools": []}, [call("search_rooms")])["tool_ok"] is False


def test_args_compare_province_after_canonicalisation():
    expected = {"tools": ["search_rooms"], "args": {"search_rooms": {"province": "Đà Lạt", "guests": 2}}}
    actual = [call("search_rooms", province="Da Lat", guests=2, check_in="2026-12-21")]
    assert score_case(expected, actual) == {"tool_ok": True, "args_ok": True}


def test_args_mismatch_and_missing_tool():
    expected = {"tools": ["search_rooms"], "args": {"search_rooms": {"province": "Đà Lạt", "guests": 2}}}
    assert score_case(expected, [call("search_rooms", province="Sa Pa", guests=2)])["args_ok"] is False
    assert score_case(expected, [call("search_rooms", province="Đà Lạt")])["args_ok"] is False
    assert score_case(expected, [call("search_knowledge", query="x")])["args_ok"] is False


def test_list_args_are_subset_checks():
    expected = {"tools": ["search_rooms"], "args": {"search_rooms": {"amenities": ["bathtub"]}}}
    assert score_case(expected, [call("search_rooms", amenities=["wifi", "bathtub"])])["args_ok"] is True
    assert score_case(expected, [call("search_rooms", amenities=["wifi"])])["args_ok"] is False


def test_self_resolution_counts_escalations_and_thumbs_down():
    from run_tool_eval import self_resolution

    logs = [
        {"userId": 11, "createdAt": "2026-12-03T10:00:10Z", "latencyMs": 8000, "feedback": None},  # approval filed mid-turn
        {"userId": 11, "createdAt": "2026-12-03T11:00:00Z", "latencyMs": 2000, "feedback": -1},
        {"userId": 12, "createdAt": "2026-12-03T10:00:10Z", "latencyMs": 8000, "feedback": 1},  # other user: not escalated
        {"userId": None, "createdAt": "2026-12-03T12:00:00Z", "latencyMs": 500, "feedback": None},
    ]
    approvals = [{"requestedBy": 11, "createdAt": "2026-12-03T10:00:06Z"}, {"requester": {"id": 11}, "createdAt": "2026-12-03T09:00:00Z"}]
    out = self_resolution(logs, approvals)
    assert out == {"turns": 4, "resolved": 2, "escalated": 1, "thumbs_down": 1, "rate": 0.5}


class _Status(Exception):
    def __init__(self, status_code: int, msg: str):
        super().__init__(msg)
        self.status_code = status_code


def test_malformed_tool_call_is_recorded_as_a_failed_case():
    out = failed_case(_Status(400, "tool call validation failed: attempted to call tool 'checkCollider'"))
    assert out["calls"] == [] and out["intent"] is None
    assert out["error"].startswith("_Status: tool call validation failed")


def test_quota_or_outage_stops_the_run_instead_of_scoring_a_failure():
    for exc in (
        _Status(429, "Rate limit reached ... tokens per day (TPD)"),
        _Status(402, "This request would exceed your available credits"),
        _Status(503, "unavailable"),
        ConnectionError("Connection error."),
    ):
        with pytest.raises(ProviderUnavailable):
            failed_case(exc)
