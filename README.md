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

## Backend

```bash
cd backend
npm install
npm run prisma -- migrate dev # tạo schema trong DB homestay (đọc ../.env)
npm test                      # Jest + Supertest, chạy trên DB homestay_test
npm run dev                   # http://localhost:4000, Swagger tại /docs
```
