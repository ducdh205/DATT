# Các vòng tinh chỉnh prompt

Mỗi vòng: sửa `ai-service/app/prompts.py`, tăng `PROMPT_VERSION`, chạy
`uv run --group eval python ../eval/langsmith_sync.py experiment --prompt-version <v> --ids @../eval/datasets/prompt_iter_ids.txt`
trên cùng 20 ca (`eval/datasets/prompt_iter_ids.txt`, lấy từ các nhóm a/g/h/n của `tool_cases.yaml`).
Model: main `groq:qwen/qwen3.8-27b`, fast `groq:openai/gpt-oss-20b`. Mỗi phiên bản chạy 1 lần; với 20 ca, mỗi ca là 5 điểm phần trăm.
Chi tiết từng ca: `eval/results/prompt_experiments/<v>.json`; so sánh trên LangSmith theo tên experiment.

| Phiên bản | Thay đổi | Chọn đúng tool | Đúng tham số | Groq từ chối tool call | Experiment |
|---|---|---|---|---|---|
| v1 | Prompt gốc (Plan 3) | 45% | 25% | 0 | `tools-v1-529c56ce` (chấm lại từ `tool_eval.jsonl`) |
| v2 | Quy tắc cho agent: truyền đủ điều kiện ngay lần gọi đầu; giữ nguyên địa danh (Hội An, Sa Pa...); phân biệt `booking_id` số và mã đơn `HS…`; thao tác ghi thì gọi tool ghi luôn; không bịa giá trị giữ chỗ; thêm phòng là `create_room` | 55% | 40% | 2 | `tools-v2-c0d6bbf1` |
| v3 | Quy tắc cho router: câu nhắc tới phòng/homestay/đơn theo số, câu hỏi về đơn của chính người dùng, tìm nơi ở theo điều kiện → `action` (trước đó hay bị xếp nhầm vào `knowledge`) | **75%** | **60%** | 4 | `tools-v3-80bc73d7` |

Tổng cộng v1 → v3: chọn đúng tool +30 điểm, đúng tham số +35 điểm.

Ở v3 còn 5 ca chọn sai tool; 4 trong số đó là do Groq từ chối tool call sai định dạng (`tool call validation failed`: thiếu trường bắt buộc,
sai kiểu, gọi tên tool không tồn tại). Lỗi này nằm ở khâu sinh tool call của model, sửa prompt khó xử lý hết.
v1, v2 chạy ngày 2026-12-03; v3 chạy ngày 2026-12-04.

Từ v4 trở đi không chạy lại 20 ca này: v4 thêm tên và giọng của trợ lý, v5 làm câu trả lời ngắn hơn, v6 (2026-12-22) thêm quy tắc dùng
`total`, `sort`, `name` của `search_rooms` và cách báo "đã gửi yêu cầu đổi ngày", v7 đưa sẵn lịch hai tuần để khỏi sai thứ, v8 tính sẵn ngày của "cuối tuần này" cho khớp với web.
