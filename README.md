# Homestay AI

Hệ thống cho thuê homestay có trợ lý AI (RAG + agent LangGraph gọi API nghiệp vụ).

- Thiết kế: [docs/superpowers/specs/2026-11-30-homestay-ai-chatbot-design.md](docs/superpowers/specs/2026-11-30-homestay-ai-chatbot-design.md)
- Kế hoạch: [docs/superpowers/plans/README.md](docs/superpowers/plans/README.md)
- Kiến trúc: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · Triển khai VPS: [docs/DEPLOY.md](docs/DEPLOY.md) · Số liệu báo cáo: [docs/REPORT_METRICS.md](docs/REPORT_METRICS.md)

## Chạy nhanh toàn bộ hệ thống (Docker, 4 lệnh)

Cần Docker Engine + compose plugin, khoảng 8 GB RAM trống và 10 GB đĩa (image + model bge-m3). Bật thêm reranker (`USE_RERANK=true`) thì cần thêm khoảng 2 GB RAM.

```bash
cp .env.example .env    # rồi điền OPENROUTER_API_KEY hoặc GROQ_API_KEY, SEED_ADMIN_PASSWORD, đổi JWT_SECRET và SERVICE_KEY
# mọi lệnh docker compose bên dưới đều cần hai biến này (chạy trong cùng một terminal)
export DOMAIN=:80 GRAFANA_ADMIN_PASSWORD=admin

# 1. build và chạy cả stack (MySQL, Redis, Qdrant, backend, ai-service, frontend, Caddy, Prometheus, Grafana)
docker compose --env-file .env -f infra/docker-compose.prod.yml -f infra/docker-compose.local.yml up -d --build

# 2. nạp dữ liệu mẫu (image backend không chứa data/ và tsx nên seed chạy trong một container Node tạm)
docker run --rm --network homestay_default -v "$PWD":/src -w /src/backend --env-file .env \
  -e DATABASE_URL="mysql://app:$(sed -n 's/^MYSQL_PASSWORD=//p' .env)@mysql:3306/homestay" \
  node:24-slim sh -c "apt-get update -qq && apt-get install -y -qq openssl >/dev/null && npm ci --no-audit --no-fund && npx prisma db seed"

# 3. đưa tài liệu vào Qdrant (lần đầu ai-service tải model, mất vài phút)
docker compose --env-file .env -f infra/docker-compose.prod.yml -f infra/docker-compose.local.yml exec ai-service python -m app.ingest.pipeline --full

# 4. mở web
xdg-open http://localhost 2>/dev/null || echo "mở http://localhost"

# kiểm tra nhanh: web, API, ai-service, đăng nhập guest1 và một lượt chat → in "SMOKE OK"
bash infra/smoke.sh http://localhost
```

Lần đầu ai-service tải model bge-m3 (khoảng 2,2 GB; bật reranker thì tải thêm bge-reranker-v2-m3, cũng khoảng 2,2 GB) nên có thể chưa healthy trong 10–15 phút. Nếu file tải trong volume `hf_cache` đứng yên lâu (mạng chập chờn làm kết nối treo), chạy `docker compose ... restart ai-service` (cùng các cờ `--env-file`/`-f` như trên) để tải tiếp từ chỗ dở, rồi chạy lại bước 3.

Grafana ở `http://localhost/grafana` (admin / `admin`). Bản production trên VPS dùng image từ GHCR và HTTPS: xem [docs/DEPLOY.md](docs/DEPLOY.md).

### Tài khoản demo (sau khi seed)

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Admin | `admin@gmail.com` | giá trị `SEED_ADMIN_PASSWORD` trong `.env` (máy demo: `Demo@123456`) |
| Khách | `khach@gmail.com` (các khách khác: `guest2@homestay.local` … `guest20`) | `Demo@123456` |
| Chủ nhà | `chunha@gmail.com` (các chủ nhà khác: `host2@homestay.local` … `host9`) | `Demo@123456` |

Người chưa đăng nhập vẫn chat hỏi đáp và tìm phòng được; đặt/sửa/hủy đơn cần đăng nhập.

Admin đăng nhập vào khu `/admin`: tổng quan số liệu, khóa/mở khóa tài khoản, ẩn homestay hoặc đánh giá vi phạm, tra cứu và hủy đơn (kèm lý do), duyệt homestay mới, cấp mật khẩu tạm cho người bấm "Quên mật khẩu" (dự án chưa gửi email), log chat AI (xem được cả cuộc trò chuyện) và tài liệu AI.

### Biến môi trường chính (`.env`)

| Biến | Dùng cho |
|---|---|
| `MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD`, `DATABASE_URL`, `DATABASE_URL_TEST` | MySQL (compose tự đặt `DATABASE_URL` nội bộ) |
| `JWT_SECRET`, `SERVICE_KEY` | ký JWT; khóa ai-service ↔ backend (webhook, chat log) |
| `OPENROUTER_API_KEY` / `GROQ_API_KEY`, `MAIN_MODEL`, `FAST_MODEL`, `FALLBACK_MODEL` | LLM, dạng `openrouter:<model>` hoặc `groq:<model>` |
| `USE_RERANK` | bật bước chấm lại kết quả tìm kiếm; mặc định `false` vì chậm thêm khoảng 20 giây mỗi câu hỏi trên CPU |
| `BACKEND_URL`, `AI_SERVICE_URL`, `REDIS_URL`, `QDRANT_URL` | địa chỉ dịch vụ khi chạy dev (compose tự đặt khi chạy Docker) |
| `LANGSMITH_API_KEY`, `LANGSMITH_TRACING`, `LANGSMITH_PROJECT` | tracing LangSmith (tùy chọn) |
| `SEED_ADMIN_PASSWORD` | mật khẩu admin khi seed |
| `DOMAIN`, `IMAGE_OWNER`, `GRAFANA_ADMIN_PASSWORD` | chỉ cho production |

Phần dưới đây là cách chạy từng service để phát triển.

## Cấu trúc

```
backend/     Express + TypeScript + Prisma + MySQL   (cổng 4000)
ai-service/  FastAPI + LangGraph                     (cổng 8000)
frontend/    React + Vite + Tailwind                 (cổng 5173)
data/        script sinh dữ liệu và dữ liệu đã sinh
eval/        bộ đánh giá
infra/       docker-compose, k6, giám sát
```

## Chạy hạ tầng (WSL Ubuntu)

```bash
cp .env.example .env          # điền GROQ_API_KEY, đổi các secret
docker compose -f infra/docker-compose.yml --env-file .env up -d
docker compose -f infra/docker-compose.yml --env-file .env ps   # mysql, redis, qdrant đều healthy
```

### Chạy hạ tầng native (không Docker, không sudo)

MySQL 8.4 dùng `mysqld` cài từ apt; Redis Stack 7.4 (có RediSearch + RedisJSON) và Qdrant 1.12.4 giải nén vào `~/.local/opt`. Dữ liệu và log nằm ở `~/.local/share/homestay`.

```bash
bash infra/local/start.sh     # lần đầu tự khởi tạo MySQL (user app, DB homestay + homestay_test)
bash infra/local/stop.sh
```

## Backend

Kiến trúc phân lớp trong `backend/src`. Một request đi qua theo thứ tự: route → middleware → controller → service → Prisma.

```
src/
  config/        biến môi trường (index.ts), Prisma client (prisma.ts)
  models/        schema.prisma (toàn bộ bảng) + kiểu TS, include và hàm serialize cho từng model
  migrations/    migration Prisma (đường dẫn khai báo trong prisma.config.ts)
  middlewares/   auth (JWT, vai trò, service key), validate (zod), xử lý lỗi
  validators/    schema zod cho body/query/params của từng nhóm API
  routes/        khai báo đường dẫn + middleware + controller; index.ts gom tất cả dưới /api/v1
  controllers/   nhận request, gọi service, trả {data, meta?}
  services/      nghiệp vụ và phân quyền dữ liệu (ownership, khóa đặt phòng, ...); notifier gọi ai-service
  openapi/       tài liệu API cho Swagger (/docs): endpoints.ts là danh sách, index.ts dựng file OpenAPI
  utils/         hàm thuần: ngày, giá, overlap, phân trang, lỗi HTTP, JWT
  app.ts         createApp(deps), dùng cho test và server
  server.ts      khởi động HTTP server
```

```bash
cd backend
npm install
npm run prisma -- migrate dev # tạo schema trong DB homestay (đọc ../.env)
npm test                      # Jest + Supertest, chạy trên DB homestay_test
npm run dev                   # http://localhost:4000, Swagger tại /docs
npx prisma db seed            # nạp data/generated vào MySQL (ảnh phòng: room_images.json, nguồn ảnh: data/IMAGE_CREDITS.md)
```

## ai-service

```bash
cd ai-service
uv sync
uv run python -m app.ingest.pipeline --full   # nạp tài liệu vào Qdrant (cần backend đã seed)
uv run uvicorn app.main:app --port 8000       # API chat SSE; Prometheus tại /metrics
uv run pytest                                 # test
```

## Frontend

```bash
cd frontend
npm install
npm run dev                   # http://localhost:5173, proxy /api → backend, /ai → ai-service, /uploads → backend
```

## Trang chủ nhà

Chủ nhà đăng nhập là vào thẳng **Tổng quan** (`/host`):

- **Hôm nay**: khách sắp đến, đang ở, trả phòng hôm nay, số đơn chờ duyệt, số phòng trống tối nay. Nút **Đã nhận phòng** (đơn đã xác nhận, từ ngày nhận phòng), **Đã trả phòng** (đơn đang ở, hoặc đơn đã xác nhận mà quên bấm nhận phòng) và **Khách không đến** (hủy đơn với lý do "Khách không đến"). Cờ "Chưa đến" (quá giờ nhận phòng 4 tiếng) và "Quá giờ trả" chỉ để nhắc, không tính phí. Bấm nhầm thì **Hoàn tác** được trong 24 giờ.
- **Lịch phòng**: lưới phòng × 14 ngày (‹ / › để lùi, tiến), bấm vào một đơn để mở nó ở trang Đơn đặt.
- **Chặn ngày** (ngay trên lịch): chọn phòng và những đêm không nhận khách (sửa phòng, để nhà dùng). Khách không tìm thấy và không đặt được những đêm đó. Bấm vào thanh xám trên lịch để mở lại. Đêm đang có đơn thì phải xử lý đơn trước.
- **Thêm đơn** (ở lịch phòng và trang Đơn đặt): nhập đơn của khách gọi điện hoặc nhắn tin. Tổng tiền tính theo giá phòng, sửa được nếu đã thỏa thuận giá khác. Đơn được xác nhận luôn, rồi nhận phòng, trả phòng, hủy như đơn thường. Nhập sai thì hủy rồi nhập lại.
- **Doanh thu** (`/host/revenue`): xem theo năm hoặc từng tháng, tất cả hoặc một homestay. Tiền của khách đã đến ở tách riêng với đơn đã xác nhận mà khách chưa nhận phòng; tiền của một đơn tính vào tháng nhận phòng.
- **Đánh giá** (`/host/reviews`): xem và trả lời đánh giá của khách; câu trả lời hiện ở trang homestay.

Trạng thái đơn: `pending` → `confirmed` → `checked_in` (Đang ở) → `completed`. Đơn đang ở vẫn giữ phòng và khách không tự hủy được; khách đánh giá được sau khi trả phòng, và sửa được đánh giá tới khi chủ nhà trả lời.

Khách đổi ngày một đơn đã xác nhận, hoặc xin hủy khi đã quá hạn miễn phí, thì chủ nhà nhận một yêu cầu để đồng ý hoặc từ chối; đơn giữ nguyên cho tới khi được đồng ý. Chủ nhà hủy được đơn đã xác nhận, kèm lý do cho khách.

Admin ẩn homestay hoặc khóa chủ nhà thì đơn đã đặt vẫn còn: khách thấy báo ở trang Đơn của tôi và luôn được hủy ngay, không phải chờ duyệt.

**Homestay**: đăng mới ở `/host/homestays/new`, sửa ở `/host/homestays/:id`. Homestay mới phải chờ admin duyệt; bị từ chối thì chủ nhà xem lý do, sửa rồi gửi duyệt lại.

Trang **Phòng** (`/host/rooms`): số phòng tổng / đang mở / tạm ngưng, tìm theo tên (không cần dấu), lọc homestay, trạng thái, loại phòng, sắp xếp theo tên, giá, sức chứa; sửa giờ nhận/trả phòng của từng homestay. Sửa phòng ở `/host/rooms/:id`, kèm quản lý ảnh: tải lên (JPG/PNG/WebP, ≤ 5 MB, tối đa 20 ảnh mỗi phòng), kéo thả hoặc mũi tên để đổi thứ tự, ảnh đầu tiên là ảnh bìa, xóa ảnh.

Ảnh tải lên được lưu ở thư mục `UPLOAD_DIR` của backend (mặc định `backend/uploads/`, đã git-ignore) và phục vụ tại `/uploads/...` (Vite proxy khi dev, nginx khi chạy Docker). Trong Docker, `UPLOAD_DIR=/app/uploads` nằm trên volume `uploads` nên ảnh còn nguyên khi deploy lại. `bash infra/smoke.sh` có thêm bước tải thử một ảnh bằng tài khoản `chunha@gmail.com` rồi xóa đi.

## Đánh giá

Các script trong `eval/` chạy từ thư mục `ai-service` (`uv run --group eval python ../eval/<script>.py`); kết quả ở `eval/results/`.
Đối chiếu số liệu: [docs/REPORT_METRICS.md](docs/REPORT_METRICS.md).

