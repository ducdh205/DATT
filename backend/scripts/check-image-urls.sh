#!/usr/bin/env bash
# Checks that every photo used by the seed and the frontend still answers 200 (about 760 URLs, 24 at a time).
# Usage: bash backend/scripts/check-image-urls.sh   (from the repo root or anywhere)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"

urls() {
  grep -ohE 'https://[^"]+' "$ROOT/data/generated/room_images.json"
  grep -oE "photo-[0-9]+-[0-9a-f]+" "$ROOT/frontend/src/lib/destinations.ts" | sed 's#^#https://images.unsplash.com/#'
}

check() {
  # ask Unsplash for a small copy: only the status matters
  local url=$1 code
  case $url in https://images.unsplash.com/*) url="${url%%\?*}?w=100&q=40" ;; esac
  code=$(curl -s -o /dev/null -m 20 --retry 2 -w '%{http_code}' "$url") || true
  [ "$code" = 200 ] || echo "BROKEN $code $1"
}
export -f check

list=$(urls | sort -u)
bad=$(printf '%s\n' "$list" | xargs -d '\n' -P 24 -I{} bash -c 'check "$1"' _ {})
echo "checked $(printf '%s\n' "$list" | wc -l) images"
if [ -n "$bad" ]; then echo "$bad"; exit 1; fi
echo "ALL OK"
