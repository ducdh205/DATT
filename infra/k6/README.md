# Kiểm thử tải chat bằng k6

`chat_load.js` mô phỏng người dùng chat qua lối vào công khai (`/api` → backend, `/ai` → ai-service),
giống trình duyệt: Vite dev proxy khi chạy native, nginx khi chạy compose.

Mỗi người dùng ảo (VU) đăng nhập một lần, rồi lặp lại: gửi ngẫu nhiên một trong 10 câu mẫu
(5 câu hỏi tài liệu đi nhánh RAG, 5 câu tìm phòng đi nhánh agent + `search_rooms`), đọc hết luồng SSE và nghỉ 1–2 giây.

| Metric | Ý nghĩa |
|---|---|
| `first_token_ms` | Thời gian tới token đầu tiên. ai-service đo từ lúc bắt đầu chạy đồ thị và trả về trong sự kiện `done` (`firstTokenMs`). k6 không đọc được SSE theo từng phần nên không tự đo được giá trị này. |
| `chat_ms` | Tổng thời gian một yêu cầu `/ai/chat`, đo phía client. |
| `chat_errors` | Tỉ lệ lượt lỗi: HTTP khác 200, có `event: error`, không có `done` hoặc không có token nào. |

## Chế độ fake (ngưỡng bắt buộc)

LLM giả `fake-stream:<ms>` (xem `ai-service/app/fake_llm.py`) stream câu trả lời cố định, mỗi token cách nhau `<ms>` ms,
và gọi `search_rooms` thật khi câu hỏi nói về phòng. Embedding, reranker, Qdrant, Redis và backend đều là thật.

```bash
# ai-service với LLM giả (chạy trong WSL, ở ai-service/)
MAIN_MODEL=fake-stream:20 FAST_MODEL=fake-stream:5 HF_HUB_OFFLINE=1 uv run uvicorn app.main:app --port 8000
# frontend dev proxy: cd frontend && npm run dev   (http://127.0.0.1:5173)
k6 run -e BASE_URL=http://127.0.0.1:5173 -e VUS=50 -e DURATION=3m \
  --summary-export eval/results/k6_fake.json infra/k6/chat_load.js
```

Ngưỡng: `p(95) first_token_ms < 1500`, `chat_errors < 1%`, 50 VU trong 3 phút.

Trước khi tạo tải, `setup()` hỏi lần lượt 5 câu tài liệu một lần để làm ấm semantic cache. Trên CPU, một câu trượt
cache tốn khoảng 20 s rerank, nên nếu không làm ấm thì bài đo sẽ đo hàng đợi rerank thay vì đường phục vụ.
`-e WARMUP=0` bỏ bước này (cache lạnh). Kết quả và giới hạn khi cache lạnh: [eval/results/k6_fake.md](../../eval/results/k6_fake.md).

## Chế độ thật (chỉ ghi số đo)

```bash
# ai-service với LLM thật (MAIN_MODEL/FAST_MODEL trong .env hoặc biến môi trường)
k6 run -e MODE=real -e BASE_URL=http://127.0.0.1:5173 \
  --summary-export eval/results/k6_real.json infra/k6/chat_load.js
```

Mặc định 5 VU trong 2 phút, không đặt ngưỡng. Lưu ý giới hạn của provider: với Groq free tier
(8.000 token/phút mỗi model), lỗi 429 sẽ làm tăng `chat_errors`. Đó là giới hạn của tài khoản, không phải của hệ thống.
