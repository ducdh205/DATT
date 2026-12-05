#!/usr/bin/env bash
# Full-stack smoke test through the public entry point (nginx in compose, or the Vite dev proxy natively):
#   wait for frontend, backend (/api) and ai-service (/ai) → log in as guest1 → POST /ai/chat "xin chào"
#   → the SSE stream must end with `event: done` and carry no `event: error`.
# Usage: bash infra/smoke.sh [BASE_URL]
#   compose : bash infra/smoke.sh                        (default http://localhost:8080)
#   native  : bash infra/smoke.sh http://127.0.0.1:5173  (npm run dev in frontend/, same /api and /ai routes)
set -euo pipefail

BASE=${1:-${BASE_URL:-http://localhost:8080}}
BASE=${BASE%/}
EMAIL=${SMOKE_EMAIL:-khach@gmail.com}
PASSWORD=${SMOKE_PASSWORD:-Demo@123456}
WAIT=${SMOKE_WAIT:-600} # seconds; ai-service loads embedding + reranker models on start

fail() { echo "SMOKE FAIL: $*" >&2; exit 1; }

wait_ok() { # <name> <url>
  local t0
  t0=$(date +%s)
  until curl -sf -o /dev/null --max-time 5 "$2"; do
    (($(date +%s) - t0 > WAIT)) && fail "$1 not healthy at $2 after ${WAIT}s"
    sleep 3
  done
  echo "ok   : $1"
}

wait_ok frontend "$BASE/"
wait_ok backend "$BASE/api/homestays?limit=1"
wait_ok ai-service "$BASE/ai/health"

login=$(curl -sf --max-time 15 -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}") || fail "login as $EMAIL failed (seeded?)"
token=$(printf '%s' "$login" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
[ -n "$token" ] || fail "no token in login response"
echo "ok   : login $EMAIL"

out=$(curl -sN --max-time 180 -X POST "$BASE/ai/chat" -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $token" -d '{"message":"xin chào"}') || fail "POST /ai/chat failed"
if printf '%s' "$out" | grep -q '^event: error'; then
  fail "chat stream returned an error: $(printf '%s' "$out" | grep -A1 '^event: error' | tail -1)"
fi
printf '%s' "$out" | grep -q '^event: done' || fail "chat stream did not end with event: done"
tokens=$(printf '%s' "$out" | grep -c '^event: token' || true)
echo "ok   : chat ($tokens token events)"

# room photo upload as the demo host: upload a 1x1 PNG, fetch it back through /uploads, then delete it
HOST_EMAIL=${SMOKE_HOST_EMAIL:-chunha@gmail.com}
hlogin=$(curl -sf --max-time 15 -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$HOST_EMAIL\",\"password\":\"$PASSWORD\"}") || fail "login as $HOST_EMAIL failed (seeded?)"
htoken=$(printf '%s' "$hlogin" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
room=$(curl -sf --max-time 15 "$BASE/api/host/rooms" -H "Authorization: Bearer $htoken" | sed -n 's/^{"data":\[{"id":\([0-9]*\).*/\1/p')
[ -n "$room" ] || fail "host $HOST_EMAIL has no rooms"
png=$(mktemp --suffix=.png)
printf '%s' 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=' | base64 -d > "$png"
up=$(curl -sf --max-time 30 -X POST "$BASE/api/rooms/$room/images" -H "Authorization: Bearer $htoken" -F "files=@$png;type=image/png") \
  || { rm -f "$png"; fail "photo upload to room $room failed"; }
rm -f "$png"
url=$(printf '%s' "$up" | grep -o '"url":"/uploads/[^"]*"' | tail -1 | cut -d'"' -f4)
img=$(printf '%s' "$up" | grep -o '{"id":[0-9]*,"url":"/uploads/[^"]*"' | tail -1 | sed 's/{"id":\([0-9]*\).*/\1/')
[ -n "$url" ] && [ -n "$img" ] || fail "upload response has no /uploads url"
curl -sf -o /dev/null --max-time 15 "$BASE$url" || fail "uploaded photo not served at $url"
curl -sf -o /dev/null --max-time 15 -X DELETE "$BASE/api/rooms/$room/images/$img" -H "Authorization: Bearer $htoken" \
  || fail "could not delete smoke photo $img"
echo "ok   : photo upload ($url)"

echo "SMOKE OK"
