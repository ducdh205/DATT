# Kiến trúc

Tài liệu bàn giao: các thành phần, luồng một lượt chat, đồ thị LangGraph và tool theo vai trò.
Thiết kế đầy đủ: [docs/superpowers/specs/2026-11-30-homestay-ai-chatbot-design.md](superpowers/specs/2026-11-30-homestay-ai-chatbot-design.md).

## 1. Thành phần

```
                ┌──────────────────────────── React (Vite + Tailwind) ───────────────────────────┐
                │  Trang khách (tìm/đặt phòng)  │  Widget chat (SSE)  │  Trang chủ nhà / admin    │
                └──────────┬───────────────────────────────┬──────────────────────────────────────┘
                           │ REST + JWT                    │ POST /chat (SSE), kèm JWT
                           ▼                               ▼
              ┌─────────────────────────┐        ┌──────────────────────────────────────┐
              │ backend (Express, TS)   │◄───────│ ai-service (FastAPI + LangGraph)     │
              │ Prisma ─► MySQL         │  tool  │  router · RAG · agent ReAct · HITL   │
              │ JWT, phân quyền theo    │  calls │  guardrails · memory                 │
              │ vai trò, OpenAPI docs   │ (JWT   │                                      │
              │                         │ người  │  ├─► Qdrant (dense + BM25 sparse)    │
              │ webhook khi dữ liệu ────┼──────► │  ├─► Redis (cache, checkpointer,     │
              │ thay đổi → re-index     │ dùng)  │  │         long-term store)          │
              └─────────────────────────┘        │  ├─► LLM (OpenRouter / Groq)         │
                                                 │  └─► LangSmith (tracing)             │
                                                 └──────────────────────────────────────┘
```

Nguyên tắc: **ai-service không bao giờ có quyền cao hơn người đang chat.** Mỗi lần gọi tool, ai-service gửi kèm JWT
của chính người dùng; backend tự kiểm tra quyền. JWT đi trong `configurable` dưới dạng `SecretStr`, nên không bị chép vào
checkpoint hay trace (đã kiểm tra bằng `eval/langsmith_sync.py smoke`).

| Thành phần | Mã nguồn | Ghi chú |
|---|---|---|
| backend | `backend/src` | route → middleware → controller → service → Prisma; Swagger tại `/docs` |
| ai-service | `ai-service/app` | `api/` (SSE), `agent/` (đồ thị, tool, guardrails, memory), `rag/`, `ingest/`, `metrics.py` |
| frontend | `frontend/src` | nginx của image prod chuyển `/api` → backend, `/ai` → ai-service |
| hạ tầng | `infra/` | compose dev và prod, Caddy (HTTPS), Prometheus + Grafana, k6, script deploy |
| đánh giá | `eval/` | RAGAS, tool-calling, LangSmith; kết quả trong `eval/results/` |

Production (`infra/docker-compose.prod.yml`): chỉ Caddy mở cổng 80/443; `/grafana` đi tới Grafana, `/ai/metrics` bị chặn
(Prometheus đọc qua mạng nội bộ). Cách triển khai: [DEPLOY.md](DEPLOY.md).

## 2. Một lượt chat

1. Frontend gửi `POST /ai/chat` (kèm JWT nếu đã đăng nhập). ai-service tạo config bằng `chat_config()`: `thread_id`,
   token (`SecretStr`), vai trò, và metadata trace `{prompt_version, user_role}`.
2. Đồ thị chạy (mục 3). Token được stream về dạng SSE; sự kiện cuối `done` kèm `firstTokenMs`, `latencyMs`.
3. Thao tác ghi dừng tại `confirm_gate` (interrupt): frontend hiện thẻ xác nhận, người dùng bấm thì gọi `/ai/chat/resume`.
4. Kết thúc lượt: ghi `chat_logs` ở backend, cập nhật hồ sơ dài hạn (Redis store), tăng các metric Prometheus.
   Người dùng chấm 👍/👎 qua `POST /ai/feedback`, lưu vào chính dòng `chat_logs` đó.

## 3. Đồ thị LangGraph

Xuất bằng `graph.get_graph().draw_mermaid()` (nét đứt là cạnh có điều kiện):

```mermaid
graph TD;
	__start__([<p>__start__</p>]):::first
	input_guard(input_guard)
	refuse(refuse)
	router(router)
	chitchat(chitchat)
	out_of_scope(out_of_scope)
	rewrite(rewrite)
	cache_lookup(cache_lookup)
	retrieve(retrieve)
	answer(answer)
	agent(agent)
	tools(tools)
	output_guard(output_guard)
	memory_update(memory_update)
	confirm_gate(confirm_gate)
	__end__([<p>__end__</p>]):::last
	__start__ --> input_guard;
	agent -.-> confirm_gate;
	agent -.-> output_guard;
	answer --> output_guard;
	cache_lookup -.-> output_guard;
	cache_lookup -.-> retrieve;
	chitchat --> output_guard;
	confirm_gate --> tools;
	input_guard -.-> refuse;
	input_guard -.-> router;
	out_of_scope --> output_guard;
	output_guard --> memory_update;
	refuse --> output_guard;
	retrieve --> answer;
	rewrite --> cache_lookup;
	router -.-> agent;
	router -.-> chitchat;
	router -.-> out_of_scope;
	router -.-> rewrite;
	tools --> agent;
	memory_update --> __end__;
	classDef default fill:#f2f0ff,line-height:1.2
	classDef first fill-opacity:0
	classDef last fill:#bfb6fc
```

| Node | Việc làm |
|---|---|
| `input_guard` | chặn prompt injection, nội dung độc hại; làm sạch tin nhắn (`agent/guardrails.py`) |
| `router` | model nhanh phân loại `chitchat` / `knowledge` / `action` / `out_of_scope`; gắn `intent` vào trace |
| `rewrite` → `cache_lookup` → `retrieve` → `answer` | nhánh RAG: viết lại câu hỏi, tra semantic cache, hybrid search (dense bge-m3 + BM25) lấy 20 đoạn rồi giữ 5 đoạn đầu, trả lời có trích nguồn. Bước rerank mặc định **tắt** vì chậm trên CPU; bật bằng `USE_RERANK=true` |
| `agent` ⇄ `tools` | ReAct trên model chính; tool đọc chạy thẳng, tool ghi đi qua `confirm_gate` |
| `confirm_gate` | `interrupt()` chờ người dùng xác nhận thao tác ghi; hủy thì báo lại cho agent |
| `output_guard` | chặn lộ system prompt (canary), che JWT, gắn cờ số tiền không có trong bằng chứng (giá bịa) |
| `memory_update` | rút hồ sơ người dùng (sở thích, tỉnh hay đi) vào long-term store |

## 4. Tool theo vai trò

`agent/tools/registry.py`: người chưa đăng nhập chỉ có tool đọc; khách và chủ nhà có thêm tool của vai trò mình. Admin dùng
bộ của chủ nhà, backend cho phép trên mọi homestay.

| Tool | Ẩn danh | Khách | Chủ nhà / admin | Ghi (cần xác nhận) |
|---|:-:|:-:|:-:|:-:|
| `search_knowledge`, `search_rooms`, `get_homestay_detail`, `get_room_detail`, `check_availability` | ✓ | ✓ | ✓ | |
| `list_my_bookings`, `get_booking` | | ✓ | | |
| `create_booking`, `update_booking`, `cancel_booking`, `create_review` | | ✓ | | ✓ |
| `list_host_bookings`, `get_host_stats` | | | ✓ | |
| `create_homestay`, `update_homestay`, `create_room`, `update_room`, `delete_room`, `confirm_booking`, `reject_booking` | | | ✓ | ✓ |

Homestay tạo mới (kể cả qua chat) ở trạng thái `pending_review` và sinh một `approval_request` cho admin duyệt; chỉ khi
được duyệt mới đưa vào chỉ mục tìm kiếm. Hủy đơn đã quá hạn miễn phí và đổi ngày
đơn đã xác nhận cũng thành yêu cầu chờ chủ nhà duyệt.

## 5. Quan sát và đánh giá

- Prometheus (`ai-service /metrics`): `chat_requests_total{intent}`, `chat_errors_total`, `chat_first_token_seconds`,
  `chat_latency_seconds`, `llm_tokens_total{direction}`, `cache_hits_total`. Dashboard: `infra/grafana/dashboards/homestay-ai.json`.
- LangSmith (bật bằng `LANGSMITH_TRACING=true`): mỗi trace có `prompt_version`, `user_role`; node router có `intent`.
  `PROMPT_VERSION` trong `ai-service/app/prompts.py` tăng mỗi lần đổi prompt; quá trình tinh chỉnh: `eval/results/prompt_iterations.md`.
- Số liệu đo: [REPORT_METRICS.md](REPORT_METRICS.md).
