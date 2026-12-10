#!/usr/bin/env bash
set -euo pipefail
curl -fsS "http://127.0.0.1:${MEDGUARD_PORT:-8000}/api/storage"
printf '\n'
