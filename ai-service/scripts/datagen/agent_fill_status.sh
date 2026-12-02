#!/usr/bin/env bash
# Usage (from WSL, in ai-service/): bash scripts/datagen/agent_fill_status.sh [dump|ingest]
set -euo pipefail
cd "$(dirname "$0")/../.."
if [ "${1:-}" != "" ]; then uv run python -m scripts.datagen.agent_fill "$1"; fi
echo "pending by schema:"
grep -ho '"schema": "[A-Za-z]*"' ../data/raw/pending/*.json 2>/dev/null | sort | uniq -c || echo "  none"
echo "cache entries: $(ls ../data/raw/cache | wc -l)"
