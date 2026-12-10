#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"; if [[ -f .medguard.pid ]] && kill -0 "$(cat .medguard.pid)" 2>/dev/null; then echo "running PID $(cat .medguard.pid)"; curl -fsS http://127.0.0.1:${MEDGUARD_PORT:-8000}/api/health; else echo 'stopped'; exit 1; fi
