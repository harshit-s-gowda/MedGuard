#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"; . .venv/bin/activate
if [[ -f .medguard.pid ]] && kill -0 "$(cat .medguard.pid)" 2>/dev/null; then echo "MedGuard already running (PID $(cat .medguard.pid))"; exit 0; fi
nohup env MEDGUARD_MODE="${MEDGUARD_MODE:-demo}" PYTHONPATH=backend python -m uvicorn app.main:app --host "${MEDGUARD_HOST:-127.0.0.1}" --port "${MEDGUARD_PORT:-8000}" > logs/medguard.log 2>&1 & echo $! > .medguard.pid
sleep 1; curl -fsS "http://127.0.0.1:${MEDGUARD_PORT:-8000}/api/health" >/dev/null; echo "MedGuard running at http://127.0.0.1:${MEDGUARD_PORT:-8000}"
