"""Generate the synthetic dataset: data/generated/{users,homestays,rooms,bookings,reviews,knowledge_docs}.json.

Structured fields come from random.Random(seed); only free text comes from the (cached) LLM, so
`generate --config ...` reproduces byte-identical files once the cache is warm.

    uv run python -m scripts.datagen.generate --config ../data/generate_config.yaml
"""

from __future__ import annotations

import argparse
import json
import math
import random
import string
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel, Field

from scripts.datagen import prompts as P
from scripts.datagen.llm_cache import CachedLLM
from scripts.datagen.models import BookingRec, HomestayRec, KnowledgeDocRec, ReviewRec, RoomRec, UserRec

# Approximate centres; homestays get a small random offset.
PROVINCES: dict[str, dict[str, Any]] = {
    "Đà Lạt": {"lat": 11.9404, "lng": 108.4583, "kind": "mountain"},
    "Sa Pa": {"lat": 22.3364, "lng": 103.8438, "kind": "mountain"},
    "Hội An": {"lat": 15.8801, "lng": 108.3380, "kind": "coast"},
    "Hà Giang": {"lat": 22.8233, "lng": 104.9836, "kind": "mountain"},
    "Phú Quốc": {"lat": 10.2899, "lng": 103.9840, "kind": "coast"},
    "Ninh Bình": {"lat": 20.2506, "lng": 105.9745, "kind": "countryside"},
    "Mộc Châu": {"lat": 20.8446, "lng": 104.6370, "kind": "mountain"},
    "Vũng Tàu": {"lat": 10.3460, "lng": 107.0843, "kind": "coast"},
}

COMMON_AMENITIES = ["wifi", "parking", "kitchen", "bbq", "pet_friendly", "air_conditioning", "breakfast", "washing_machine", "balcony", "pool"]
VIEW_BY_KIND = {"mountain": "mountain_view", "coast": "sea_view", "countryside": "mountain_view"}

FAMILY = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương"]
MIDDLE = ["Văn", "Thị", "Minh", "Ngọc", "Thanh", "Quốc", "Gia", "Hải", "Thu", "Đức", "Bảo", "Khánh"]
GIVEN = ["An", "Bình", "Châu", "Dũng", "Giang", "Hà", "Hùng", "Lan", "Linh", "Long", "Mai", "Nam", "Nga", "Phúc", "Quân", "Sơn", "Tâm", "Thảo", "Trang", "Tuấn", "Vy", "Yến"]

REVIEWS_PER_CALL = 12  # keep each LLM call small
POLICIES_PER_CALL = 5

BOOKING_NOTES = [None, None, None, "Nhận phòng muộn khoảng 21h", "Có trẻ nhỏ đi cùng", "Cần thêm một chăn", "Kỷ niệm ngày cưới", "Đi xe máy, cần chỗ để xe"]


class GenConfig(BaseModel):
    provinces: list[str] = list(PROVINCES)
    homestays_per_province: int = 12
    rooms_per_homestay: tuple[int, int] = (2, 4)
    hosts: int = 9
    guests: int = 20
    bookings: int = 650
    past_share: float = Field(0.85, ge=0, le=1)
    review_rate: float = Field(0.9, ge=0, le=1)
    faq: int = 150
    guides_per_province: int = 40
    policies: int = 30
    reference_date: date = date(2026, 12, 1)
    booking_window: tuple[date, date] = (date(2026, 6, 1), date(2027, 3, 31))
    batch_size: int = 8
    workers: int = 1  # concurrent LLM calls; output is identical for any value

    @classmethod
    def from_yaml(cls, path: Path) -> "GenConfig":
        return cls.model_validate(yaml.safe_load(Path(path).read_text("utf-8")))


class GenSummary(BaseModel):
    users: int
    homestays: int
    rooms: int
    bookings: int
    reviews: int
    knowledge_docs: int
    llm_calls: int = 0
    llm_cache_hits: int = 0


# ------------------------------------------------------------------ helpers


def _name(rng: random.Random) -> str:
    return f"{rng.choice(FAMILY)} {rng.choice(MIDDLE)} {rng.choice(GIVEN)}"


def _round50k(x: float) -> int:
    return int(round(x / 50_000) * 50_000)


def _price_total(price: int, weekend: int | None, check_in: date, check_out: date) -> int:
    total, d = 0, check_in
    while d < check_out:
        total += weekend if (weekend is not None and d.weekday() in (4, 5)) else price  # Fri, Sat nights
        d += timedelta(days=1)
    return total


def _code(rng: random.Random, used: set[str]) -> str:
    while True:
        c = "HS" + "".join(rng.choice(string.ascii_uppercase + string.digits) for _ in range(6))
        if c not in used:
            used.add(c)
            return c


def _pick(items: list, i: int):
    """LLM lists may come back shorter/longer than asked; index cyclically."""
    return items[i % len(items)]


# ------------------------------------------------------------------ users / homestays / rooms


# The first host and guest get short, memorable logins for demos; everyone else keeps <role><n>@homestay.local.
DEMO_EMAILS = {("host", 1): "chunha@gmail.com", ("guest", 1): "khach@gmail.com"}


def make_users(cfg: GenConfig, rng: random.Random) -> list[UserRec]:
    users = [UserRec(id=1, name="Quản trị viên", email="admin@gmail.com", role="admin")]
    for role, count in (("host", cfg.hosts), ("guest", cfg.guests)):
        for i in range(1, count + 1):
            name = _name(rng)  # name before phone: keeps the seeded RNG sequence (and the dataset) unchanged
            phone = f"09{rng.randrange(10**8):08d}"
            users.append(UserRec(id=len(users) + 1, name=name, email=DEMO_EMAILS.get((role, i), f"{role}{i}@homestay.local"), phone=phone, role=role))
    return users


def _room_spec(rng: random.Random, kind: str) -> dict[str, Any]:
    capacity = rng.choices([1, 2, 3, 4, 6, 8], weights=[8, 40, 15, 20, 10, 7])[0]
    base = rng.uniform(250_000, 900_000) * (1 + 0.35 * (capacity - 1))
    price = min(3_000_000, max(250_000, _round50k(base)))
    weekend = min(3_000_000, _round50k(price * rng.uniform(1.15, 1.4))) if rng.random() < 0.7 else None
    if weekend is not None and weekend <= price:
        weekend = None
    amenities = {"wifi"} | set(rng.sample(COMMON_AMENITIES[1:], k=rng.randint(2, 5)))
    if rng.random() < 0.6:
        amenities.add(VIEW_BY_KIND[kind])
    return {
        "room_type": P.ROOM_TYPES[capacity],
        "capacity": capacity,
        "price_per_night": price,
        "weekend_price": weekend,
        "area_m2": float(rng.randint(14, 30) + 6 * capacity),
        "amenity_codes": sorted(amenities),
    }


def make_homestays_and_rooms(cfg: GenConfig, rng: random.Random, llm: CachedLLM, hosts: list[UserRec]):
    # 1) every random decision, in a fixed order (independent of LLM output)
    plans: list[dict[str, Any]] = []
    for province in cfg.provinces:
        info = PROVINCES[province]
        for k in range(cfg.homestays_per_province):
            hid = len(plans) + 1
            plans.append(
                {
                    "hid": hid,
                    "k": k,
                    "province": province,
                    "host_id": hosts[(hid - 1) % len(hosts)].id,
                    "policy": rng.choices(["flexible", "moderate", "strict"], weights=[35, 45, 20])[0],
                    "style": rng.choice(P.STYLES),
                    "check_in": rng.choice(["13:00", "14:00", "14:00", "15:00"]),
                    "check_out": rng.choice(["11:00", "12:00", "12:00"]),
                    "lat": round(info["lat"] + rng.uniform(-0.05, 0.05), 6),
                    "lng": round(info["lng"] + rng.uniform(-0.05, 0.05), 6),
                    "specs": [_room_spec(rng, info["kind"]) for _ in range(rng.randint(*cfg.rooms_per_homestay))],
                }
            )

    # 2) free text, concurrently (room prompts need the homestay names first)
    texts = llm.generate_many(
        [(P.homestay_prompt(p["province"], p["style"], p["policy"], p["k"]), P.HomestayText) for p in plans], cfg.workers
    )
    room_texts = llm.generate_many(
        [(P.rooms_prompt(t.name, p["province"], p["style"], p["specs"]), P.RoomTexts) for p, t in zip(plans, texts)], cfg.workers
    )

    # 3) assemble records
    homestays: list[HomestayRec] = []
    rooms: list[RoomRec] = []
    for p, text, rts in zip(plans, texts, room_texts):
        homestays.append(
            HomestayRec(
                id=p["hid"], host_id=p["host_id"], name=text.name.strip(), province=p["province"], district=text.district.strip(),
                address=text.address.strip(), description=text.description.strip(), house_rules=text.house_rules.strip(),
                cancellation_policy=p["policy"], check_in_time=p["check_in"], check_out_time=p["check_out"], lat=p["lat"], lng=p["lng"],
            )
        )
        seen: set[str] = set()
        for i, spec in enumerate(p["specs"]):
            rt = _pick(rts.rooms, i)
            name = rt.name.strip()
            if name in seen:
                name = f"{name} {i + 1}"
            seen.add(name)
            rooms.append(RoomRec(id=len(rooms) + 1, homestay_id=p["hid"], name=name, description=rt.description.strip(), **spec))
    return homestays, rooms


# ------------------------------------------------------------------ bookings / reviews


def make_bookings(cfg: GenConfig, rng: random.Random, rooms: list[RoomRec], guests: list[UserRec]) -> list[BookingRec]:
    start, end = cfg.booking_window
    ref = cfg.reference_date
    taken: dict[int, list[tuple[date, date]]] = defaultdict(list)
    used_codes: set[str] = set()
    bookings: list[BookingRec] = []
    attempts = 0
    while len(bookings) < cfg.bookings and attempts < cfg.bookings * 30:
        attempts += 1
        room = rng.choice(rooms)
        nights = rng.choices([1, 2, 3, 4, 5, 7], weights=[25, 35, 20, 10, 6, 4])[0]
        past = rng.random() < cfg.past_share
        lo, hi = (start, ref - timedelta(days=nights + 1)) if past else (ref + timedelta(days=1), end - timedelta(days=nights))
        if hi <= lo:
            continue
        check_in = lo + timedelta(days=rng.randrange((hi - lo).days))
        check_out = check_in + timedelta(days=nights)
        if any(a < check_out and b > check_in for a, b in taken[room.id]):
            continue
        taken[room.id].append((check_in, check_out))
        if past:
            status = rng.choices(["completed", "cancelled"], weights=[93, 7])[0]
        else:
            status = rng.choices(["confirmed", "pending", "cancelled"], weights=[60, 25, 15])[0]
        bookings.append(
            BookingRec(
                id=len(bookings) + 1, code=_code(rng, used_codes), room_id=room.id, guest_id=rng.choice(guests).id,
                check_in=check_in, check_out=check_out, num_guests=rng.randint(1, room.capacity),
                total_price=_price_total(room.price_per_night, room.weekend_price, check_in, check_out),
                status=status, note=rng.choice(BOOKING_NOTES),
                status_reason="Khách đổi kế hoạch" if status == "cancelled" else None,
            )
        )
    bookings.sort(key=lambda b: (b.check_in, b.room_id))
    return [b.model_copy(update={"id": i + 1}) for i, b in enumerate(bookings)]


def make_reviews(cfg: GenConfig, rng: random.Random, llm: CachedLLM, homestays: list[HomestayRec], rooms: list[RoomRec], bookings: list[BookingRec]) -> list[ReviewRec]:
    room_home = {r.id: r.homestay_id for r in rooms}
    chosen: dict[int, list[tuple[BookingRec, int]]] = defaultdict(list)
    for b in bookings:
        if b.status == "completed" and rng.random() < cfg.review_rate:
            rating = rng.choices([5, 4, 3, 2, 1], weights=[45, 33, 12, 6, 4])[0]
            chosen[room_home[b.room_id]].append((b, rating))
    chunks: list[list[tuple[BookingRec, int]]] = []
    jobs = []
    for h in homestays:
        items = chosen.get(h.id, [])
        for start in range(0, len(items), REVIEWS_PER_CALL):
            chunk = items[start : start + REVIEWS_PER_CALL]
            chunks.append(chunk)
            jobs.append((P.reviews_prompt(h.name, h.province, [r for _, r in chunk]), P.ReviewTexts))
    reviews: list[ReviewRec] = []
    for chunk, out in zip(chunks, llm.generate_many(jobs, cfg.workers)):
        for i, (b, rating) in enumerate(chunk):
            reviews.append(ReviewRec(id=len(reviews) + 1, booking_id=b.id, rating=rating, comment=_pick(out.reviews, i).strip()))
    return reviews


# ------------------------------------------------------------------ knowledge docs


def _collect(n: int, batch_size: int, fetch) -> list:
    """Call fetch(batch_index, size) until n distinct items are collected (bounded retries)."""
    out, seen = [], set()
    for b in range(max(1, math.ceil(n / batch_size)) * 3):
        if len(out) >= n:
            break
        for item in fetch(b, min(batch_size, n - len(out))):
            key = (item.title if hasattr(item, "title") else item.question).strip().lower()
            if key and key not in seen:
                seen.add(key)
                out.append(item)
                if len(out) >= n:
                    break
    return out


def _first_round_sizes(n: int, size: int) -> list[int]:
    """Batch sizes _collect asks for when every batch returns exactly what was requested (used to prefetch)."""
    return [min(size, n - b * size) for b in range(math.ceil(n / size))] if n > 0 else []


def _prefetch_knowledge(cfg: GenConfig, llm: CachedLLM) -> None:
    """Warm the cache concurrently with the calls the sequential collectors below will most likely make."""
    jobs: list[tuple[str, type]] = [
        (P.faq_prompt(P.FAQ_TOPICS[b % len(P.FAQ_TOPICS)], n, b), P.FaqBatch) for b, n in enumerate(_first_round_sizes(cfg.faq, cfg.batch_size))
    ]
    for province in cfg.provinces:
        jobs += [
            (P.guide_prompt(province, P.GUIDE_TOPICS[b % len(P.GUIDE_TOPICS)], n, b), P.ArticleBatch)
            for b, n in enumerate(_first_round_sizes(cfg.guides_per_province, cfg.batch_size))
        ]
    topics = P.POLICY_TOPICS[: cfg.policies]
    jobs += [(P.policy_prompt(topics[s : s + POLICIES_PER_CALL]), P.ArticleBatch) for s in range(0, len(topics), POLICIES_PER_CALL)]
    llm.generate_many(jobs, cfg.workers)


def make_knowledge_docs(cfg: GenConfig, llm: CachedLLM) -> list[KnowledgeDocRec]:
    if cfg.workers > 1:
        _prefetch_knowledge(cfg, llm)
    docs: list[KnowledgeDocRec] = []

    def add(title: str, doc_type: str, content: str, source: str, province: str | None = None):
        docs.append(KnowledgeDocRec(id=len(docs) + 1, title=title.strip(), doc_type=doc_type, province=province, source=source, content=content.strip()))

    faqs = _collect(cfg.faq, cfg.batch_size, lambda b, n: llm.generate(P.faq_prompt(P.FAQ_TOPICS[b % len(P.FAQ_TOPICS)], n, b), P.FaqBatch).items)
    for q in faqs:
        add(q.question, "faq", f"Hỏi: {q.question.strip()}\n\nĐáp: {q.answer.strip()}", "datagen:faq")

    for province in cfg.provinces:
        guides = _collect(
            cfg.guides_per_province,
            cfg.batch_size,
            lambda b, n, p=province: llm.generate(P.guide_prompt(p, P.GUIDE_TOPICS[b % len(P.GUIDE_TOPICS)], n, b), P.ArticleBatch).items,
        )
        for g in guides:
            add(g.title, "local_guide", f"# {g.title.strip()}\n\n{g.content.strip()}", "datagen:local_guide", province)

    topics = P.POLICY_TOPICS[: cfg.policies]
    for start in range(0, len(topics), POLICIES_PER_CALL):
        batch = topics[start : start + POLICIES_PER_CALL]
        articles = llm.generate(P.policy_prompt(batch), P.ArticleBatch).items
        for i, topic in enumerate(batch):
            a = _pick(articles, i)
            add(topic, "platform_policy", f"# {topic}\n\n{a.content.strip()}", "datagen:platform_policy")
    return docs


# ------------------------------------------------------------------ entry points


def _write(out_dir: Path, name: str, records: list[BaseModel]) -> None:
    data = [r.model_dump(mode="json") for r in records]
    (out_dir / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", "utf-8")


def generate_all(config: GenConfig, llm: CachedLLM, out_dir: Path, seed: int = 42) -> GenSummary:
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    rng = random.Random(seed)
    users = make_users(config, rng)
    hosts = [u for u in users if u.role == "host"]
    guests = [u for u in users if u.role == "guest"]
    homestays, rooms = make_homestays_and_rooms(config, rng, llm, hosts)
    bookings = make_bookings(config, rng, rooms, guests)
    reviews = make_reviews(config, rng, llm, homestays, rooms, bookings)
    knowledge = make_knowledge_docs(config, llm)

    for name, records in [("users", users), ("homestays", homestays), ("rooms", rooms), ("bookings", bookings), ("reviews", reviews), ("knowledge_docs", knowledge)]:
        _write(out_dir, name, records)
    return GenSummary(
        users=len(users), homestays=len(homestays), rooms=len(rooms), bookings=len(bookings), reviews=len(reviews),
        knowledge_docs=len(knowledge), llm_calls=llm.misses, llm_cache_hits=llm.hits,
    )


def main() -> None:
    from app.llm import get_chat_model

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", type=Path, default=Path("../data/generate_config.yaml"))
    ap.add_argument("--out", type=Path, default=Path("../data/generated"))
    ap.add_argument("--cache", type=Path, default=Path("../data/raw/cache"))
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    llm = CachedLLM(get_chat_model("main"), cache_dir=args.cache)
    summary = generate_all(GenConfig.from_yaml(args.config), llm, args.out, seed=args.seed)
    print(summary.model_dump_json(indent=2))


if __name__ == "__main__":
    main()
