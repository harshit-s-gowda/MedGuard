#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
if [[ "$(uname -s)" != Linux ]]; then echo 'MedGuard requires Linux.' >&2; exit 1; fi
if ! command -v python3 >/dev/null; then echo 'Python 3 is required.' >&2; exit 1; fi
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then echo 'Node.js and npm are required. Install nodejs/npm with apt.' >&2; exit 1; fi
python3 -m venv .venv; . .venv/bin/activate; python -m pip install --upgrade pip; pip install -r backend/requirements.txt
(cd frontend && npm install && npm run build)
mkdir -p data logs reports data/demo_shared data/backups
MEDGUARD_MODE=demo PYTHONPATH=backend python -c 'from app.main import Base,engine; Base.metadata.create_all(engine); print("SQLite initialized")'
chmod +x scripts/*.sh *.sh
printf '\nInstall complete. Run ./start.sh and open http://127.0.0.1:8000\n'
