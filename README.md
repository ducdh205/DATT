# Homestay AI

Hệ thống cho thuê homestay có trợ lý AI (RAG + agent LangGraph gọi API nghiệp vụ).

- Thiết kế: [docs/superpowers/specs/2026-11-30-homestay-ai-chatbot-design.md](docs/superpowers/specs/2026-11-30-homestay-ai-chatbot-design.md)
- Kế hoạch: [docs/superpowers/plans/README.md](docs/superpowers/plans/README.md)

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
```
