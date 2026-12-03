#!/usr/bin/env bash
# Run MySQL, Redis Stack and Qdrant natively in WSL (no Docker, no sudo).
# Binaries: mysqld from apt; Redis Stack and Qdrant unpacked under ~/.local/opt.
# Data:     ~/.local/share/homestay/{mysql,redis,qdrant}; logs in .../logs.
# Usage:    bash infra/local/start.sh   (idempotent; first run initialises MySQL)
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
set -a; . "$ROOT/.env"; set +a

OPT=${HOMESTAY_OPT:-$HOME/.local/opt}
DATA=${HOMESTAY_DATA:-$HOME/.local/share/homestay}
RUN=$DATA/run; LOG=$DATA/logs
mkdir -p "$DATA/mysql" "$DATA/redis" "$DATA/qdrant" "$RUN" "$LOG"

port_up() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
wait_port() { for _ in $(seq 1 60); do port_up "$1" && return 0; sleep 1; done; echo "port $1 did not open, see $LOG" >&2; return 1; }

# ---------- MySQL 8.4 (same flags as the compose service)
MYCNF=$RUN/my.cnf
cat > "$MYCNF" <<EOF
[mysqld]
datadir=$DATA/mysql
socket=$RUN/mysqld.sock
pid-file=$RUN/mysqld.pid
log-error=$LOG/mysqld.log
bind-address=127.0.0.1
port=3306
mysqlx=OFF
character-set-server=utf8mb4
collation-server=utf8mb4_unicode_ci
default-time-zone=+00:00
EOF
mysql_root() { mysql --defaults-file=/dev/null -S "$RUN/mysqld.sock" -uroot "$@"; }

if ! port_up 3306; then
  fresh=0
  if [ ! -d "$DATA/mysql/mysql" ]; then
    mysqld --defaults-file="$MYCNF" --initialize-insecure
    fresh=1
  fi
  nohup mysqld --defaults-file="$MYCNF" >/dev/null 2>&1 &
  wait_port 3306
  if [ "$fresh" = 1 ]; then
    mysql_root <<SQL
ALTER USER 'root'@'localhost' IDENTIFIED BY '${MYSQL_ROOT_PASSWORD}';
CREATE DATABASE IF NOT EXISTS homestay CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'app'@'%' IDENTIFIED BY '${MYSQL_PASSWORD}';
CREATE USER IF NOT EXISTS 'app'@'localhost' IDENTIFIED BY '${MYSQL_PASSWORD}';
GRANT ALL PRIVILEGES ON \`homestay\`.* TO 'app'@'%', 'app'@'localhost';
SQL
    # same test DB + grants as the docker init script
    sed "s/TO 'app'@'%'/TO 'app'@'%', 'app'@'localhost'/" "$ROOT/infra/mysql-init/01-test-db.sql" \
      | mysql_root -p"$MYSQL_ROOT_PASSWORD"
    echo "mysql: initialised"
  fi
fi
echo "mysql  : up on 127.0.0.1:3306"

# ---------- Redis Stack 7.4 (RediSearch + RedisJSON, needed by langgraph-checkpoint-redis / redisvl)
if ! port_up 6379; then
  "$OPT/redis-stack/bin/redis-stack-server" \
    --bind 127.0.0.1 --port 6379 --dir "$DATA/redis" --appendonly yes \
    --daemonize yes --pidfile "$RUN/redis.pid" --logfile "$LOG/redis.log"
  wait_port 6379
fi
echo "redis  : up on 127.0.0.1:6379"

# ---------- Qdrant 1.12
if ! port_up 6333; then
  cd "$DATA/qdrant"
  QDRANT__STORAGE__STORAGE_PATH="$DATA/qdrant/storage" \
  QDRANT__STORAGE__SNAPSHOTS_PATH="$DATA/qdrant/snapshots" \
  QDRANT__SERVICE__HOST=127.0.0.1 \
  QDRANT__TELEMETRY_DISABLED=true \
    nohup "$OPT/qdrant/qdrant" >"$LOG/qdrant.log" 2>&1 &
  echo $! > "$RUN/qdrant.pid"
  cd "$ROOT"
  wait_port 6333
fi
echo "qdrant : up on 127.0.0.1:6333"
