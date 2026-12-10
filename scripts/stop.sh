#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"; if [[ -f .medguard.pid ]]; then kill "$(cat .medguard.pid)" 2>/dev/null || true; rm -f .medguard.pid; echo 'MedGuard stopped'; else echo 'MedGuard is not running'; fi
