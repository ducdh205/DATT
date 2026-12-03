#!/usr/bin/env bash
# Stop the native MySQL / Redis Stack / Qdrant started by infra/local/start.sh.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
set -a; . "$ROOT/.env"; set +a
DATA=${HOMESTAY_DATA:-$HOME/.local/share/homestay}
RUN=$DATA/run

stop_pid() {
  local name=$1 file=$2
  [ -f "$file" ] || return 0
  local pid; pid=$(cat "$file")
  if kill -0 "$pid" 2>/dev/null; then
    kill "$pid"
    for _ in $(seq 1 30); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
  fi
  rm -f "$file"; echo "$name: stopped"
}

stop_pid qdrant "$RUN/qdrant.pid"
[ -f "$RUN/redis.pid" ] && redis-cli -p 6379 shutdown >/dev/null 2>&1 && rm -f "$RUN/redis.pid" && echo "redis: stopped"
if [ -S "$RUN/mysqld.sock" ]; then
  mysqladmin --defaults-file=/dev/null -S "$RUN/mysqld.sock" -uroot -p"$MYSQL_ROOT_PASSWORD" shutdown 2>/dev/null && echo "mysql: stopped"
fi

# start.sh decides "already running" by open port, so wait until all three are closed
port_up() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
for p in 3306 6379 6333; do
  for _ in $(seq 1 30); do port_up "$p" || break; sleep 1; done
  port_up "$p" && echo "warning: port $p still open" >&2
done
exit 0
