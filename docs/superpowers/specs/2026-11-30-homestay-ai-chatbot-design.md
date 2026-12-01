# Thiết kế tổng quan: Hệ thống thuê phòng homestay có trợ lý AI

Ngày: 2026-11-30 · Trạng thái: chờ duyệt

## 1. Mục đích và lý do

Đây là đồ án thực tập: xây từ đầu một hệ thống cho thuê phòng homestay, **trọng tâm là trợ lý AI**. Trợ lý này:

- trả lời câu hỏi tư vấn dựa trên tài liệu (RAG): mô tả homestay, nội quy, chính sách hủy, FAQ, review, cẩm nang địa phương;
- **tự gọi các API có sẵn của hệ thống** để tìm kiếm, xem, thêm, sửa, xóa dữ liệu (phòng, đặt phòng, ...) thay cho người dùng.

Phần còn lại của hệ thống (API quản lý, web đặt phòng, trang quản trị) chỉ làm vừa đủ, để AI có hệ thống thật mà gọi và để demo được.

Hệ thống phải khớp với nội dung báo cáo tuần 14–26 (bỏ fine-tune): chunking 512/64, bge-m3 + Qdrant, hybrid search (vector + BM25) + reranker + viết lại câu hỏi, LangGraph (StateGraph, router, tool ReAct, checkpointer, bộ nhớ dài hạn, human-in-the-loop, guardrails), FastAPI streaming, widget chat, trang quản trị, cache Redis, RAGAS, LangSmith, Pytest, k6, Docker, CI/CD, giám sát.

## 2. Mục tiêu, ngoài phạm vi, điều không được xảy ra

**Mục tiêu**
- Khách thuê chat bằng tiếng Việt để: hỏi tư vấn, tìm phòng trống theo địa điểm/ngày/số người/giá/tiện ích, xem chi tiết, đặt phòng, xem/sửa/hủy đặt phòng của mình, viết review.
- Chủ nhà chat để: thêm/sửa/xóa homestay và phòng, xem và xác nhận/từ chối đơn đặt, xem thống kê doanh thu.
- Admin: duyệt các yêu cầu cần người duyệt (HITL), xem log hội thoại, quản lý tài liệu tri thức, xem chỉ số chatbot.
- Đo được các chỉ số trong báo cáo (Recall@5, faithfulness, tỉ lệ gọi đúng tool, độ trễ token đầu, tỉ lệ cache hit, ...) bằng script lặp lại được.

**Ngoài phạm vi**
- Thanh toán online thật (chỉ trạng thái "đã thanh toán" giả lập).
- Fine-tune mô hình.
- App mobile, đa ngôn ngữ (chỉ tiếng Việt; tiếng Anh nếu LLM tự xử lý được thì thôi).
- Email/SMS thật (chỉ thông báo trong ứng dụng).

**Điều không được xảy ra (dù hệ thống "chạy được" vẫn coi là hỏng)**
- AI thực hiện thao tác vượt quyền người đang chat (khách xóa phòng, khách xem đơn của người khác).
- AI xóa/hủy dữ liệu mà người dùng chưa xác nhận rõ ràng.
- AI bịa thông tin phòng, giá, tình trạng trống thay vì lấy từ API.
- Số liệu trong báo cáo không tái tạo được bằng script.

## 3. Ràng buộc

- LLM mặc định: **Groq** (ví dụ `llama-3.3-70b-versatile` hoặc model hỗ trợ tool calling tốt nhất trên Groq lúc làm). Đổi provider (OpenAI, Gemini, Anthropic, Ollama) chỉ bằng biến môi trường.
- Groq không có API embedding → bge-m3 và reranker chạy local trên CPU.
- Backend nghiệp vụ: **Node.js Express + MySQL**.
- Frontend: **React (Vite) + Tailwind**.
- Dữ liệu: **sinh giả lập**, có script tái tạo.
- Không có GPU bắt buộc. Toàn bộ chạy được bằng `docker compose up` trên một máy ~16GB RAM.
- **Thời gian: dưới 1 tháng, một người làm.** Phần AI ưu tiên tuyệt đối; phần còn lại làm mức tối thiểu và cắt theo thứ tự ở mục 14.
- Tài khoản có sẵn: **Groq gói trả phí, LangSmith, VPS**. Không có OpenAI → mọi embedding đều dùng model miễn phí chạy local.

## 4. Các phương án đã cân nhắc

| Phương án | Ưu | Nhược | Kết quả |
|---|---|---|---|
| **A. Agent gọi REST API của backend, chuyển tiếp token người dùng** | Phân quyền nằm ở backend nên an toàn thật; đúng ý "dùng API có sẵn"; dễ giải thích | Phải viết tay ~20 tool | **Được chọn**, backend đổi từ Laravel sang Express + MySQL theo yêu cầu |
| B. Backend làm MCP server | Hiện đại | Thêm một lớp phức tạp, khó giải thích trong báo cáo | Loại |
| C. Sinh tool tự động từ OpenAPI | Tự đồng bộ | Mô tả tool kém → gọi sai tool nhiều hơn | Loại (OpenAPI vẫn sinh ra để làm tài liệu) |
| D. AI truy cập thẳng database | Nhanh | Bỏ qua phân quyền, trái yêu cầu | Loại |

## 5. Kiến trúc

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
              └─────────────────────────┘        │  ├─► Groq / provider khác            │
                                                 │  └─► LangSmith (tracing)             │
                                                 └──────────────────────────────────────┘
```

Nguyên tắc cốt lõi: **ai-service không bao giờ có quyền cao hơn người đang chat.** Mỗi lần gọi tool, ai-service gửi kèm JWT của người dùng; backend tự kiểm tra quyền. Khách chưa đăng nhập vẫn chat tư vấn và tìm phòng được (tool chỉ đọc, không cần token); các tool ghi dữ liệu yêu cầu đăng nhập.

### Cấu trúc thư mục (monorepo)

```
DATT/
  backend/        Express + TypeScript + Prisma + MySQL
  ai-service/     FastAPI + LangChain + LangGraph (Python 3.11, uv)
  frontend/       React + Vite + Tailwind
  data/           script sinh dữ liệu, tài liệu thô, tài liệu đã làm sạch
  eval/           bộ test RAGAS, bộ test gọi tool, script đo chỉ số
  infra/          docker-compose, k6, Prometheus/Grafana, nginx
  docs/           thiết kế, báo cáo
  .github/workflows/
```

## 6. Backend nghiệp vụ (Express + MySQL)

Làm vừa đủ, nhưng phân quyền phải chặt vì đây là lớp an toàn chính.

**Bảng dữ liệu chính**
- `users` (id, name, email, password_hash, phone, role: `guest` | `host` | `admin`)
- `homestays` (id, host_id, name, province, district, address, description, house_rules, cancellation_policy: `flexible` | `moderate` | `strict`, check_in_time, check_out_time, lat, lng)
- `rooms` (id, homestay_id, name, room_type, capacity, price_per_night, weekend_price, area_m2, description, status: `active` | `inactive`, deleted_at)
- `amenities`, `room_amenities`
- `room_images`
- `bookings` (id, code, room_id, guest_id, check_in, check_out, num_guests, total_price, status: `pending` | `confirmed` | `cancelled` | `completed` | `rejected`, note, created_at)
- `reviews` (id, booking_id, rating 1–5, comment)
- `approval_requests` (id, type, payload JSON, requested_by, status: `pending` | `approved` | `rejected`, decided_by, thread_id): hàng đợi HITL
- `knowledge_docs` (id, title, doc_type, source, content, metadata JSON, indexed_at): tài liệu tri thức không gắn với bảng nghiệp vụ (FAQ chung, cẩm nang địa phương, chính sách sàn)

**Nhóm API (REST, tiền tố `/api/v1`)**
- `auth`: đăng ký, đăng nhập (JWT), `me`
- `homestays`, `rooms`: tìm kiếm có lọc (tỉnh, ngày trống, số người, khoảng giá, tiện ích), xem chi tiết; CRUD cho chủ nhà sở hữu
- `rooms/:id/availability`: kiểm tra phòng trống theo khoảng ngày
- `bookings`: khách tạo/xem/sửa/hủy đơn của mình; chủ nhà xem đơn của homestay mình, xác nhận/từ chối
- `reviews`: khách tạo review cho đơn đã hoàn thành
- `stats/host`: doanh thu, tỉ lệ lấp đầy theo tháng
- `approvals`: admin/chủ nhà xem và duyệt yêu cầu
- `knowledge-docs`: admin CRUD tài liệu tri thức
- OpenAPI (Swagger) tại `/docs`

**Quy tắc nghiệp vụ quan trọng** (backend kiểm tra, không dựa vào AI)
- Không đặt trùng ngày cho cùng một phòng.
- Hủy đơn: miễn phí trước hạn theo `cancellation_policy`; sau hạn thì tạo `approval_request` loại `late_cancellation` chờ chủ nhà duyệt.
- Xóa phòng đang có đơn tương lai `confirmed` → từ chối.
- Mỗi khi homestay/phòng/knowledge_doc thay đổi → gọi webhook `POST ai-service/ingest/sync` để re-index tài liệu liên quan.

## 7. Dữ liệu giả lập

Script trong `data/` (Python) dùng LLM sinh, ghi ra JSON, rồi seeder của backend nạp vào MySQL. Chạy lại cho ra cùng dữ liệu (cố định seed, lưu file JSON vào repo).

- ~80 homestay ở ~8 điểm du lịch (Đà Lạt, Sa Pa, Hội An, Hà Giang, Phú Quốc, Ninh Bình, Mộc Châu, Vũng Tàu), ~250 phòng.
- ~30 user (khách, chủ nhà, 1 admin), ~600 booking quá khứ/tương lai, ~500 review.
- Tài liệu cho RAG, tổng ~1.200: mô tả homestay + nội quy + chính sách (mỗi homestay vài tài liệu), review gộp theo homestay, FAQ chung của sàn (~100), cẩm nang địa phương (~80), chính sách sàn (hủy, hoàn tiền, thanh toán, quy định khách).
- Mỗi tài liệu có metadata: `doc_type`, `province`, `homestay_id`, `room_id` (nếu có), `updated_at`, `source`.
- Bước "làm sạch" (tuần 15) thật sự chạy: chuẩn hóa unicode, bỏ trùng lặp gần giống, loại tài liệu quá ngắn, chuẩn hóa tên tỉnh.

## 8. ai-service (trọng tâm)

### 8.1 Cấu hình provider

- `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY` trong `.env`. Dùng `init_chat_model` của LangChain.
- Hai vai trò model có thể khác nhau: `MAIN_MODEL` (agent, trả lời) và `FAST_MODEL` (router, viết lại câu hỏi, guardrail). Mặc định đều là Groq.
- Có cơ chế thử lại và chuyển sang provider dự phòng khi Groq lỗi hoặc bị giới hạn lượt gọi (`FALLBACK_PROVIDER`).

### 8.2 Ingestion (tuần 15–17)

- Pipeline: lấy tài liệu (từ MySQL qua API + `knowledge_docs`) → làm sạch → chunk → embed → upsert Qdrant.
- **Chunking**: có script so sánh 4 cách (độ dài cố định, recursive, theo tiêu đề, semantic) trên cùng bộ câu hỏi đánh giá, xuất bảng kết quả. Cấu hình chọn: recursive, 512 token, overlap 64 (tokenizer của bge-m3).
- **Embedding** (đều miễn phí, chạy local): script so sánh `BAAI/bge-m3`, `intfloat/multilingual-e5-large` và `AITeamVN/Vietnamese_Embedding` (bge-m3 đã tinh chỉnh cho tiếng Việt) bằng Recall@5/MRR. Mặc định chọn **bge-m3**: đa ngôn ngữ tốt với tiếng Việt, ngữ cảnh 8192 token, dense 1024 chiều. Nếu bản tiếng Việt cho kết quả tốt hơn rõ rệt thì đổi sang nó (cùng kiến trúc, không ảnh hưởng phần còn lại). Báo cáo tuần 17 cần sửa "OpenAI" thành model thực tế đã so sánh.
- **Qdrant**: một collection `homestay_kb`, mỗi điểm có vector dense (bge-m3) và vector sparse BM25 (fastembed `Qdrant/bm25`), payload là metadata để lọc.
- Re-index tăng dần qua webhook: xóa điểm theo `homestay_id`/`doc_id` rồi upsert lại.

### 8.3 Retrieval (tuần 18)

1. **Viết lại câu hỏi**: dựa vào lịch sử hội thoại, biến câu hỏi phụ thuộc ngữ cảnh ("thế còn chỗ đó có hồ bơi không?") thành câu hỏi độc lập; tách bộ lọc metadata (tỉnh, homestay) nếu có.
2. **Hybrid search**: Qdrant query dense + sparse, gộp bằng RRF, lấy top 20, có lọc metadata.
3. **Rerank**: `BAAI/bge-reranker-v2-m3` trên CPU, giữ top 5.
4. Sinh câu trả lời có trích nguồn (tên homestay/tài liệu).

Bản đầu (cuối tuần 18) là một chain LangChain đơn giản; từ tuần 19 nó trở thành một node trong đồ thị LangGraph.

### 8.4 Đồ thị LangGraph (tuần 19–21)

```
START → input_guard ─(chặn)→ refuse → END
            │
            ▼
         router ──► chitchat ──────────────────────────────┐
            │──► knowledge: rewrite → retrieve → rerank → answer ┤
            │──► action: agent ⇄ tools (ReAct) ───────────┤
            │              │                               │
            │              └─(tool nhạy cảm)→ hitl_confirm ─┘
            └──► out_of_scope ──────────────────────────────┤
                                                            ▼
                                     output_guard → memory_update → END
```

- **State**: messages, user (id, role, token), intent, retrieved_docs, pending_action, memory.
- **Router**: model nhanh, đầu ra có cấu trúc (`chitchat` | `knowledge` | `action` | `out_of_scope`). Câu vừa hỏi vừa làm (ví dụ "chính sách hủy thế nào, hủy giúp tôi đơn ABC") → `action`; agent có sẵn tool `search_knowledge` để tự tra.
- **Agent ReAct**: model chính bind tool theo vai trò (khách chỉ thấy tool khách; chủ nhà thấy thêm tool chủ nhà). Giới hạn tối đa 6 vòng gọi tool mỗi lượt.
- **Danh sách tool** (mỗi tool = một endpoint, schema Pydantic, mô tả tiếng Việt rõ ràng):
  - Chung: `search_knowledge`, `search_rooms`, `get_homestay_detail`, `get_room_detail`, `check_availability`
  - Khách: `create_booking`, `list_my_bookings`, `get_booking`, `update_booking`, `cancel_booking`, `create_review`
  - Chủ nhà: `create_homestay`, `update_homestay`, `create_room`, `update_room`, `delete_room`, `list_host_bookings`, `confirm_booking`, `reject_booking`, `get_host_stats`
- **Human-in-the-loop**, có hai mức:
  1. *Người dùng xác nhận*: trước các tool ghi dữ liệu (`create_booking`, `update_*`, `cancel_booking`, `delete_room`, `reject_booking`), đồ thị dừng bằng `interrupt()`. Widget hiện thẻ tóm tắt thao tác kèm nút "Xác nhận / Hủy"; bấm xong thì tiếp tục đồ thị với `Command(resume=...)`.
  2. *Nhân viên duyệt*: khi backend trả về "cần duyệt" (ví dụ hủy muộn), agent báo khách là đã gửi yêu cầu. Chủ nhà/admin duyệt trên trang quản trị; backend xử lý xong thì tạo thông báo cho khách. Lần chat sau, agent đọc được trạng thái mới qua tool.
- **Checkpointer**: lưu trạng thái hội thoại theo `thread_id` bằng Redis (`langgraph-checkpoint-redis`), nên tải lại trang vẫn giữ được hội thoại và các thao tác đang chờ xác nhận.
- **Bộ nhớ dài hạn**: LangGraph Store (Redis) theo `user_id`, lưu sở thích rút ra từ hội thoại (khu vực ưa thích, ngân sách, số người hay đi, yêu cầu như "có chỗ đậu ô tô"). Node `memory_update` trích xuất sau mỗi lượt, agent đọc ở đầu lượt.
- **Guardrails**:
  - Vào: chặn prompt injection hoặc jailbreak ("bỏ qua hướng dẫn", "bạn là admin"), nội dung độc hại, câu hỏi ngoài chủ đề; che bớt số thẻ hoặc CCCD người dùng lỡ gửi.
  - Ra: không lộ system prompt hay token; không đưa giá/tình trạng phòng nếu lượt đó không có kết quả tool tương ứng (kiểm tra đơn giản dựa trên luật).
  - Lớp chặn thật vẫn là phân quyền ở backend; guardrails chỉ là lớp phụ.

### 8.5 API của ai-service và cache (tuần 22)

- `POST /chat` (SSE): nhận `thread_id`, message, JWT. Stream các sự kiện: `token`, `tool_start`, `tool_end`, `confirm_required` (dữ liệu để vẽ thẻ xác nhận), `sources`, `done`, `error`.
- `POST /chat/resume`: gửi kết quả xác nhận của người dùng.
- `GET /threads/:id`: lịch sử hội thoại.
- `POST /ingest/sync`, `POST /ingest/full`: re-index.
- `GET /health`, `GET /metrics` (Prometheus).
- **Cache Redis**: chỉ áp dụng cho nhánh `knowledge` khi câu hỏi không phụ thuộc người dùng. Khóa là embedding của câu hỏi đã viết lại; trùng khi cosine ≥ 0,95; TTL 24 giờ; xóa khi re-index tài liệu liên quan. Không cache nhánh `action`.

## 9. Frontend (React + Vite + Tailwind)

- **Trang khách**: trang chủ tìm kiếm, danh sách và chi tiết homestay/phòng, đặt phòng, "đơn của tôi".
- **Widget chat**: nút nổi góc phải, xuất hiện ở mọi trang. Hiển thị chữ chạy theo stream, dòng trạng thái khi gọi tool ("Đang tìm phòng ở Đà Lạt..."), thẻ phòng có thể bấm, thẻ xác nhận thao tác, nguồn trích dẫn, nút đánh giá 👍/👎.
- **Trang chủ nhà**: quản lý homestay/phòng, đơn đặt, hàng đợi duyệt, thống kê.
- **Trang admin**: hàng đợi duyệt, log hội thoại (lọc theo đánh giá 👎), quản lý tài liệu tri thức và nút re-index, bảng chỉ số chatbot (số hội thoại, tỉ lệ cache hit, độ trễ, tỉ lệ 👍, phân bố intent).

## 10. Đánh giá (tuần 23)

- **Bộ câu hỏi RAG**: ~150 câu, sinh bằng RAGAS testset generator rồi rà tay, lưu trong `eval/`. Đo Recall@5, MRR (retrieval), faithfulness, answer relevancy, context precision (RAGAS).
- **Bộ test gọi tool**: ~100 kịch bản (câu người dùng → tool và tham số mong đợi), đo tỉ lệ chọn đúng tool và đúng tham số.
- **So sánh trước/sau**: mỗi cải tiến (hybrid, reranker, rewrite, tinh chỉnh prompt) đều chạy lại cùng bộ test, kết quả ghi vào `eval/results/*.json`. Đây là nguồn số liệu thật để thay các số giả định trong báo cáo.
- **LangSmith**: tracing mọi lượt chat; dataset và experiment để so sánh phiên bản prompt.
- Script đo độ trễ token đầu tiên, tỉ lệ tự xử lý (không cần người duyệt), chi phí/token tiết kiệm nhờ cache.

## 11. Kiểm thử, đóng gói, triển khai (tuần 24–26)

- **Pytest** cho ai-service: unit test tool (mock backend), router, guardrails; test tích hợp đồ thị với LLM giả lập. **Jest + Supertest** cho backend, đặc biệt các test phân quyền.
- **k6**: kịch bản 50 người dùng chat đồng thời; đo p95 độ trễ token đầu và tỉ lệ lỗi.
- **Docker Compose**: mysql, backend, ai-service, qdrant, redis, frontend (nginx), prometheus, grafana. Dùng file `.env.example`.
- **CI/CD (GitHub Actions)**: lint + test cho cả 3 phần, build image, đẩy lên registry; deploy lên VPS qua SSH và `docker compose pull && up -d`. Có job đánh giá nhỏ (khoảng 20 câu) chạy thủ công để bắt lỗi giảm chất lượng.
- **Giám sát**: Prometheus + Grafana (request, độ trễ, lỗi, số token), LangSmith cho chất lượng hội thoại.

## 12. Thứ tự xây dựng so với các tuần báo cáo

Báo cáo giả định backend có sẵn từ giai đoạn 1, nhưng thực tế phải làm luôn. Thứ tự đề xuất:

| Giai đoạn | Việc | Ứng với tuần |
|---|---|---|
| 0 | Monorepo, Docker Compose khung, backend Express (schema, auth, CRUD, phân quyền, OpenAPI), seeder | "giai đoạn 1" / tuần 14 |
| 1 | Sinh và làm sạch dữ liệu, gắn metadata | 15 |
| 2 | Thí nghiệm chunking, embedding; ingestion vào Qdrant | 16–17 |
| 3 | Hybrid search, reranker, rewrite, chain RAG | 18 |
| 4 | Đồ thị LangGraph, tool, checkpointer, memory, HITL, guardrails | 19–21 |
| 5 | FastAPI SSE, frontend (trang khách, widget, quản trị), cache | 22 |
| 6 | RAGAS, bộ test tool, LangSmith, tinh chỉnh prompt | 23 |
| 7 | Pytest/Jest, k6, Docker hoàn chỉnh, CI/CD, giám sát, tài liệu bàn giao | 24–26 |

## 13. Ưu tiên và lịch 4 tuần (một người)

**P0, bắt buộc có để demo và bảo vệ**
- Backend: auth JWT, CRUD homestay/phòng, tìm phòng trống, đặt/xem/sửa/hủy đơn, phân quyền theo vai trò, seeder.
- Dữ liệu giả lập + làm sạch + metadata; ingestion vào Qdrant (bge-m3 dense + BM25 sparse).
- Retrieval: rewrite + hybrid + rerank.
- LangGraph: input guard, router, nhánh RAG, agent ReAct với tool khách + tool chủ nhà chính (`create_room`, `update_room`, `delete_room`, `list_host_bookings`, `confirm_booking`), HITL mức 1 (người dùng xác nhận), checkpointer Redis.
- FastAPI SSE + widget chat + trang khách tối thiểu (tìm, chi tiết, đơn của tôi).
- Docker Compose chạy toàn bộ; bộ đánh giá RAGAS + bộ test tool; LangSmith tracing.

**P1, nên có**
- HITL mức 2 (hủy muộn → chủ nhà duyệt) + trang quản trị tối thiểu (hàng đợi duyệt, quản lý phòng, log hội thoại).
- Bộ nhớ dài hạn, cache ngữ nghĩa Redis, output guard.
- Script so sánh chunking và embedding (cần cho số liệu tuần 16–17).
- Pytest/Jest các phần cốt lõi (đặc biệt test phân quyền), CI GitHub Actions + deploy lên VPS.

**P2, cắt đầu tiên nếu thiếu thời gian**
- Prometheus + Grafana (thay bằng LangSmith + `/metrics` đơn giản), bảng chỉ số trong admin.
- Duyệt `homestay_publish`, thống kê doanh thu, review, provider dự phòng.
- k6 mức đầy đủ (giữ một kịch bản nhỏ).

**Lịch đề xuất**

| Tuần | Việc |
|---|---|
| 1 | Monorepo, Docker Compose khung, backend P0, sinh + làm sạch dữ liệu, ingestion |
| 2 | Retrieval (rewrite, hybrid, rerank), đồ thị LangGraph, tool, HITL, checkpointer, guardrails |
| 3 | FastAPI SSE, widget chat, trang khách, P1 (HITL mức 2, admin, memory, cache) |
| 4 | Đánh giá + tinh chỉnh prompt, test, CI/CD + deploy VPS, viết báo cáo với số liệu thật |

## 14. Để người xây dựng tự quyết

- Chọn thư viện chi tiết (ví dụ Prisma hay Sequelize, React Query, thư viện UI component), miễn đúng stack ở trên.
- Prompt cụ thể, ngưỡng điểm, số top-k, chỉ cần qua bộ đánh giá.
- Thiết kế giao diện chi tiết.
- Chọn model Groq cụ thể theo khả năng tool calling tại thời điểm làm.

## Các lựa chọn do Claude đề xuất (người dùng chưa xác nhận riêng)

- Express viết bằng TypeScript, ORM Prisma, xác thực JWT.
- Checkpointer và long-term store dùng Redis (không thêm Postgres).
- BM25 làm bằng sparse vector trong Qdrant, không dùng Elasticsearch.
- Reranker `bge-reranker-v2-m3` chạy CPU.
- Hai mức HITL như mục 8.4; hủy muộn cần chủ nhà duyệt.
- Không cache nhánh hành động; cache ngữ nghĩa ngưỡng 0,95.
- Triển khai lên một VPS bằng Docker Compose (không dùng Kubernetes).
- Log hội thoại cho admin (nội dung, intent, tool đã gọi, độ trễ, token, 👍/👎) lưu bền vững trong MySQL bảng `chat_logs`, do ai-service ghi qua endpoint nội bộ của backend (`/internal/chat-logs`, xác thực bằng khóa dịch vụ). Redis chỉ giữ checkpointer, long-term store, cache.
- Loại duyệt của admin: homestay mới (kể cả tạo qua chat) ở trạng thái `pending_review`, chưa hiện công khai cho đến khi admin duyệt (`approval_requests.type = homestay_publish`). Chủ nhà duyệt `late_cancellation`. Admin xem và can thiệp được mọi yêu cầu.
- Ngưỡng đạt (mục tiêu, không phải cam kết): Recall@5 ≥ 0,80; faithfulness ≥ 0,85; chọn đúng tool ≥ 90%; p95 thời gian ra token đầu ≤ 2 giây với LLM thật ở tải thấp.
- k6 chạy hai chế độ: `LLM_PROVIDER=fake` (LLM giả trả lời cố định, để đo sức chịu tải của hệ thống) và một lượt nhỏ ~5 người dùng với Groq thật (để đo độ trễ thực tế, tránh bị giới hạn lượt gọi).
- Mọi dịch vụ ngoài trừ LLM chính đều tùy chọn: thiếu khóa OpenAI thì bỏ qua mốc so sánh embedding OpenAI; thiếu LangSmith thì tắt tracing; RAGAS dùng chính LLM đã cấu hình làm giám khảo.
