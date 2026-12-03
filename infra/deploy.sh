#!/usr/bin/env bash
# Deploy one image tag on the VPS, smoke-test it, roll back to the last good tag if it fails.
#   bash infra/deploy.sh sha-abc1234        (run from anywhere; works on the repo checkout it lives in)
# Success → the tag is written to .last_good_tag. Failure → the previous good tag is redeployed and the
# script exits non-zero, so the GitHub deploy job turns red while the site keeps serving the old version.
# Manual rollback: bash infra/deploy.sh <older tag>.
#
# Env: SMOKE_URL (default https://$DOMAIN from .env), SMOKE_WAIT (seconds, default 900),
#      DEPLOY_SMOKE_CMD (override the smoke command, used by infra/tests/deploy_test.sh).
set -euo pipefail

TAG=${1:?usage: deploy.sh <image tag, e.g. sha-abc1234>}
cd "$(dirname "$0")/.."
LAST_GOOD=.last_good_tag
[ -f .env ] || { echo "deploy: .env missing in $(pwd) (see docs/DEPLOY.md)" >&2; exit 2; }

domain=$(sed -n 's/^DOMAIN=//p' .env | tail -1)
SMOKE_URL=${SMOKE_URL:-https://${domain}}
export SMOKE_WAIT=${SMOKE_WAIT:-900}

compose() { TAG=$1 docker compose --env-file .env -f infra/docker-compose.prod.yml "${@:2}"; }

release() { # <tag>
  echo "deploy: pulling and starting $1"
  compose "$1" pull backend ai-service frontend
  compose "$1" up -d --remove-orphans
  compose "$1" exec -T backend npx prisma migrate deploy
}

smoke() {
  if [ -n "${DEPLOY_SMOKE_CMD:-}" ]; then
    bash -c "$DEPLOY_SMOKE_CMD"
  else
    bash infra/smoke.sh "$SMOKE_URL"
  fi
}

if release "$TAG" && smoke; then
  echo "$TAG" > "$LAST_GOOD"
  echo "deploy: $TAG is live"
  exit 0
fi

echo "deploy: $TAG failed" >&2
prev=$(cat "$LAST_GOOD" 2>/dev/null || true)
if [ -z "$prev" ] || [ "$prev" = "$TAG" ]; then
  echo "deploy: no earlier good tag to roll back to" >&2
  exit 1
fi
echo "deploy: rolling back to $prev" >&2
if release "$prev" && smoke; then
  echo "deploy: rolled back, $prev is live again" >&2
else
  echo "deploy: ROLLBACK TO $prev ALSO FAILED, check the server" >&2
fi
exit 1
