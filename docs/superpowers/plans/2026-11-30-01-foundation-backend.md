# Kế hoạch 1: Nền tảng và backend nghiệp vụ

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dựng monorepo, hạ tầng Docker và API Express + MySQL cho homestay, đủ để agent AI gọi vào, với phân quyền chặt.

**Architecture:** Express (TypeScript) chia module theo nghiệp vụ (auth, homestays, rooms, bookings, approvals, knowledge-docs, internal). Prisma làm ORM cho MySQL, zod để validate và sinh OpenAPI. Phân quyền nằm trong middleware và service, không dựa vào phía gọi.

**Tech Stack:** Node 20, Express 4, TypeScript, Prisma 5, MySQL 8, zod, jsonwebtoken, bcryptjs, @asteasolutions/zod-to-openapi, swagger-ui-express, Jest + Supertest, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-11-30-homestay-ai-chatbot-design.md` (mục 5, 6)

## Global Constraints

- Backend: Node.js Express + MySQL, viết bằng TypeScript + Prisma.
- Xác thực JWT HS256, hạn 7 ngày, payload `{ sub: userId, role }`.
- Vai trò `guest` | `host` | `admin`. Tự đăng ký chỉ được chọn `guest` hoặc `host`; `admin` chỉ tạo qua seed.
- Tiền tố API `/api/v1`. Endpoint nội bộ `/internal/*` bắt buộc header `X-Service-Key`.
- Phản hồi thành công `{data, meta?}`, lỗi `{error:{code,message}}`.
- Hai đơn trùng nhau khi (trạng thái `pending` hoặc `confirmed`) và `a.checkIn < b.checkOut` và `a.checkOut > b.checkIn`.
- Hạn hủy miễn phí: `flexible` 1 ngày, `moderate` 5 ngày, `strict` 14 ngày trước ngày check-in.
- Giá đêm thứ Sáu và thứ Bảy dùng `weekendPrice` nếu có, các đêm còn lại dùng `pricePerNight`.
- Phân trang: `page` mặc định 1, `limit` mặc định 10, tối đa 50.
- Mọi thay đổi homestay, phòng hoặc knowledge doc phải gọi webhook re-index sang ai-service. Webhook lỗi thì chỉ ghi log, không làm hỏng request.

## Review Focus

- Hai request đặt cùng một phòng, cùng khoảng ngày gửi đồng thời → chỉ một đơn được tạo, đơn còn lại nhận 409 `BOOKING_OVERLAP` (test trong Task 6).
- Khách gọi `GET /bookings/:id` với đơn của người khác → 404, không phải 403, để không lộ việc đơn đó tồn tại (Task 6).
- Ngày check-out trùng ngày check-in của đơn khác → không coi là trùng (Task 5).
- `PATCH /rooms/:id` gửi kèm `homestayId` của chủ nhà khác → trường đó bị bỏ qua, phòng không bị chuyển chủ (Task 4).
- Phòng đã xóa mềm không hiện trong tìm kiếm và không đặt được (Task 5, Task 6).

---

### Task 1: Monorepo, git và hạ tầng Docker

**Files:**
- Create: `.gitignore`, `.env.example`, `README.md`, `infra/docker-compose.yml`

**Interfaces:**
- Produces: các service compose `mysql` (image `mysql:8.4`, DB `homestay`, user `app`), `redis` (image `redis/redis-stack-server:7.4.0-v1`, cần cho langgraph-checkpoint-redis và redisvl), `qdrant` (image `qdrant/qdrant:v1.12.4`), mỗi service có healthcheck. Biến trong `.env.example`: `MYSQL_ROOT_PASSWORD, MYSQL_PASSWORD, DATABASE_URL, DATABASE_URL_TEST, JWT_SECRET, SERVICE_KEY, AI_SERVICE_URL, BACKEND_URL, REDIS_URL, QDRANT_URL, GROQ_API_KEY, MAIN_MODEL, FAST_MODEL, FALLBACK_MODEL, LANGSMITH_API_KEY, LANGSMITH_TRACING, LANGSMITH_PROJECT`.

- [ ] **Step 1:** `git init` ở `e:\DATT`; `.gitignore` gồm `node_modules, dist, .env, .venv, __pycache__, *.pyc, data/raw/cache, .pytest_cache, coverage`.
- [ ] **Step 2:** Viết `infra/docker-compose.yml` với 3 service trên. Volume đặt tên `mysql_data, qdrant_data, redis_data`. Script khởi tạo MySQL tạo thêm database `homestay_test`.
- [ ] **Step 3:** Chạy `docker compose -f infra/docker-compose.yml --env-file .env up -d` rồi `docker compose -f infra/docker-compose.yml ps`. Kỳ vọng: cả 3 service đều `healthy`.
- [ ] **Step 4:** Commit `chore: monorepo skeleton and infra compose`, kèm cả thư mục `docs/`.

### Task 2: Khung backend, schema Prisma, xử lý lỗi

**Files:**
- Create: `backend/package.json`, `backend/tsconfig.json`, `backend/jest.config.ts`, `backend/prisma/schema.prisma`, `backend/src/app.ts`, `backend/src/server.ts`, `backend/src/config.ts`, `backend/src/lib/prisma.ts`, `backend/src/lib/http-error.ts`, `backend/src/middleware/error.ts`, `backend/src/middleware/validate.ts`, `backend/tests/setup.ts`, `backend/tests/helpers.ts`
- Test: `backend/tests/app.test.ts`

**Interfaces:**
- Produces:
  - `createApp(deps?: { notifier?: Notifier }): Express`. Tạo app không listen; test dùng hàm này.
  - `class HttpError extends Error { constructor(status: number, code: string, message: string) }`
  - `validate(schema: { body?: ZodSchema; query?: ZodSchema; params?: ZodSchema })`: middleware; lỗi trả 400 `VALIDATION_ERROR`, đã parse thì gán vào `req.body/req.query/req.params`.
  - Schema Prisma đủ mọi bảng của mục 6 trong thiết kế: `User, Homestay, Room, Amenity, RoomAmenity, RoomImage, Booking, Review, ApprovalRequest, KnowledgeDoc, ChatLog`. Thêm vào đó:
    - `Homestay.status` enum `published | pending_review | hidden`, mặc định `published` (luồng duyệt là việc P2).
    - `Room.deletedAt DateTime?`.
    - `Booking.code` unique.
    - `ChatLog { id, threadId, userId?, role, intent, userMessage Text, answer Text, toolsCalled Json, latencyMs Int, firstTokenMs Int?, tokensIn Int?, tokensOut Int?, cached Boolean, feedback Int? (1 | -1), createdAt }`.
    - Enum `ApprovalType` gồm `late_cancellation | homestay_publish`.
  - Test helpers: `resetDb(): Promise<void>` (truncate mọi bảng), `makeUser(role, overrides?) → {user, token}`, `makeHomestay(hostId, overrides?)`, `makeRoom(homestayId, overrides?)`.

- [ ] **Step 1: Viết test hỏng**

```ts
// backend/tests/app.test.ts
it('GET /health → 200', async () => {
  const res = await request(createApp()).get('/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ status: 'ok' });
});
it('unknown route → 404 NOT_FOUND', async () => {
  const res = await request(createApp()).get('/api/v1/nope');
  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe('NOT_FOUND');
});
it('thrown HttpError is serialized', async () => { /* mount a test route throwing HttpError(409,'X','m') → 409 {error:{code:'X',message:'m'}} */ });
```

- [ ] **Step 2:** `cd backend && npx jest tests/app.test.ts`. Kỳ vọng FAIL (chưa có `createApp`).
- [ ] **Step 3:** Cài đặt các file trên. `tests/setup.ts` đặt `DATABASE_URL=DATABASE_URL_TEST` và chạy `prisma migrate reset --force --skip-seed` một lần mỗi lượt test (globalSetup). Jest dùng `--runInBand`.
- [ ] **Step 4:** `npx prisma migrate dev --name init && npx jest`. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(backend): app skeleton, prisma schema, error handling`.

### Task 3: Auth (đăng ký, đăng nhập, me) và middleware phân quyền

**Files:**
- Create: `backend/src/modules/auth/auth.routes.ts`, `auth.service.ts`, `auth.schemas.ts`, `backend/src/middleware/auth.ts`
- Test: `backend/tests/auth.test.ts`

**Interfaces:**
- Produces:
  - `POST /api/v1/auth/register {name, email, password(min 8), phone?, role: 'guest'|'host'}` trả 201 `{data:{user, token}}`; email trùng trả 409 `EMAIL_TAKEN`.
  - `POST /api/v1/auth/login {email, password}` trả 200 `{data:{user, token}}`; sai thông tin trả 401 `INVALID_CREDENTIALS`.
  - `GET /api/v1/auth/me` trả `{data:user}`. Đối tượng `user` không bao giờ chứa `passwordHash`.
  - `requireAuth` (thiếu hoặc sai token → 401 `UNAUTHORIZED`), `optionalAuth`, `requireRole(...roles: Role[])` (sai vai trò → 403 `FORBIDDEN`), `requireServiceKey` (→ 401). Đặt `req.user: {id: number, role: Role}`.
  - `signToken(user): string`.

- [ ] **Step 1: Viết test hỏng**: đăng ký rồi đăng nhập thành công; đăng ký với `role:'admin'` trả 400; email trùng trả 409; `/me` không có token trả 401; token hết hạn (ký với `expiresIn: -1`) trả 401; phản hồi không có `passwordHash`.
- [ ] **Step 2:** Chạy `npx jest tests/auth.test.ts`. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt; bcrypt cost 10.
- [ ] **Step 4:** Chạy lại test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(backend): jwt auth and role middleware`.

### Task 4: CRUD homestay và phòng, kiểm tra quyền sở hữu, webhook re-index

**Files:**
- Create: `backend/src/modules/homestays/*.ts`, `backend/src/modules/rooms/rooms.routes.ts`, `rooms.service.ts`, `rooms.schemas.ts`, `backend/src/lib/notifier.ts`
- Test: `backend/tests/homestays.test.ts`, `backend/tests/rooms-crud.test.ts`

**Interfaces:**
- Produces:
  - `interface Notifier { syncHomestay(homestayId: number): void; syncDocs(docIds: string[], deleted?: boolean): void }`. `HttpNotifier` gửi `POST {AI_SERVICE_URL}/ingest/sync` với body `{homestayId?: number, docIds?: string[], deleted?: boolean}`, header `X-Service-Key`, timeout 3s, không await, lỗi chỉ `console.warn`. Test dùng `FakeNotifier` ghi lại các lần gọi.
  - `GET /api/v1/homestays?province&q&page&limit`: công khai, chỉ trả homestay `published`.
  - `GET /api/v1/homestays/:id`: chi tiết kèm danh sách phòng chưa xóa (có `amenities`, `images`).
  - `POST /api/v1/homestays`: chỉ host, `hostId = req.user.id`. Trường bắt buộc: `name, province, address, description, houseRules, cancellationPolicy`. Trường tùy chọn: `district, checkInTime('14:00'), checkOutTime('12:00'), lat, lng`.
  - `PATCH /api/v1/homestays/:id`, `DELETE /api/v1/homestays/:id`: chỉ chủ sở hữu hoặc admin; người khác nhận 403.
  - `POST /api/v1/homestays/:id/rooms {name, roomType, capacity, pricePerNight, weekendPrice?, areaM2?, description, amenityCodes?: string[]}`.
  - `PATCH /api/v1/rooms/:id`: schema không có `homestayId` (dùng zod `.strict()` sau khi bỏ trường lạ, hoặc `.omit`).
  - `DELETE /api/v1/rooms/:id`: xóa mềm. Nếu phòng còn đơn `confirmed` có `checkIn >= hôm nay` thì trả 409 `ROOM_HAS_FUTURE_BOOKINGS`.
  - Mã tiện ích cố định (seed): `wifi, parking, pool, kitchen, bbq, mountain_view, sea_view, pet_friendly, air_conditioning, breakfast, washing_machine, balcony`.

- [ ] **Step 1: Viết test hỏng**:
  - guest gọi `POST /homestays` → 403;
  - host A gọi `PATCH` homestay của host B → 403;
  - `PATCH /rooms/:id` có body `{homestayId: <của host B>, name:'X'}` → 200, `homestayId` của phòng không đổi;
  - `DELETE` phòng còn đơn confirmed trong tương lai → 409;
  - xóa mềm xong thì `GET /homestays/:id` không còn phòng đó;
  - tạo hoặc sửa phòng → `fakeNotifier.calls` chứa `syncHomestay(homestayId)`.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(backend): homestay and room CRUD with ownership`.

### Task 5: Tìm phòng trống, kiểm tra tình trạng trống, tính giá

**Files:**
- Create: `backend/src/lib/pricing.ts`, `backend/src/lib/overlap.ts`; thêm route vào `rooms.routes.ts`
- Test: `backend/tests/pricing.test.ts`, `backend/tests/search.test.ts`

**Interfaces:**
- Produces:
  - `calcTotalPrice(room: {pricePerNight: number; weekendPrice: number | null}, checkIn: string, checkOut: string): {nights: number; total: number}`.
  - `overlapWhere(checkIn: Date, checkOut: Date)`: mệnh đề Prisma `where` dùng chung cho search, đặt phòng và sửa đơn.
  - `GET /api/v1/rooms/search?province&checkIn&checkOut&guests&minPrice&maxPrice&amenities&page&limit`. Trả về phần tử dạng `{id, name, roomType, capacity, pricePerNight, weekendPrice, amenities: string[], homestay:{id, name, province, district}, totalPrice?, nights?}`. Chỉ tính `totalPrice` khi có đủ ngày. `amenities` là danh sách mã cách nhau bởi dấu phẩy, phòng phải có **tất cả**.
  - `GET /api/v1/rooms/:id`, `GET /api/v1/rooms/:id/availability?checkIn&checkOut` → `{data:{available: boolean, nights, totalPrice}}`.
  - `checkOut <= checkIn` hoặc `checkIn` trong quá khứ → 400 `INVALID_DATES`. Khoảng ngày tối đa 30 đêm.

- [ ] **Step 1: Viết test hỏng**

```ts
// pricing.test.ts — 2026-12-04 là thứ Sáu
expect(calcTotalPrice({pricePerNight: 500_000, weekendPrice: 700_000}, '2026-12-03', '2026-12-06'))
  .toEqual({ nights: 3, total: 500_000 + 700_000 + 700_000 });
expect(calcTotalPrice({pricePerNight: 500_000, weekendPrice: null}, '2026-12-04', '2026-12-06'))
  .toEqual({ nights: 2, total: 1_000_000 });
```

  `search.test.ts`:
  - phòng có đơn `confirmed` 10–12/12 bị loại khi tìm 11–13/12;
  - phòng đó vẫn hiện khi tìm 12–14/12 (biên check-out = check-in);
  - đơn `cancelled` không chặn;
  - lọc `guests=4` loại phòng `capacity=2`;
  - `amenities=wifi,pool` chỉ giữ phòng có cả hai;
  - phòng đã xóa mềm không hiện;
  - `checkOut<=checkIn` → 400.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt. Tính giá theo ngày lịch, không dùng giờ, để tránh lệch múi giờ.
- [ ] **Step 4:** Chạy test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(backend): room search, availability and pricing`.

### Task 6: Đặt phòng (tạo, xem, sửa, xác nhận, từ chối)

**Files:**
- Create: `backend/src/modules/bookings/bookings.routes.ts`, `bookings.service.ts`, `bookings.schemas.ts`
- Test: `backend/tests/bookings.test.ts`

**Interfaces:**
- Consumes: `overlapWhere`, `calcTotalPrice` (Task 5).
- Produces:
  - `POST /api/v1/bookings {roomId, checkIn, checkOut, numGuests, note?}` (guest): 201, `status:'pending'`, `code` dạng `HS` + 6 ký tự `[A-Z0-9]`. Trùng ngày → 409 `BOOKING_OVERLAP`. Vượt sức chứa → 400 `OVER_CAPACITY`. Phòng đã xóa hoặc không tồn tại → 404.
  - `GET /api/v1/bookings/mine?status&page&limit` (guest).
  - `GET /api/v1/bookings/:idOrCode`: chủ đơn, host của homestay hoặc admin xem được; người khác nhận **404**.
  - `PATCH /api/v1/bookings/:id {checkIn?, checkOut?, numGuests?, note?}`: chỉ chủ đơn, chỉ khi trạng thái là `pending` hoặc `confirmed`. Đổi ngày thì kiểm tra trùng (loại trừ chính đơn này) và tính lại giá; đơn `confirmed` bị đổi ngày quay về `pending`.
  - `GET /api/v1/host/bookings?status&page&limit`: đơn thuộc các homestay của host.
  - `POST /api/v1/bookings/:id/confirm`, `POST /api/v1/bookings/:id/reject {reason}`: chỉ host của homestay đó; đơn phải đang `pending`, nếu không → 409 `INVALID_STATUS`.
  - Tạo đơn và sửa ngày chạy trong `prisma.$transaction`, có `SELECT ... FROM rooms WHERE id=? FOR UPDATE` (qua `$queryRaw`) trước khi kiểm tra trùng.

- [ ] **Step 1: Viết test hỏng**:
  - tạo đơn hợp lệ → 201 kèm `totalPrice` đúng;
  - **2 request đồng thời** (`Promise.all`) cùng phòng, cùng ngày → đúng một 201 và một 409;
  - guest B xem đơn của guest A → 404;
  - host của homestay xem được đơn;
  - đổi ngày một đơn `confirmed` → trạng thái về `pending`;
  - confirm một đơn `cancelled` → 409;
  - đặt phòng đã xóa mềm → 404.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(backend): bookings with overlap locking`.

### Task 7: Hủy đơn và hàng đợi duyệt (HITL mức 2, phía backend)

**Files:**
- Create: `backend/src/lib/cancellation.ts`, `backend/src/modules/approvals/*.ts`; thêm route hủy đơn vào bookings
- Test: `backend/tests/cancellation.test.ts`, `backend/tests/approvals.test.ts`

**Interfaces:**
- Produces:
  - `isFreeCancellation(policy: 'flexible'|'moderate'|'strict', checkIn: string, now: Date): boolean`: trả true khi `now <= checkIn(00:00 Asia/Ho_Chi_Minh) − {1,5,14} ngày`.
  - `POST /api/v1/bookings/:id/cancel {reason?}` (chủ đơn):
    - nếu còn trong hạn miễn phí hoặc đơn đang `pending` → 200 `{data:{booking, status:'cancelled'}}`;
    - nếu đã quá hạn → 202 `{data:{status:'pending_approval', approvalRequest}}`, tạo `ApprovalRequest{type:'late_cancellation', payload:{bookingId, reason}, requestedBy}`;
    - nếu đã có yêu cầu đang chờ cho đơn này → 409 `APPROVAL_PENDING`.
  - `GET /api/v1/approvals?status&type`: host thấy yêu cầu thuộc homestay của mình, admin thấy tất cả.
  - `POST /api/v1/approvals/:id/approve`, `POST /api/v1/approvals/:id/reject {reason?}`:
    - approve một `late_cancellation` → đơn chuyển `cancelled`;
    - reject → đơn giữ nguyên;
    - yêu cầu đã được quyết rồi → 409.
  - Trường `threadId` trong ApprovalRequest là tùy chọn; ai-service gửi qua header `X-Thread-Id` khi hủy hộ người dùng.

- [ ] **Step 1: Viết test hỏng**:
  - `isFreeCancellation('moderate','2026-12-20', new Date('2026-12-14T10:00:00+07:00'))` → true;
  - cùng tham số nhưng `now = 2026-12-16` → false;
  - `strict` còn 13 ngày → false;
  - hủy muộn → 202 và đơn vẫn `confirmed`; host approve → đơn `cancelled`;
  - guest gọi approve → 403;
  - host khác gọi approve → 403;
  - hủy muộn lần thứ hai khi yêu cầu cũ đang chờ → 409.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(backend): cancellation policy and approval queue`.

### Task 8: Knowledge docs, endpoint nội bộ cho ai-service, log hội thoại

**Files:**
- Create: `backend/src/modules/knowledge-docs/*.ts`, `backend/src/modules/internal/internal.routes.ts`, `backend/src/modules/internal/doc-builder.ts`, `backend/src/modules/chat-logs/chat-logs.routes.ts`
- Test: `backend/tests/doc-builder.test.ts`, `backend/tests/internal.test.ts`

**Interfaces:**
- Produces:
  - `type SourceDoc = { docId: string; docType: 'homestay_overview'|'house_rules'|'cancellation_policy'|'reviews'|'room'|'faq'|'local_guide'|'platform_policy'; title: string; content: string; metadata: { province?: string; homestayId?: number; roomId?: number; updatedAt: string; source: string } }`. Kiểu này là hợp đồng với ai-service (Kế hoạch 2).
  - `buildHomestayDocs(h: HomestayWithRelations): SourceDoc[]`:
    - mỗi homestay sinh `homestay:{id}:overview`, `homestay:{id}:rules`, `homestay:{id}:policy`, và `homestay:{id}:reviews` nếu có review;
    - mỗi phòng chưa xóa sinh `room:{id}`;
    - knowledge doc sinh `kb:{id}`.
  - Văn bản của `policy` ghi rõ số ngày hủy miễn phí, khớp với `isFreeCancellation`.
  - `GET /internal/docs?homestayId=&docIds=` (service key): trả `SourceDoc[]`.
    - Có `homestayId` → mọi doc của homestay đó.
    - Có `docIds` (danh sách cách nhau bởi dấu phẩy, ví dụ `kb:3,room:7`) → đúng các doc đó.
    - Không có tham số nào → toàn bộ (homestay published và mọi knowledge doc).
  - CRUD `/api/v1/knowledge-docs` (admin), các trường `{title, docType, content, province?, source}`; mỗi thay đổi gọi `notifier.syncDocs(['kb:{id}'], deleted?)`.
  - `POST /internal/chat-logs` (service key) nhận body có các trường của `ChatLog` trừ `id/createdAt`, trả `{data:{id}}`. `PATCH /internal/chat-logs/:id/feedback {feedback: 1|-1}`.
  - `GET /api/v1/admin/chat-logs?feedback&intent&page&limit` (admin).

- [ ] **Step 1: Viết test hỏng**:
  - một homestay có 2 phòng (1 phòng đã xóa) và 1 review → 4 doc, đúng các `docId`;
  - doc `policy` của homestay `strict` chứa chuỗi `"14 ngày"`;
  - `/internal/docs` không có key → 401;
  - admin tạo knowledge doc → notifier nhận `syncDocs(['kb:1'])`;
  - guest gọi `/api/v1/admin/chat-logs` → 403;
  - lọc `feedback=-1` chỉ trả log bị đánh giá 👎.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy test. Kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat(backend): knowledge docs, internal docs feed, chat logs`.

### Task 9: Tài liệu OpenAPI và Dockerfile backend

**Files:**
- Create: `backend/src/openapi.ts`, `backend/Dockerfile`; Modify: `infra/docker-compose.yml` (thêm service `backend`)
- Test: `backend/tests/openapi.test.ts`

**Interfaces:**
- Produces: `GET /docs.json` (spec OpenAPI 3.0 sinh từ các schema zod đã đăng ký), `GET /docs` (Swagger UI). Service compose `backend` chạy `prisma migrate deploy && node dist/server.js`, có `depends_on: mysql (healthy)`.

- [ ] **Step 1: Viết test hỏng**: `GET /docs.json` → 200; `paths` chứa `/api/v1/rooms/search`, `/api/v1/bookings`, `/api/v1/bookings/{id}/cancel`.
- [ ] **Step 2:** Chạy test. Kỳ vọng FAIL.
- [ ] **Step 3:** Cài đặt; Dockerfile multi-stage (build `tsc`, runtime `node:20-slim` + `prisma generate`).
- [ ] **Step 4:** Chạy `npx jest` (toàn bộ) rồi `docker compose -f infra/docker-compose.yml up -d --build backend && curl -s localhost:4000/health`. Kỳ vọng test PASS, curl trả `{"status":"ok"}`.
- [ ] **Step 5:** Commit `feat(backend): openapi docs and container`.
