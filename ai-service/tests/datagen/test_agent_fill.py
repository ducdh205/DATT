import json
from argparse import Namespace

import pytest
import yaml

from scripts.datagen.agent_fill import SCHEMAS, dump, ingest
from scripts.datagen.generate import generate_all
from scripts.datagen.llm_cache import CachedLLM
from tests.datagen.test_generate import _dummy, small_config


class NoCallLLM:
    def with_structured_output(self, schema):
        raise AssertionError("cache should answer every call")


def _args(tmp_path):
    cfg = tmp_path / "cfg.yaml"
    cfg.write_text(yaml.safe_dump(small_config().model_dump(mode="json"), allow_unicode=True), "utf-8")
    return Namespace(config=cfg, raw=tmp_path / "raw", seed=42)


def _answer_all(raw):
    answers = raw / "answers"
    answers.mkdir(parents=True, exist_ok=True)
    jobs = list((raw / "pending").glob("*.json"))
    for p in jobs:
        job = json.loads(p.read_text("utf-8"))
        (answers / p.name).write_text(_dummy(SCHEMAS[job["schema"]], job["prompt"]).model_dump_json(), "utf-8")
    return len(jobs)


def test_dump_answer_ingest_rounds_fill_the_whole_cache(tmp_path):
    args = _args(tmp_path)
    rounds = []
    for _ in range(5):
        dump(args)
        n = _answer_all(args.raw)
        rounds.append(n)
        if n == 0:
            break
        assert ingest(args) == 0
    assert rounds[0] > 0 and rounds[-1] == 0
    # rooms/reviews depend on homestay names, so they can only show up after the first round
    assert len(rounds) >= 3

    summary = generate_all(small_config(), CachedLLM(NoCallLLM(), cache_dir=args.raw / "cache"), tmp_path / "out", seed=42)
    assert summary.llm_calls == 0 and summary.homestays == 2
    assert "__pending_" not in (tmp_path / "out" / "homestays.json").read_text("utf-8")


def test_ingest_rejects_answers_that_do_not_match_the_schema(tmp_path):
    args = _args(tmp_path)
    dump(args)
    pending = sorted((args.raw / "pending").glob("*.json"))
    (args.raw / "answers").mkdir(parents=True)
    (args.raw / "answers" / pending[0].name).write_text('{"wrong": 1}', "utf-8")

    assert ingest(args) == 1
    assert pending[0].exists()  # job stays pending
    assert not list((args.raw / "cache").glob("*.json"))


@pytest.mark.parametrize("prompt,expected", [("Viết 8 bài cẩm nang", 8), ('Homestay "X" có 3 phòng theo', 3), ("khác", 12)])
def test_requested_items(prompt, expected):
    from scripts.datagen.agent_fill import _requested_items

    assert _requested_items(prompt) == expected


def test_interrupted_ingest_leaves_no_partial_cache_entry_and_keeps_the_answer(tmp_path, monkeypatch):
    args = _args(tmp_path)
    dump(args)
    assert _answer_all(args.raw) > 0
    cache = args.raw / "cache"
    real_write = type(cache).write_text

    def crash_midway(self, data, *a, **kw):
        if cache in self.parents:  # the process dies after writing half of a cache file
            real_write(self, data[: len(data) // 2], *a, **kw)
            raise KeyboardInterrupt
        return real_write(self, data, *a, **kw)

    monkeypatch.setattr(type(cache), "write_text", crash_midway)
    with pytest.raises(KeyboardInterrupt):
        ingest(args)
    monkeypatch.undo()

    assert list(cache.glob("*")) == []  # neither a half-written entry nor a leftover temp file
    assert len(list((args.raw / "answers").glob("*.json"))) == len(list((args.raw / "pending").glob("*.json")))
    assert ingest(args) == 0  # re-running finishes the job
