# Triển khai lên VPS

Luồng tự động: push lên `main` → workflow `ci` chạy test và đẩy 3 image lên GHCR với tag `sha-<7 ký tự>` và `latest`
→ workflow `deploy` SSH vào VPS và chạy `infra/deploy.sh sha-<7 ký tự>`. Script kéo image, khởi động lại stack,
chạy migration và smoke test. Nếu smoke test lỗi, script tự triển khai lại tag tốt gần nhất (`.last_good_tag`)
và báo lỗi, nên site vẫn chạy phiên bản cũ.

## 1. Chuẩn bị VPS (một lần)

Yêu cầu: Ubuntu 22.04/24.04, tối thiểu 4 vCPU, **8 GB RAM** (bge-m3 và reranker chiếm khoảng 3 GB), 30 GB đĩa.

```bash
# Docker Engine + compose plugin
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER && newgrp docker

# mã nguồn (repo public): chỉ cần thư mục infra/ và .env
git clone --depth 1 https://github.com/ducdh205/DATT.git ~/DATT
cd ~/DATT
```

Image trên GHCR mặc định là **private** dù repo public. Chọn một trong hai cách:
- vào GitHub → Packages → `homestay-backend`, `homestay-ai`, `homestay-frontend` → Package settings → Change visibility → Public; hoặc
- tạo Personal Access Token (classic) chỉ có quyền `read:packages`, rồi trên VPS chạy `echo <token> | docker login ghcr.io -u <github-user> --password-stdin`.

## 2. Tạo `.env` trên VPS (tự tay, không commit)

Sao chép `.env.example` thành `~/DATT/.env` rồi sửa:

| Biến | Giá trị |
|---|---|
| `DOMAIN` | tên miền trỏ về VPS, ví dụ `homestay.example.com` |
| `IMAGE_OWNER` | chủ GHCR, mặc định `ducdh205` |
| `MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD` | mật khẩu mạnh, ngẫu nhiên |
| `JWT_SECRET`, `SERVICE_KEY` | chuỗi ngẫu nhiên dài (`openssl rand -hex 32`) |
| `OPENROUTER_API_KEY` / `GROQ_API_KEY`, `MAIN_MODEL`, `FAST_MODEL` | khóa và model LLM |
| `SEED_ADMIN_PASSWORD` | mật khẩu tài khoản admin khi seed |
| `GRAFANA_ADMIN_PASSWORD` | mật khẩu đăng nhập Grafana tại `/grafana` |
| `LANGSMITH_*` | tùy chọn |

`chmod 600 .env`. Không cần sửa `DATABASE_URL`, `BACKEND_URL`, `QDRANT_URL`, `REDIS_URL`: compose prod tự đặt địa chỉ nội bộ.

## 3. Trỏ domain

Tạo bản ghi `A` (và `AAAA` nếu có IPv6) từ `DOMAIN` về IP của VPS. Mở cổng 80 và 443 (`sudo ufw allow 80,443/tcp`).
Caddy tự lấy chứng chỉ Let's Encrypt khi container `caddy` khởi động lần đầu.

## 4. Lần triển khai đầu, seed và ingest

```bash
cd ~/DATT
bash infra/deploy.sh latest          # lần đầu ai-service tải model (~4 GB), smoke test chờ tối đa 15 phút

# seed dữ liệu mẫu (image backend không có tsx/data: chạy seed từ một container Node tạm, dùng mạng compose)
docker run --rm --network homestay_default -v "$PWD":/src -w /src/backend --env-file .env \
  -e DATABASE_URL="mysql://app:$(sed -n 's/^MYSQL_PASSWORD=//p' .env)@mysql:3306/homestay" \
  node:24-slim sh -c "apt-get update -qq && apt-get install -y -qq openssl >/dev/null && npm ci --no-audit --no-fund && npx prisma db seed"

# đưa tài liệu vào Qdrant
docker compose --env-file .env -f infra/docker-compose.prod.yml exec ai-service python -m app.ingest.pipeline --full
```

Mở `https://<DOMAIN>/`, đăng nhập `guest1@homestay.local` / `Demo@123` và thử chat.

## 5. Bật triển khai tự động

GitHub → Settings → Secrets and variables → Actions:

- Secrets: `VPS_HOST` (IP hoặc domain), `VPS_USER`, `VPS_SSH_KEY` (private key của một cặp khóa chỉ dùng để deploy;
  public key thêm vào `~/.ssh/authorized_keys` của `VPS_USER`), tùy chọn `VPS_KNOWN_HOSTS` (kết quả `ssh-keyscan <host>`,
  nên đặt để không phải tin khóa host ở lần kết nối đầu).
- Variables (tùy chọn): `VPS_DIR` nếu repo không nằm ở `~/DATT`.
- Settings → Environments → tạo `production` (có thể bật "Required reviewers" để duyệt tay trước mỗi lần deploy).

## 6. Rollback bằng tay

```bash
cat ~/DATT/.last_good_tag                 # tag đang chạy ổn
bash ~/DATT/infra/deploy.sh sha-1a2b3c4   # quay về một tag cũ bất kỳ (xem tag trên GHCR hoặc git log)
```

Hoặc trên GitHub: Actions → deploy → Run workflow → nhập tag.

Migration chỉ chạy tiến (`prisma migrate deploy`). Nếu một bản mới đã đổi schema theo cách bản cũ không đọc được,
rollback image không đủ: cần khôi phục DB từ bản sao lưu (`docker compose ... exec mysql mysqldump ...`) trước khi deploy bản mới.

## 7. Kiểm tra script deploy mà không cần VPS

```bash
bash infra/tests/deploy_test.sh   # → DEPLOY TESTS OK (docker giả: deploy tốt, rollback, lần đầu lỗi, thiếu .env)
```
