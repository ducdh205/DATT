# Kế hoạch 4: API chat (FastAPI SSE) và frontend React

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đưa đồ thị của Kế hoạch 3 ra ngoài qua API streaming, cache ngữ nghĩa, ghi log hội thoại. Xây giao diện React gồm trang khách, widget chat, trang chủ nhà và trang admin. Toàn bộ hệ thống chạy được bằng một lệnh Docker Compose.

**Architecture:** FastAPI chạy đồ thị bằng `astream(stream_mode=["messages","updates"])` rồi chuyển thành sự kiện SSE có kiểu. Frontend đọc SSE bằng `fetch` + `ReadableStream` (vì `EventSource` không hỗ trợ POST), gom sự kiện vào state hội thoại bằng một reducer. Nginx phục vụ frontend và proxy `/api` sang backend, `/ai` sang ai-service, tắt buffering để SSE chạy được.

**Tech Stack:** FastAPI, sse-starlette, PyJWT, redisvl, prometheus-client; React 18, Vite, TypeScript, Tailwind, react-router, @tanstack/react-query, react-markdown, vitest, @testing-library/react; nginx.

**Spec:** `docs/superpowers/specs/2026-11-30-homestay-ai-chatbot-design.md` (mục 8.5, 9)

## Global Constraints

- `POST /chat` (SSE) nhận `threadId`, `message` và JWT tùy chọn. Các loại sự kiện: `token, replace, tool_start, tool_end, rooms, sources, confirm_required, done, error`.
- `POST /chat/resume`, `GET /threads/:id`, `POST /ingest/sync`, `POST /ingest/full`, `GET /health`, `GET /metrics`.
- ai-service tự kiểm tra chữ ký JWT bằng `JWT_SECRET` dùng chung với backend. Token không hợp lệ thì coi như khách ẩn danh.
- Thread thuộc về người tạo: khóa checkpoint là `u{userId}:{threadId}`, hoặc `anon:{threadId}` với khách ẩn danh.
- Cache chỉ dùng cho nhánh `knowledge`. Trùng khi cosine ≥ 0,95 (distance ≤ 0,05), TTL 24 giờ, không cache nhánh `action`.
- Log hội thoại lưu ở MySQL qua `POST /internal/chat-logs` của backend.
- Widget chat có mặt trên mọi trang, gồm: chữ chạy theo stream, dòng trạng thái khi gọi tool, thẻ phòng bấm được, thẻ xác nhận, nguồn trích dẫn, nút 👍/👎.

## Review Focus

- Tin nhắn mới gửi trong lúc đang có thẻ xác nhận chưa bấm → thao tác đang chờ bị coi là từ chối, tin mới được xử lý, và thẻ cũ trên giao diện chuyển sang trạng thái "Đã hủy" (Task 1, Task 6).
- Mạng chập chờn làm một sự kiện SSE bị cắt giữa hai chunk TCP → parser vẫn ghép đúng (Task 6).
- Người dùng đăng xuất rồi đăng nhập tài khoản khác trên cùng trình duyệt → widget mở thread mới, không hiện hội thoại của người trước (Task 6).
- `GET /threads/:id` dùng `threadId` của người khác → trả rỗng hoặc 404, không lộ nội dung (Task 1).
- Output guard sửa câu trả lời sau khi token đã được stream → giao diện thay toàn bộ nội dung bằng bản đã sửa (Task 1, Task 6).

---

### Task 1: Endpoint chat SSE, resume, lịch sử thread

**Files:**
- Create: `ai-service/app/api/deps.py`, `ai-service/app/api/auth.py`, `ai-service/app/api/stream.py`, `ai-service/app/api/chat.py`; Modify: `ai-service/app/main.py` (lifespan)
- Test: `ai-service/tests/api/test_stream_mapping.py`, `ai-service/tests/api/test_chat_api.py`

**Interfaces:**
- Consumes: `build_graph`, `get_pending_confirm`, `resume_input` (Kế hoạch 3); `make_checkpointer`, `make_store`.
- Produces:
  - `class Principal(BaseModel)`: `user_id: int | None`, `role: str | None`, `token: str | None`.
  - `get_principal(authorization: str | None) -> Principal`: decode HS256 bằng `settings.jwt_secret`; token sai hoặc hết hạn → khách ẩn danh.
  - `thread_key(p: Principal, thread_id: str) -> str`.
  - `TOOL_LABELS: dict[str, str]`, ví dụ `"search_rooms": "Đang tìm phòng phù hợp..."`, `"create_booking": "Đang tạo đơn đặt phòng..."`. Mỗi tool có một nhãn.
  - `async stream_run(graph, graph_input, config) -> AsyncIterator[dict]`: sinh ra `{"event": str, "data": dict}` theo bảng:

    | Nguồn | Sự kiện |
    |---|---|
    | message chunk từ node `answer`, `chitchat`, `agent` có `content` khác rỗng và không phải tool-call chunk | `token {text}` |
    | update của `refuse`, `out_of_scope` | một `token {text}` chứa toàn bộ câu |
    | update `agent` có `tool_calls` | `tool_start {tool, label}` cho mỗi call |
    | update `tools` | `tool_end {tool, ok}` (`ok` = nội dung không bắt đầu bằng `"LỖI"`); với `search_rooms` thành công thì thêm `rooms {items}` |
    | update `answer` | `sources {items}` |
    | update `output_guard` có câu đã bị sửa | `replace {text}` |
    | `__interrupt__` | `confirm_required {actions}` |

    Kết thúc stream thì gửi `done {threadId, logId}`. Gặp exception thì gửi `error {code:"INTERNAL", message}` rồi `done`.
  - `POST /chat {threadId?: str, message: str (1..2000)}`: `EventSourceResponse`. Không có `threadId` thì sinh uuid4. Nếu thread đang chờ xác nhận thì chạy `resume_input(False)` trước (bỏ sự kiện của lần chạy đó, chỉ gửi `tool_end` của thao tác bị hủy), sau đó mới xử lý tin mới.
  - `POST /chat/resume {threadId, approved: bool}`: SSE. Thread không có xác nhận nào đang chờ → `error {code:"NO_PENDING"}`.
  - `GET /threads/{threadId}` trả `{messages: [{role: "user"|"assistant", content}], pendingConfirm: ConfirmRequest | null}`. Thread không thuộc người gọi thì `messages` rỗng.
  - Lifespan dựng một lần: `QdrantClient`, embedder, reranker (gọi rerank thử 1 lần để nạp model), checkpointer, store, graph, cache, `httpx.AsyncClient`. Gắn vào `app.state`. Test override qua `app.dependency_overrides[get_graph]`.

- [ ] **Step 1: Viết test hỏng**:
  - mapping: cho một danh sách sự kiện astream giả (`messages` chunk + `updates`) → đúng thứ tự `token, token, tool_start, tool_end, rooms, done`;
  - API với đồ thị fake (`ScriptedChatModel`):
    - chat ẩn danh "xin chào" → stream kết thúc bằng `done` có `threadId`;
    - kịch bản `delete_room` (role host) → có sự kiện `confirm_required`; `/chat/resume approved=true` → `tool_end ok=true`;
    - gửi tin mới khi đang chờ → respx không nhận request `DELETE`;
    - user B gọi `GET /threads/<thread của A>` → `messages == []`;
    - JWT ký sai secret → xử lý như ẩn danh, không có tool ghi.
- [ ] **Step 2:** Chạy `uv run pytest tests/api -v`. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(ai): streaming chat api with resume and thread history`.

### Task 2: Cache ngữ nghĩa Redis [P1]

**Files:**
- Create: `ai-service/app/cache.py`; Modify: `ai-service/app/agent/graph.py` (thêm node `cache_lookup`), `ai-service/app/agent/nodes.py` (`answer` ghi cache), `ai-service/app/api/ingest.py` (xóa cache khi sync)
- Test: `ai-service/tests/test_cache.py`, `ai-service/tests/agent/test_graph_cache.py`

**Interfaces:**
- Produces:
  - `class CachedAnswer(BaseModel)`: `answer: str`, `sources: list[Source]`.
  - `class AnswerCache(Protocol)`: `async get(query: str) -> CachedAnswer | None`, `async put(query: str, value: CachedAnswer) -> None`, `async clear() -> None`.
  - `RedisSemanticCache(redis_url, embedder, threshold=0.05, ttl=86400)`: bọc `redisvl.extensions.cache.llm.SemanticCache` với vectorizer tự viết dùng `DenseEmbedder`.
  - `InMemorySemanticCache(embedder, threshold=0.05)` dùng cho test.
  - Node `cache_lookup` nằm giữa `rewrite` và `retrieve`, tra theo `rewritten.query`:
    - hit → thêm AIMessage, gán `sources`, thêm flag `"cached"`, rồi đi thẳng tới `output_guard`;
    - miss → `retrieve`.
  - Node `answer` gọi `put` khi có ít nhất 1 source.
  - `/ingest/sync` và `/ingest/full` gọi `cache.clear()`. Đây là lựa chọn đơn giản: xóa toàn bộ thay vì chỉ phần liên quan (ghi chú trong code).

- [ ] **Step 1: Viết test hỏng**:
  - in-memory cache: `put("chính sách hủy thế nào")` rồi `get` đúng câu đó → hit;
  - câu khác hẳn → miss (dùng `HashEmbedder`);
  - đồ thị: hỏi cùng một câu `knowledge` hai lần → lần hai không gọi `main_llm` (scripted chỉ có 1 câu trả lời) và state có flag `cached`;
  - intent `action` không bao giờ gọi `cache.get`.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(ai): semantic answer cache for knowledge branch`.

### Task 3: Log hội thoại, phản hồi 👍/👎, metrics Prometheus

**Files:**
- Create: `ai-service/app/chatlog.py`, `ai-service/app/metrics.py`, `ai-service/app/api/feedback.py`; Modify: `ai-service/app/api/stream.py`
- Test: `ai-service/tests/api/test_chatlog.py`

**Interfaces:**
- Consumes: backend `POST /internal/chat-logs`, `PATCH /internal/chat-logs/:id/feedback` (Kế hoạch 1, Task 8).
- Produces:
  - `class RunStats`: `intent, tools_called: list[str], latency_ms, first_token_ms, tokens_in, tokens_out, cached`. Được thu thập trong `stream_run`; token lấy bằng cách cộng `usage_metadata` của các AIMessage trong lượt.
  - `async post_chat_log(client, thread_id, user_id, role, user_message, answer, stats) -> int | None`: lỗi thì trả `None` và ghi log, không làm hỏng stream. `logId` được đưa vào sự kiện `done`.
  - `POST /feedback {logId: int, rating: 1 | -1}`: chuyển tiếp sang backend kèm service key.
  - Metrics:
    - `chat_requests_total{intent}`, `chat_errors_total`;
    - `chat_first_token_seconds`, `chat_latency_seconds` (histogram);
    - `llm_tokens_total{direction}`, `cache_hits_total`.
  - `GET /metrics`.

- [ ] **Step 1: Viết test hỏng**:
  - sau một lượt chat (đồ thị fake), respx nhận đúng 1 `POST /internal/chat-logs` có `intent` và `toolsCalled`;
  - backend log trả 500 → stream vẫn kết thúc bằng `done` với `logId: null`;
  - `/feedback` chuyển tiếp đúng body;
  - `/metrics` chứa `chat_requests_total`.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(ai): chat logging, feedback, prometheus metrics`.

### Task 4: Khung frontend, API client, đăng nhập

**Files:**
- Create: `frontend/` (Vite React TS + Tailwind), `frontend/src/lib/api.ts`, `frontend/src/auth/AuthContext.tsx`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/pages/RegisterPage.tsx`, `frontend/src/App.tsx`, `frontend/src/components/Layout.tsx`
- Test: `frontend/src/lib/api.test.ts`

**Interfaces:**
- Produces:
  - Biến môi trường: `VITE_API_URL` (mặc định `/api`), `VITE_AI_URL` (mặc định `/ai`).
  - `class ApiError extends Error { status: number; code: string }`.
  - `apiFetch<T>(path: string, init?: RequestInit & { auth?: boolean }): Promise<{ data: T; meta?: Meta }>`: tự gắn `Authorization` lấy từ `localStorage["token"]`; phản hồi khác 2xx → ném `ApiError` với `code` lấy từ `error.code`.
  - `useAuth(): { user: User | null; token: string | null; login(email, password); register(input); logout() }`.
  - Route:
    - `/`, `/homestays/:id`, `/bookings`, `/login`, `/register`;
    - `/host/rooms`, `/host/bookings`, `/host/approvals` (role host);
    - `/admin/approvals`, `/admin/chat-logs`, `/admin/knowledge` (role admin);
    - bọc bởi `RequireRole`.
  - `Layout` gắn `<ChatWidget/>` (Task 6) cho mọi route.

- [ ] **Step 1: Viết test hỏng**: mock `fetch` trả 409 `{error:{code:'BOOKING_OVERLAP',message:'x'}}` → `apiFetch` ném `ApiError` với `code === 'BOOKING_OVERLAP'`; có token trong localStorage → request có header `Authorization: Bearer t`.
- [ ] **Step 2:** `cd frontend && npx vitest run src/lib`. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test, kỳ vọng PASS. `npm run dev` rồi đăng nhập bằng `guest1@homestay.local` → header hiện tên người dùng.
- [ ] **Step 5:** Commit `feat(fe): scaffold, api client, auth`.

### Task 5: Trang khách (tìm phòng, chi tiết, đơn của tôi)

**Files:**
- Create: `frontend/src/pages/SearchPage.tsx`, `frontend/src/pages/HomestayDetailPage.tsx`, `frontend/src/pages/MyBookingsPage.tsx`, `frontend/src/components/BookingForm.tsx`, `frontend/src/components/SearchFilters.tsx`, `frontend/src/lib/format.ts`
- Test: `frontend/src/lib/format.test.ts`, `frontend/src/pages/MyBookingsPage.test.tsx`

**Interfaces:**
- Consumes: backend `rooms/search`, `homestays/:id`, `rooms/:id/availability`, `bookings`, `bookings/mine`, `bookings/:id/cancel`.
- Produces:
  - `formatVnd(n: number): string`, ví dụ `1400000` → `"1.400.000đ"`.
  - `formatDate(iso: string): string`, ví dụ `"2026-12-20"` → `"20/12/2026"`.
  - Bộ lọc gồm: tỉnh (8 tỉnh), ngày nhận/trả, số khách, khoảng giá, tiện ích (12 mã, nhãn tiếng Việt).
  - `BookingForm` gọi availability khi đổi ngày để hiện tổng tiền. Backend trả 409 thì hiện "Phòng đã có người đặt trong khoảng ngày này".
  - Hủy đơn mà nhận 202 thì hiện badge "Chờ chủ nhà duyệt hủy".

- [ ] **Step 1: Viết test hỏng**: `formatVnd(1400000) === '1.400.000đ'`; trên `MyBookingsPage`, bấm Hủy, mock trả 202 → màn hình có chữ "Chờ chủ nhà duyệt hủy".
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test, kỳ vọng PASS. Thử tay: tìm phòng ở Đà Lạt, đặt, rồi hủy.
- [ ] **Step 5:** Commit `feat(fe): guest search, detail, booking pages`.

### Task 6: Widget chat (SSE, thẻ phòng, thẻ xác nhận, nguồn, phản hồi)

**Files:**
- Create: `frontend/src/chat/sse.ts`, `frontend/src/chat/chatApi.ts`, `frontend/src/chat/chatReducer.ts`, `frontend/src/chat/useChat.ts`, `frontend/src/chat/ChatWidget.tsx`, `frontend/src/chat/MessageBubble.tsx`, `frontend/src/chat/RoomCard.tsx`, `frontend/src/chat/ConfirmCard.tsx`, `frontend/src/chat/SourceList.tsx`, `frontend/src/chat/FeedbackButtons.tsx`
- Test: `frontend/src/chat/sse.test.ts`, `frontend/src/chat/chatReducer.test.ts`

**Interfaces:**
- Consumes: SSE của Task 1, `POST /feedback` của Task 3.
- Produces:
  - `parseSSE(stream: ReadableStream<Uint8Array>): AsyncGenerator<{ event: string; data: any }>`: tách sự kiện theo `\n\n`, giữ phần thừa trong buffer giữa các chunk, `JSON.parse` trường `data`.
  - `streamChat(input: { threadId?: string; message: string }, onEvent, signal?)`, `resumeChat(input: { threadId: string; approved: boolean }, onEvent, signal?)`.
  - `type ChatMessage = { id; role: 'user'|'assistant'; text; status?: string; rooms?: RoomCardData[]; sources?: Source[]; confirm?: { actions: PendingAction[]; state: 'pending'|'approved'|'rejected'|'cancelled' }; logId?: number; feedback?: 1|-1; error?: string }`.
  - `chatReducer(state: ChatState, action: ChatAction): ChatState`. Các action:
    - `user_sent`: thêm tin user; nếu có thẻ xác nhận đang `pending` thì đổi sang `cancelled`;
    - `token`: nối chữ vào tin assistant cuối;
    - `replace`: thay toàn bộ text;
    - `tool_start`: gán `status` bằng nhãn;
    - `tool_end`: xóa `status`;
    - `rooms`, `sources`: gắn vào tin assistant cuối;
    - `confirm_required`: gắn `confirm` với state `pending`;
    - `confirm_clicked`: đổi `confirm.state` sang `approved` hoặc `rejected`;
    - `done`: gán `logId`, lưu `threadId`;
    - `error`: gán `error`.
  - `threadId` lưu ở `localStorage["chat:" + (userId ?? "anon")]`. Đổi người dùng thì widget nạp thread của người mới (hoặc mở thread mới) và gọi `GET /threads/:id` để khôi phục lịch sử, kể cả thẻ xác nhận đang chờ.
  - Nội dung assistant hiển thị bằng `react-markdown`. Trích dẫn `[n]` khớp với `SourceList`. `RoomCard` dẫn tới `/homestays/:homestayId`.

- [ ] **Step 1: Viết test hỏng**:
  - `parseSSE` trên stream có 2 chunk, trong đó một sự kiện bị cắt đôi (`'event: token\ndata: {"te'` + `'xt":"Xin"}\n\n'`) → ra đúng 1 sự kiện với `data.text === 'Xin'`;
  - một chunk chứa 3 sự kiện → ra 3 sự kiện;
  - reducer: `token "Xin"` + `token " chào"` → text là `"Xin chào"`;
  - `replace "A"` → text là `"A"`;
  - `confirm_required` rồi `user_sent` → `confirm.state === 'cancelled'`;
  - `tool_start` rồi `tool_end` → `status` là `undefined`.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test, kỳ vọng PASS. Thử tay:
  - ẩn danh hỏi "chính sách hủy của homestay ở Đà Lạt";
  - đăng nhập guest, gõ "đặt giúp mình phòng 2 người ở Sa Pa 20–22/12" → hiện thẻ phòng; bấm xác nhận → đơn xuất hiện trong "Đơn của tôi".
- [ ] **Step 5:** Commit `feat(fe): streaming chat widget with confirm cards`.

### Task 7: Trang chủ nhà (phòng, đơn, duyệt) [P1]

**Files:**
- Create: `frontend/src/pages/host/HostRoomsPage.tsx`, `frontend/src/pages/host/HostBookingsPage.tsx`, `frontend/src/pages/ApprovalsPage.tsx` (dùng chung cho host và admin), `frontend/src/components/RoomForm.tsx`
- Test: `frontend/src/pages/ApprovalsPage.test.tsx`

**Interfaces:**
- Consumes: backend CRUD homestay/phòng, `host/bookings`, `bookings/:id/confirm|reject`, `approvals`.
- Produces: các trang theo route của Task 4. `ApprovalsPage` hiện loại yêu cầu, mã đơn, lý do, người gửi, có nút Duyệt/Từ chối.

- [ ] **Step 1: Viết test hỏng**: bấm "Duyệt" trên một yêu cầu `late_cancellation` → gọi `POST /approvals/5/approve`, dòng đó biến khỏi danh sách đang chờ.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test, kỳ vọng PASS. Thử tay luồng hủy muộn: guest hủy qua chat → host duyệt trên trang → đơn chuyển "Đã hủy".
- [ ] **Step 5:** Commit `feat(fe): host management and approvals pages`.

### Task 8: Trang admin (log hội thoại, tài liệu tri thức, re-index) [P1]

**Files:**
- Create: `frontend/src/pages/admin/ChatLogsPage.tsx`, `frontend/src/pages/admin/KnowledgeDocsPage.tsx`; Modify: `backend/src/modules/knowledge-docs/*` (thêm route reindex)
- Test: `backend/tests/reindex.test.ts`, `frontend/src/pages/admin/ChatLogsPage.test.tsx`

**Interfaces:**
- Produces:
  - Backend `POST /api/v1/admin/reindex` (chỉ admin): gọi `POST {AI_SERVICE_URL}/ingest/full` kèm service key; trả 202. ai-service không chạy thì trả 502 `AI_UNAVAILABLE`.
  - `ChatLogsPage`: bảng có các cột thời gian, intent, câu hỏi, câu trả lời (rút gọn), tool đã gọi, độ trễ, cached, 👍/👎; lọc theo `feedback` và `intent`; bấm một dòng thì xem đầy đủ.
  - `KnowledgeDocsPage`: CRUD tài liệu, có nút "Re-index toàn bộ".

- [ ] **Step 1: Viết test hỏng**:
  - backend: guest gọi reindex → 403; admin gọi khi ai-service bị mock lỗi → 502;
  - frontend: chọn lọc "👎" → request có `feedback=-1`.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat: admin chat logs, knowledge docs and reindex`.

### Task 9: Đóng gói toàn bộ hệ thống bằng Docker Compose

**Files:**
- Create: `ai-service/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `infra/smoke.sh`; Modify: `infra/docker-compose.yml`

**Interfaces:**
- Produces:
  - Service `ai-service`: `python:3.11-slim` + uv; volume `hf_cache:/root/.cache/huggingface` để model chỉ tải một lần; healthcheck `/health`; `depends_on` qdrant, redis, backend.
  - Service `frontend`: build Vite rồi phục vụ bằng `nginx:alpine`. Trong `nginx.conf`:
    - `/api/` → `backend:4000/api/`;
    - `/ai/` → `ai-service:8000/`, với `proxy_buffering off; proxy_read_timeout 300s;`;
    - fallback SPA về `index.html`.
  - `infra/smoke.sh`: chờ mọi service healthy → đăng nhập `guest1` qua `/api` → `POST /ai/chat` "xin chào" → kiểm output có `event: done`. Thoát mã 0 nếu thành công.

- [ ] **Step 1:** Viết `infra/smoke.sh`, chạy trước khi đóng gói xong. Kỳ vọng FAIL.
- [ ] **Step 2:** Viết các Dockerfile, `nginx.conf` và cập nhật compose.
- [ ] **Step 3:** Chạy `docker compose -f infra/docker-compose.yml up -d --build`, rồi seed (`docker compose exec backend npx prisma db seed`) và ingest (`docker compose exec ai-service python -m app.ingest.pipeline --full`).
- [ ] **Step 4:** Chạy `bash infra/smoke.sh`. Kỳ vọng in `SMOKE OK`, mã thoát 0.
- [ ] **Step 5:** Commit `chore: full-stack docker compose and smoke test`.
