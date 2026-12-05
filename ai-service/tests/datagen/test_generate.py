import json
from datetime import date
from pathlib import Path

from langchain_core.runnables import RunnableLambda
from pydantic import BaseModel

from scripts.datagen.generate import GenConfig, generate_all
from scripts.datagen.llm_cache import CachedLLM
from scripts.datagen.models import (
    BookingRec,
    HomestayRec,
    KnowledgeDocRec,
    ReviewRec,
    RoomRec,
    UserRec,
)

FILES = {
    "users": UserRec,
    "homestays": HomestayRec,
    "rooms": RoomRec,
    "bookings": BookingRec,
    "reviews": ReviewRec,
    "knowledge_docs": KnowledgeDocRec,
}


def _dummy(schema: type[BaseModel], prompt: str):
    """Schema-valid instance: strings are long Vietnamese-ish text, lists hold 3 items."""
    values = {}
    for name, field in schema.model_fields.items():
        ann = field.annotation
        origin = getattr(ann, "__origin__", None)
        if origin is list:
            (item,) = ann.__args__
            if isinstance(item, type) and issubclass(item, BaseModel):
                values[name] = [_dummy(item, f"{prompt}#{i}") for i in range(3)]
            else:
                values[name] = [f"Nội dung {name} số {i} cho {abs(hash(prompt)) % 997}, đủ dài để qua bước làm sạch dữ liệu." for i in range(3)]
        else:
            values[name] = f"{name}: nội dung tiếng Việt mẫu {abs(hash(prompt)) % 9973}, viết đủ dài để không bị loại vì quá ngắn."
    return schema(**values)


class FakeStructuredLLM:
    """Stands in for a chat model: with_structured_output(schema) → runnable returning a valid instance."""

    def __init__(self):
        self.calls = 0

    def with_structured_output(self, schema):
        def run(prompt):
            self.calls += 1
            return _dummy(schema, str(prompt))

        return RunnableLambda(run)


def small_config() -> GenConfig:
    return GenConfig(
        provinces=["Đà Lạt"],
        homestays_per_province=2,
        rooms_per_homestay=(2, 3),
        hosts=2,
        guests=3,
        bookings=12,
        past_share=0.7,
        review_rate=0.9,
        faq=2,
        guides_per_province=2,
        policies=1,
        reference_date=date(2026, 12, 1),
        booking_window=(date(2026, 6, 1), date(2027, 3, 31)),
    )


def _load(out: Path) -> dict[str, list]:
    return {name: [model.model_validate(r) for r in json.loads((out / f"{name}.json").read_text("utf-8"))] for name, model in FILES.items()}


def test_generate_small_dataset_is_valid_and_reproducible(tmp_path):
    cache = tmp_path / "cache"
    fake = FakeStructuredLLM()
    summary = generate_all(small_config(), CachedLLM(fake, cache_dir=cache), tmp_path / "run1", seed=42)
    assert fake.calls > 0

    data = _load(tmp_path / "run1")
    assert len(data["homestays"]) == 2
    assert 4 <= len(data["rooms"]) <= 6
    assert summary.homestays == 2 and summary.rooms == len(data["rooms"])
    roles = [u.role for u in data["users"]]
    assert roles.count("admin") == 1 and roles.count("host") == 2 and roles.count("guest") == 3
    # FAQ 2 + guides 2 + policy 1
    assert len(data["knowledge_docs"]) == 5

    # every review points at a completed booking
    bookings = {b.id: b for b in data["bookings"]}
    assert data["reviews"], "expected some reviews"
    for r in data["reviews"]:
        assert bookings[r.booking_id].status == "completed"

    # no overlapping active bookings on the same room; capacity respected
    rooms = {r.id: r for r in data["rooms"]}
    by_room: dict[int, list[BookingRec]] = {}
    for b in data["bookings"]:
        assert b.num_guests <= rooms[b.room_id].capacity
        assert b.check_out > b.check_in
        if b.status in ("pending", "confirmed", "completed"):
            by_room.setdefault(b.room_id, []).append(b)
    for bs in by_room.values():
        bs.sort(key=lambda b: b.check_in)
        for a, b in zip(bs, bs[1:]):
            assert a.check_out <= b.check_in

    # prices: 250k–3M, multiples of 50k
    for r in data["rooms"]:
        assert 250_000 <= r.price_per_night <= 3_000_000 and r.price_per_night % 50_000 == 0

    # second run, same seed, warm cache → identical files and zero LLM calls
    fake2 = FakeStructuredLLM()
    generate_all(small_config(), CachedLLM(fake2, cache_dir=cache), tmp_path / "run2", seed=42)
    assert fake2.calls == 0
    for name in FILES:
        assert (tmp_path / "run1" / f"{name}.json").read_bytes() == (tmp_path / "run2" / f"{name}.json").read_bytes()


def test_cached_llm_keys_on_prompt_and_schema(tmp_path):
    class A(BaseModel):
        text: str

    class B(BaseModel):
        text: str
        extra: str

    fake = FakeStructuredLLM()
    llm = CachedLLM(fake, cache_dir=tmp_path)
    a1 = llm.generate("xin chào", A)
    a2 = llm.generate("xin chào", A)
    assert a1 == a2 and fake.calls == 1
    llm.generate("xin chào", B)
    llm.generate("tạm biệt", A)
    assert fake.calls == 3


def test_generate_many_keeps_order_and_matches_sequential(tmp_path):
    class A(BaseModel):
        text: str

    jobs = [(f"câu {i}", A) for i in range(10)]
    par = CachedLLM(FakeStructuredLLM(), cache_dir=tmp_path / "par").generate_many(jobs, workers=4)
    seq = [CachedLLM(FakeStructuredLLM(), cache_dir=tmp_path / "seq").generate(p, s) for p, s in jobs]
    assert par == seq


def test_parallel_generation_gives_identical_files(tmp_path):
    seq_cfg = small_config()
    par_cfg = small_config().model_copy(update={"workers": 4})
    cache = tmp_path / "cache"
    generate_all(seq_cfg, CachedLLM(FakeStructuredLLM(), cache_dir=cache), tmp_path / "seq", seed=7)
    fake = FakeStructuredLLM()
    generate_all(par_cfg, CachedLLM(fake, cache_dir=cache), tmp_path / "par", seed=7)
    assert fake.calls == 0  # same prompts → all served from cache
    for name in FILES:
        assert (tmp_path / "seq" / f"{name}.json").read_bytes() == (tmp_path / "par" / f"{name}.json").read_bytes()


def test_demo_accounts_have_easy_logins():
    import random

    from scripts.datagen.generate import make_users

    users = make_users(GenConfig(), random.Random(42))
    by_email = {u.email: u.role for u in users}
    assert by_email["admin@gmail.com"] == "admin"
    assert by_email["chunha@gmail.com"] == "host"
    assert by_email["khach@gmail.com"] == "guest"
    assert "host2@homestay.local" in by_email
