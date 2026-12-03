import json

import pytest

import common
from common import ResultWriter, with_retry


class FakeStatusError(Exception):
    def __init__(self, status_code: int):
        super().__init__(f"HTTP {status_code}")
        self.status_code = status_code


def test_result_writer_skips_ids_already_written(tmp_path):
    path = tmp_path / "out.jsonl"
    w = ResultWriter(path)
    for i in ("1", "2"):
        w.write({"id": i, "score": 1})

    again = ResultWriter(path)
    todo = [row for row in ({"id": "1"}, {"id": "2"}, {"id": "3"}) if not again.done(row["id"])]
    assert [r["id"] for r in todo] == ["3"]
    again.write({"id": "3", "score": 0})
    lines = [json.loads(x) for x in path.read_text("utf-8").splitlines()]
    assert [r["id"] for r in lines] == ["1", "2", "3"]
    assert [r["id"] for r in ResultWriter(path).rows()] == ["1", "2", "3"]


def test_with_retry_backs_off_on_429_then_returns(monkeypatch):
    sleeps: list[float] = []
    monkeypatch.setattr(common, "sleep", sleeps.append)
    calls = {"n": 0}

    def flaky():
        calls["n"] += 1
        if calls["n"] < 3:
            raise FakeStatusError(429)
        return "ok"

    assert with_retry(flaky) == "ok"
    assert calls["n"] == 3
    assert len(sleeps) == 2 and sleeps[1] > sleeps[0]


def test_with_retry_does_not_retry_client_errors(monkeypatch):
    monkeypatch.setattr(common, "sleep", lambda s: None)
    calls = {"n": 0}

    def bad():
        calls["n"] += 1
        raise FakeStatusError(400)

    with pytest.raises(FakeStatusError):
        with_retry(bad)
    assert calls["n"] == 1


def test_with_retry_gives_up_after_max_attempts(monkeypatch):
    monkeypatch.setattr(common, "sleep", lambda s: None)
    calls = {"n": 0}

    def down():
        calls["n"] += 1
        raise FakeStatusError(503)

    with pytest.raises(FakeStatusError):
        with_retry(down, max_attempts=4)
    assert calls["n"] == 4


def test_retry_after_parses_provider_hint():
    from common import retry_after_seconds

    assert retry_after_seconds(Exception("Rate limit ... Please try again in 2m0.096s. Need more")) == pytest.approx(120.096)
    assert retry_after_seconds(Exception("Please try again in 49.68s.")) == pytest.approx(49.68)
    assert retry_after_seconds(Exception("Please try again in 1h2m3s")) == pytest.approx(3723)
    assert retry_after_seconds(Exception("Please try again in 850ms")) == pytest.approx(0.85)
    assert retry_after_seconds(Exception("Request timed out.")) is None
