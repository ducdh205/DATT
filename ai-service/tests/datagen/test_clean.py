import json
import unicodedata

from scripts.datagen.clean import CleanReport, clean_dataset

LONG = "Homestay có view đồi thông, phòng sạch sẽ, chủ nhà thân thiện và nhiệt tình hỗ trợ khách 24/7 trong suốt kỳ nghỉ."


def _write(d, name, rows):
    (d / f"{name}.json").write_text(json.dumps(rows, ensure_ascii=False), "utf-8")


def _fixture(tmp_path):
    src = tmp_path / "in"
    src.mkdir()
    _write(src, "users", [{"id": 1, "name": "A", "email": "a@x", "role": "admin"}])
    _write(
        src,
        "homestays",
        [
            {"id": 1, "host_id": 1, "name": "Mây", "province": "TP. Đà Lạt", "district": "P3", "address": "1 A",
             "description": unicodedata.normalize("NFD", LONG), "house_rules": "<p>Không hút thuốc.</p>", "cancellation_policy": "strict"},
        ],
    )
    _write(src, "rooms", [])
    _write(src, "bookings", [])
    _write(src, "reviews", [])
    faq = "Hỏi: Tôi có thể hủy đơn đang chờ xác nhận không?\n\nĐáp: Có, đơn đang chờ xác nhận có thể hủy ngay bất cứ lúc nào mà không mất phí."
    _write(
        src,
        "knowledge_docs",
        [
            {"id": 1, "title": "Hủy đơn chờ", "doc_type": "faq", "province": None, "source": "s", "content": faq},
            {"id": 2, "title": "Hủy đơn chờ.", "doc_type": "faq", "province": None, "source": "s", "content": faq + "."},
            {"id": 3, "title": "Ngắn", "doc_type": "faq", "province": None, "source": "s", "content": "x" * 50},
            {"id": 4, "title": "Cẩm nang", "doc_type": "local_guide", "province": "da lat", "source": "s", "content": LONG + " Chợ đêm."},
        ],
    )
    return src


def test_clean_dataset(tmp_path):
    src = _fixture(tmp_path)
    out = tmp_path / "out"
    report = clean_dataset(src, out)

    assert isinstance(report, CleanReport)
    assert report.dropped_short == 1
    assert report.dropped_duplicate == 1
    assert report.fixed_province == 2  # homestay "TP. Đà Lạt" + guide "da lat"
    assert report.total == 4

    kb = json.loads((out / "knowledge_docs.json").read_text("utf-8"))
    assert [d["id"] for d in kb] == [1, 4]  # first of the duplicates kept, short one dropped
    assert kb[1]["province"] == "Đà Lạt"

    hs = json.loads((out / "homestays.json").read_text("utf-8"))[0]
    assert hs["province"] == "Đà Lạt"
    assert unicodedata.is_normalized("NFC", hs["description"])
    assert hs["house_rules"] == "Không hút thuốc."

    saved = json.loads((out / "clean_report.json").read_text("utf-8"))
    assert saved == report.model_dump()
    # untouched tables are copied through
    assert json.loads((out / "users.json").read_text("utf-8"))[0]["email"] == "a@x"
