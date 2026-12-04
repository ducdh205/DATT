#!/usr/bin/env bash
# Checks that every Unsplash photo used by the seed and the frontend still answers 200.
# Usage: bash backend/scripts/check-image-urls.sh   (from the repo root or anywhere)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
FILES=("$ROOT/backend/src/utils/room-images.ts" "$ROOT/frontend/src/lib/destinations.ts")

ids=()
for f in "${FILES[@]}"; do
  [ -f "$f" ] || continue
  while read -r id; do ids+=("$id"); done < <(grep -oE "photo-[0-9]+-[0-9a-f]+|u\('[0-9]+-[0-9a-f]+'\)" "$f" | grep -oE "[0-9]+-[0-9a-f]+" | sort -u)
done

bad=0
for id in $(printf '%s\n' "${ids[@]}" | sort -u); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "https://images.unsplash.com/photo-$id?w=200&q=60&auto=format&fit=crop")
  if [ "$code" != "200" ]; then echo "BROKEN $code photo-$id"; bad=1; fi
done
echo "checked $(printf '%s\n' "${ids[@]}" | sort -u | wc -l) images"
if [ "$bad" = 1 ]; then exit 1; fi
echo "ALL OK"
