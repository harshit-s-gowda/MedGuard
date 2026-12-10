# MedGuard – Ubuntu Release

MedGuard is a native Linux hospital infrastructure and security console. It serves a production-built React frontend from FastAPI, persists records in SQLite, collects actual filesystem telemetry with psutil, and uses guarded subprocess calls for Linux integrations.

## Install and run

On Ubuntu 24.04/26.04 (or a compatible Debian-based system):

```bash
chmod +x install.sh start.sh stop.sh status.sh
./install.sh
./start.sh
```

Open **http://127.0.0.1:8000**. API docs are available at **http://127.0.0.1:8000/docs**. Stop with `./stop.sh`; inspect with `./status.sh`.

## Authentication and RBAC

The native release uses bcrypt password hashes, expiring bearer/cookie sessions, administrator-controlled password resets, failed-login tracking, a five-attempt/15-minute lockout, and login/logout/denial audit events. Passwords are never returned by the API or stored in plaintext. `/api/health` is the only unauthenticated operational endpoint; protected APIs enforce the authenticated role server-side, including direct URL/API requests.

Four roles are supported:

- **SUPER ADMIN** – complete infrastructure dashboard, employee lifecycle management, password resets, backups, reports, and settings.
- **DOCTOR** – dashboard, security signals, and audit history.
- **NURSE** – dashboard, assigned-folder/access inspection, and audit history.
- **ADMINISTRATION** – dashboard, backup management, storage monitoring, reports, audit history, and settings.

The safe default is `MEDGUARD_MODE=demo`. The native login accepts the following synthetic email/password accounts for evaluation: `admin@medguard.local` / `MedGuard-Demo-2026!`, `doctor@medguard.local` / `Doctor-Demo-2026!`, `nurse@medguard.local` / `Nurse-Demo-2026!`, and `admin.staff@medguard.local` / `Admin-Demo-2026!`. Change or reset these passwords before any live deployment. The hosted website has a clearly separated browser-only DEMO AUTH layer and does not share these native credentials.

## Included functionality

User management, role-scoped dashboards, guarded Linux group/account integration boundary, ACL inspection, SHA-256 backup manifest and verification, safe demo restore boundary, storage thresholds, SSH/login inspection, audit/security timeline, rule-based health score, CSV/PDF reports, WebSocket telemetry, database persistence, secure session handling, and production frontend serving.

Demo mode keeps hospital accounts and folders isolated under `data/`; real storage, SSH, journal and socket telemetry are still read. Set `MEDGUARD_MODE=live` before `./start.sh` only after reviewing `docs/LINUX_COMMANDS.md`. Live account creation remains intentionally bounded and requires additional administrator authorization and narrowly-scoped sudo configuration.

## Verification notes

The release was tested in the development sandbox on Ubuntu 24.04.5 LTS with Python 3.12, Node 22, FastAPI/Uvicorn, SQLite, bcrypt, actual psutil storage metrics, `df`, `lsblk`, `journalctl`, `ss`, `last`, `lastb`, API routes, protected-route rejection, role authorization, login/logout, lockout bookkeeping, CSV/PDF reports, WebSocket telemetry, frontend production build, restart persistence, and install/start/stop/status scripts. Ubuntu 26.04 itself was not available. `getfacl`, `setfacl`, `rsync`, and a running SSH service were unavailable in the sandbox, so detailed ACL mutation, rsync-specific paths, and live sshd behavior remain environment-dependent; the UI documents this limitation rather than claiming success. Install requires network access for dependencies, while runtime then uses local files.

## Improvement update

This release incrementally improves the existing architecture without replacing the working application. The dashboard now reports CPU and memory utilization from `psutil`, stores storage history, and distinguishes available live telemetry from demo-mode hospital data. Storage Monitoring includes read-only `lsblk`, `findmnt`, `pvs`, `vgs`, and `lvs` inspection when those Ubuntu utilities are installed; unavailable commands are shown as unavailable rather than treated as successful.

Backup verification now validates every SHA-256 manifest entry and records `Verified` or `Verification Failed`. Restore remains isolated under the MedGuard data root and never overwrites protected source directories. Super Administrators can filter employee accounts, activate/deactivate accounts with confirmation, see last-login timestamps, and edit account details through protected backend endpoints. Access Control returns the role-permission matrix plus read/write/execute inspection flags, and Settings exposes validated refresh and storage-threshold values persisted in SQLite. Security events support severity and text filtering.

The hosted demonstration remains separate from the native Ubuntu runtime. It is not a source of live Linux telemetry or ACL enforcement. The native release remains the authoritative implementation for real psutil and guarded command inspection.

## Latest validation

- Python compilation: passed.
- Native backend tests: 7 passed.
- Frontend TypeScript/Vite production build: passed.
- Runtime smoke test with `admin@medguard.local`: passed, including enriched dashboard, storage inventory, access-control, and settings APIs.
- ZIP integrity: passed (`No errors detected in compressed data`).
