# Kiểm thử tải chat, chế độ fake (LLM giả)

Chạy ngày 2026-12-03, sau commit `b75fd3b`. Số liệu gốc: `k6_fake.json` (k6 `--summary-export`).

- Máy: laptop Intel i5-1135G7 (4 nhân, 8 luồng), 9,9 GB RAM, WSL2. k6, backend, MySQL, Redis, Qdrant, vite và
  ai-service chạy chung trên máy này.
- ai-service: `MAIN_MODEL=fake-stream:20 FAST_MODEL=fake-stream:5`. Embedding bge-m3, reranker, Qdrant, Redis,
  backend và checkpointer đều là thật.
- Kịch bản `infra/k6/chat_load.js`: 50 VU trong 3 phút, mỗi VU đăng nhập một lần rồi lặp lại: gửi ngẫu nhiên 1 trong
  10 câu cố định (5 câu hỏi tài liệu, 5 câu tìm phòng), đọc hết SSE, nghỉ 1–2 giây.
- Trước khi tạo tải, `setup()` hỏi lần lượt 5 câu tài liệu một lần để làm ấm semantic cache (xem mục "Cache lạnh").

| Chỉ số | Giá trị | Ngưỡng |
|---|---|---|
| Token đầu p50 / p95 | 339 / **848 ms** | p95 < 1500 ms ✓ |
| Tổng thời gian một lượt p50 / p95 | 1333 / 2559 ms | |
| Lượt lỗi | **0 / 3119** | < 1% ✓ |
| Thông lượng | 16,9 lượt chat/giây | |

Dashboard Grafana (`infra/grafana/dashboards/homestay-ai.json`) nhận dữ liệu từ đợt chạy này ở 5/6 panel.
Panel "LLM tokens / min" trống vì LLM giả không báo số token. Panel này chỉ kiểm tra được khi chạy với LLM thật.

## Trước khi sửa

Lần chạy đầu cùng kịch bản (chưa làm ấm cache): **80% lượt lỗi** (timeout 60 s ở client), 0,9 lượt/giây.
Dump stack khi có tải tìm ra 4 nguyên nhân, đã sửa trong `b75fd3b`:

1. bge-m3 và reranker chạy song song trên executor mặc định của asyncio. torch tranh CPU, và các thread bị giữ làm
   router và lời gọi LLM phải xếp hàng. Đã sửa: các lời gọi model xếp hàng trên một worker riêng.
2. Client bỏ đi nhưng lượt chạy graph vẫn tiếp tục, vì sse_starlette huỷ qua cancel scope của anyio mà LangGraph
   không chuyển tiếp xuống node đang chạy. Trước khi sửa: 6 request bỏ sau 5 s vẫn chiếm CPU 140 s. Sau khi sửa:
   khoảng 30 s, chỉ còn lượt rerank đang chạy dở.
3. Mỗi lần gọi backend tạo một `httpx.AsyncClient` mới, tốn khoảng 83 ms CPU trên event loop. Đã sửa: dùng chung
   một pool.
4. Câu hỏi lặp lại vẫn embed lại, tốn khoảng 220 ms CPU. Đã sửa: thêm LRU.

## Cache lạnh và câu hỏi chưa gặp (giới hạn phần cứng, chưa giải quyết)

Đo trên máy này khi CPU rảnh:

| Bước | Thời gian |
|---|---|
| Embed một câu hỏi (bge-m3) | 223 ms |
| Rerank 20 đoạn (bge-reranker-v2-m3, max_length 512) | khoảng 20,5 s (3 lượt liên tiếp trong ai-service) |

Vì các lời gọi model chạy lần lượt, mỗi câu hỏi tài liệu trượt semantic cache chiếm worker model khoảng 20 s.
Câu hỏi chưa gặp phải embed nên tối đa khoảng 4 lượt/giây. Kết quả trên chỉ đúng khi câu hỏi lặp lại (k6 dùng 10
câu cố định). Với câu hỏi đa dạng và cache lạnh, một instance CPU như máy này không đạt được 50 người dùng đồng thời.

Hướng xử lý, chưa làm vì đổi chất lượng RAG đã đo trong `ragas_*.json`:

- reranker nhỏ hơn (ví dụ mMiniLM đa ngữ);
- giảm số đoạn đưa vào rerank hoặc giảm `max_length`;
- lượng tử hoá int8;
- chạy trên GPU.

Cần chạy lại `eval/run_ragas.py --no-answer` (Recall@5, MRR, không tốn token LLM) để so sánh trước khi đổi.

## Chạy lại

```bash
# ai-service với LLM giả (WSL, thư mục ai-service/)
MAIN_MODEL=fake-stream:20 FAST_MODEL=fake-stream:5 HF_HUB_OFFLINE=1 uv run uvicorn app.main:app --port 8000
# frontend dev proxy: cd frontend && npm run dev
k6 run -e BASE_URL=http://127.0.0.1:5173 -e VUS=50 -e DURATION=3m --summary-export eval/results/k6_fake.json infra/k6/chat_load.js
```
