#!/usr/bin/env bash
# Tests infra/deploy.sh without Docker or a server: a fake `docker` records what would run and which tag
# is "live"; the smoke check fails whenever the bad tag is live.
#   bash infra/tests/deploy_test.sh   → DEPLOY TESTS OK
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
fail() { echo "FAIL: $*" >&2; exit 1; }

setup() {
  W=$(mktemp -d)
  mkdir -p "$W/repo/infra" "$W/bin"
  cp "$ROOT/infra/deploy.sh" "$W/repo/infra/"
  printf 'DOMAIN=example.test\nJWT_SECRET=do-not-print\n' > "$W/repo/.env"
  cat > "$W/bin/docker" <<'EOF'
#!/usr/bin/env bash
echo "TAG=$TAG $*" >> "$STATE/calls"
case " $* " in *" up "*) echo "$TAG" > "$STATE/live" ;; esac
EOF
  chmod +x "$W/bin/docker"
  export STATE=$W PATH="$W/bin:$PATH"
  export DEPLOY_SMOKE_CMD='[ "$(cat "$STATE/live")" != sha-bad ]'
}

run() { (cd "$W" && bash repo/infra/deploy.sh "$1") > "$W/out" 2>&1; }

# 1) a good tag goes live and is remembered
setup
run sha-good1 || fail "good deploy exited non-zero: $(cat "$W/out")"
[ "$(cat "$W/repo/.last_good_tag")" = sha-good1 ] || fail "last good tag not written"
grep -q "TAG=sha-good1 compose --env-file .env -f infra/docker-compose.prod.yml pull backend ai-service frontend" "$W/calls" || fail "no pull of sha-good1"
grep -q "exec -T backend npx prisma migrate deploy" "$W/calls" || fail "no migration"
grep -q "do-not-print" "$W/out" && fail "secret printed"

# 2) a bad tag fails the smoke test → previous good tag redeployed, exit 1, last good unchanged
if run sha-bad; then fail "bad deploy exited 0"; fi
[ "$(cat "$W/live")" = sha-good1 ] || fail "not rolled back, live=$(cat "$W/live")"
[ "$(cat "$W/repo/.last_good_tag")" = sha-good1 ] || fail "last good tag overwritten"
grep -q "rolling back to sha-good1" "$W/out" || fail "no rollback message"

# 3) first deploy fails with nothing to roll back to → exit 1, nothing remembered
setup
if run sha-bad; then fail "first bad deploy exited 0"; fi
[ -f "$W/repo/.last_good_tag" ] && fail "last good tag written for a failed deploy"
grep -q "no earlier good tag" "$W/out" || fail "missing no-rollback message"

# 4) missing .env → exit 2 before touching docker
setup
rm "$W/repo/.env"
set +e; run sha-good1; code=$?; set -e
[ "$code" = 2 ] || fail "missing .env should exit 2, got $code"
[ -f "$W/calls" ] && fail "docker called without .env"

echo "DEPLOY TESTS OK"
