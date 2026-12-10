#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; curl -fsS -X POST -H 'Content-Type: application/json' -d '{"source":"demo_shared"}' "http://127.0.0.1:${MEDGUARD_PORT:-8000}/api/backups"
printf '\n'
