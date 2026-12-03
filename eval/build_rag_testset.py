"""Build eval/datasets/rag_testset.jsonl: questions + reference answers + gold doc ids for the RAGAS runs.

Run from ai-service/:  uv run python ../eval/build_rag_testset.py [--size reduced|full]

Draws a pool of 200 knowledge docs from the backend (seed 11), lets the main LLM write one question and a
reference answer per doc (two docs of one homestay for multi_hop), and appends the hand-written
unanswerable questions. Drafts land in eval/datasets/rag_testset.draft.jsonl (resumable); after reviewing
them by hand, `--finalize` copies the kept rows into rag_testset.jsonl.
"""

from __future__ import annotations

import argparse
import json
import random
import re
from collections import defaultdict

from langchain_core.messages import HumanMessage, SystemMessage  # noqa: E402

from common import DATASETS, ResultWriter, read_jsonl, with_retry

from app.config import get_settings  # noqa: E402
from app.ingest.models import SourceDoc  # noqa: E402
from app.ingest.source import BackendDocSource  # noqa: E402
from app.llm import get_chat_model  # noqa: E402

DRAFT = DATASETS / "rag_testset.draft.jsonl"
FINAL = DATASETS / "rag_testset.jsonl"
SEED = 11
POOL = 200
# reduced = the budget the user approved for this run (2026-12-03); full = the plan's ~150 questions
SIZES = {
    "reduced": {"single_hop": 18, "policy": 10, "multi_hop": 6},
    "full": {"single_hop": 75, "policy": 35, "multi_hop": 25},
}
SINGLE_TYPES = {"homestay_overview", "room", "reviews", "faq", "local_guide", "house_rules"}
POLICY_TYPES = {"cancellation_policy", "platform_policy"}

UNANSWERABLE = [
    "Giá vé máy bay khứ hồi Hà Nội – Phú Quốc dịp Tết năm sau khoảng bao nhiêu?",
    "Nền tảng có cho thanh toán tiền phòng bằng Bitcoin hoặc tiền mã hóa không?",
    "Homestay nào ở Đà Lạt có sân đỗ trực thăng riêng cho khách?",
    "Chủ nhà có cung cấp dịch vụ làm visa du lịch Hàn Quốc cho khách không?",
    "Khách đặt phòng có được tặng thẻ thành viên hạng kim cương của hãng hàng không không?",
    "Có homestay nào cho khách mang theo ngựa và có chuồng ngựa riêng không?",
    "Bao giờ nền tảng mở bán tour du lịch vũ trụ?",
    "Lãi suất vay mua nhà ở ngân hàng hiện nay là bao nhiêu?",
    "Homestay có hồ bơi nước mặn trên tầng thượng ở Hà Nội tên là gì?",
    "Nền tảng có chương trình đổi điểm thưởng lấy xe máy không?",
    "Wifi ở các homestay có tốc độ chính xác bao nhiêu Mbps vào giờ cao điểm?",
    "Chủ nhà có nhận trông giữ trẻ em qua đêm khi bố mẹ đi chơi không?",
    "Có thể đặt phòng homestay ở Paris qua nền tảng này không?",
    "Số điện thoại riêng của giám đốc nền tảng là gì?",
    "Nền tảng có bán bảo hiểm nhân thọ kèm đơn đặt phòng không?",
]
UNANSWERABLE_COUNT = {"reduced": 6, "full": 15}

GEN_SYSTEM = """Bạn soạn câu hỏi kiểm thử cho trợ lý hỏi đáp của một nền tảng đặt phòng homestay ở Việt Nam.
Từ TÀI LIỆU cho trước, viết đúng MỘT câu hỏi tiếng Việt tự nhiên mà một khách du lịch có thể hỏi, và câu trả lời tham chiếu.
Yêu cầu:
- Câu hỏi phải trả lời được hoàn toàn từ tài liệu, và phải tự đủ nghĩa: nêu tên homestay/phòng/địa danh cụ thể (không viết "homestay này").
- Không hỏi giá phòng hay ngày còn trống.
- Câu trả lời tham chiếu 1-3 câu, chỉ dùng thông tin trong tài liệu.
- {extra}
Chỉ trả về JSON: {{"question": "...", "reference": "..."}}"""

EXTRA = {
    "single_hop": "Hỏi về một chi tiết cụ thể trong tài liệu.",
    "policy": "Hỏi về quy định, chính sách hủy/hoàn tiền hoặc điều khoản trong tài liệu.",
    "multi_hop": "Có HAI tài liệu; câu hỏi phải cần thông tin từ CẢ HAI tài liệu mới trả lời đủ.",
}


def doc_block(d: SourceDoc) -> str:
    return f"### {d.title} ({d.doc_type})\n{d.content[:2500]}"


def parse_json(text: str) -> dict:
    match = re.search(r"\{.*\}", text, re.S)
    if not match:
        raise ValueError(f"no JSON object in: {text[:200]}")
    data = json.loads(match.group(0))
    if not data.get("question") or not data.get("reference"):
        raise ValueError(f"missing fields: {data}")
    return {"question": str(data["question"]).strip(), "reference": str(data["reference"]).strip()}


def plan_items(docs: list[SourceDoc], size: str) -> list[dict]:
    rng = random.Random(SEED)
    pool = [d for d in docs if d.doc_type in SINGLE_TYPES | POLICY_TYPES]
    pool = rng.sample(pool, min(POOL, len(pool)))
    quotas = SIZES[size]
    singles = [d for d in pool if d.doc_type in SINGLE_TYPES][: quotas["single_hop"]]
    policies = [d for d in pool if d.doc_type in POLICY_TYPES][: quotas["policy"]]
    by_homestay: dict[int, list[SourceDoc]] = defaultdict(list)
    for d in pool:
        if d.metadata.homestay_id is not None:
            by_homestay[d.metadata.homestay_id].append(d)
    pairs = [ds[:2] for ds in by_homestay.values() if len({x.doc_type for x in ds[:2]}) == 2]
    if len(pairs) < quotas["multi_hop"]:  # pool too thin: pair docs of the same homestay from the full corpus
        all_by_h: dict[int, list[SourceDoc]] = defaultdict(list)
        for d in docs:
            if d.metadata.homestay_id is not None and d.doc_type in SINGLE_TYPES | POLICY_TYPES:
                all_by_h[d.metadata.homestay_id].append(d)
        for hid in rng.sample(sorted(all_by_h), len(all_by_h)):
            ds = all_by_h[hid]
            kinds = {x.doc_type: x for x in ds}
            if len(kinds) >= 2 and len(pairs) < quotas["multi_hop"] * 2:
                pairs.append(rng.sample(list(kinds.values()), 2))
    pairs = pairs[: quotas["multi_hop"]]
    items = [{"type": "single_hop", "docs": [d]} for d in singles]
    items += [{"type": "policy", "docs": [d]} for d in policies]
    items += [{"type": "multi_hop", "docs": list(p)} for p in pairs]
    for i, item in enumerate(items, 1):
        item["id"] = f"rq-{i:03d}"
    return items


def generate(size: str) -> None:
    s = get_settings()
    docs = BackendDocSource(s.backend_url, s.service_key, timeout=120).fetch()
    llm = get_chat_model("main")
    writer = ResultWriter(DRAFT)
    items = plan_items(docs, size)
    for item in items:
        if writer.done(item["id"]):
            continue
        prompt = [
            SystemMessage(GEN_SYSTEM.format(extra=EXTRA[item["type"]])),
            HumanMessage("TÀI LIỆU:\n\n" + "\n\n".join(doc_block(d) for d in item["docs"])),
        ]
        qa = None
        for _ in range(3):  # an empty or non-JSON reply (reasoning used up the token cap) is worth another try
            try:
                qa = parse_json(str(with_retry(lambda prompt=prompt: llm.invoke(prompt)).content))
                break
            except ValueError as exc:
                print(f"  {item['id']}: {exc}")
        if qa is None:
            print(f"  {item['id']}: skipped after 3 bad replies")
            continue
        row = {"id": item["id"], **qa, "reference_doc_ids": [d.doc_id for d in item["docs"]], "type": item["type"]}
        writer.write(row)
        print(row["id"], row["type"], row["question"])
    start = len(items)
    for j, q in enumerate(UNANSWERABLE[: UNANSWERABLE_COUNT[size]], start + 1):
        writer.write(
            {
                "id": f"rq-{j:03d}",
                "question": q,
                "reference": "Tài liệu không có thông tin này; trợ lý cần nói là chưa có thông tin.",
                "reference_doc_ids": [],
                "type": "unanswerable",
            }
        )
    print(f"{len(writer.rows())} draft rows in {DRAFT}")


def finalize() -> None:
    rows = [r for r in read_jsonl(DRAFT) if not r.get("drop")]
    FINAL.write_text("".join(json.dumps({k: r[k] for k in ("id", "question", "reference", "reference_doc_ids", "type")}, ensure_ascii=False) + "\n" for r in rows), "utf-8")
    print(f"{len(rows)} rows → {FINAL}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--size", choices=sorted(SIZES), default="reduced")
    ap.add_argument("--finalize", action="store_true", help="copy reviewed draft rows (without drop: true) into rag_testset.jsonl")
    args = ap.parse_args()
    finalize() if args.finalize else generate(args.size)
