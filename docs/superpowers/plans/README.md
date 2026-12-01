# Kế hoạch triển khai: Hệ thống thuê homestay có trợ lý AI

Thiết kế gốc: [../specs/2026-11-30-homestay-ai-chatbot-design.md](../specs/2026-11-30-homestay-ai-chatbot-design.md)

Dự án chia thành 5 kế hoạch, làm theo thứ tự. Mỗi kế hoạch khi xong đều cho ra phần mềm chạy được và có test.

| # | Kế hoạch | Kết quả khi xong | Tuần (lịch 4 tuần) | Ứng với báo cáo |
|---|---|---|---|---|
| 1 | [Nền tảng và backend](2026-11-30-01-foundation-backend.md) | Monorepo, Docker Compose, API Express + MySQL đầy đủ phân quyền, OpenAPI | 1 | giai đoạn 1 / tuần 14 |
| 2 | [Dữ liệu và ingestion](2026-11-30-02-data-ingestion.md) | ~1.200 tài liệu giả lập đã làm sạch, seed MySQL, khung ai-service, chunk + embed + Qdrant, thí nghiệm chunking/embedding | 1–2 | 15–17 |
| 3 | [Retrieval và agent LangGraph](2026-11-30-03-retrieval-agent.md) | Rewrite + hybrid + rerank, đồ thị router/RAG/agent, ~20 tool, HITL, guardrails, checkpointer, bộ nhớ dài hạn | 2 | 18–21 |
| 4 | [API chat và frontend](2026-11-30-04-api-frontend.md) | FastAPI SSE, cache ngữ nghĩa, log hội thoại, React (trang khách, widget chat, chủ nhà, admin), Docker đầy đủ | 3 | 22 |
| 5 | [Đánh giá và vận hành](2026-11-30-05-eval-ops.md) | RAGAS, bộ test tool, LangSmith, k6, CI/CD, deploy VPS, các việc P2 | 4 | 23–26 |

Mức ưu tiên P0/P1/P2 theo mục 13 của thiết kế. Task nào được đánh dấu **[P1]** hoặc **[P2]** thì cắt được khi thiếu thời gian. Task không đánh dấu là P0.

## Quy ước chung cho mọi kế hoạch

- Cổng: backend `4000`, ai-service `8000`, frontend `5173` (dev) / `80` (nginx), MySQL `3306`, Redis `6379`, Qdrant `6333`.
- Định dạng phản hồi của backend: thành công `{ "data": ..., "meta"?: {page, limit, total} }`; lỗi `{ "error": { "code": "...", "message": "..." } }`.
- Ngày dạng `YYYY-MM-DD`, múi giờ `Asia/Ho_Chi_Minh`.
- Token người dùng (JWT) **không bao giờ** được lưu vào state hay checkpoint của LangGraph. Mỗi request truyền token qua `config["configurable"]["token"]`.
- Gọi nội bộ giữa ai-service và backend dùng header `X-Service-Key` (biến `SERVICE_KEY`).
- Commit sau mỗi task, message theo dạng `feat|fix|test|chore(scope): ...`.
