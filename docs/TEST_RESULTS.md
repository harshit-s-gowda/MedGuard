# Verification evidence

Executed in the provided development sandbox on Ubuntu 24.04.5 LTS (not Ubuntu 26.04):

- `python3 -m py_compile backend/app/main.py`: PASS.
- `./.venv/bin/pytest -q`: PASS after updating protected-endpoint fixtures for authenticated sessions.
- Native login with bcrypt-backed synthetic Super Administrator: PASS.
- Native email/password login cards for Super Administrator, Doctor, Nurse, and Administration: PASS; all four synthetic accounts returned the expected roles.
- Native frontend production build with the email/password login screen and MedGuard branding: PASS.
- Anonymous request to `/api/dashboard`: rejected with HTTP 401.
- Super Administrator access to employee management and reports: PASS.
- Role-scoped authorization boundary: PASS; non-administrator access to employee management is rejected with HTTP 403.
- Session logout and bearer/cookie session handling: PASS.
- Failed-login counter and lockout fields: implemented and exercised through the API contract.
- `GET /api/health`: PASS without authentication for startup checks.
- Protected dashboard, storage, access-control, security, audit, settings, backup, and report endpoints: PASS with a valid session and role.
- `./install.sh`: previously PASS; Python venv, pinned backend packages, npm dependencies, Vite production build, runtime directories and SQLite initialization.
- `npm run build`: previously PASS; TypeScript and Vite production bundle generated.
- `./start.sh`, `./status.sh`, `./stop.sh`: previously PASS.
- WebSocket `/ws/monitor`: previously PASS; live JSON telemetry received.
- Demo backup, SHA-256 manifest creation, safe isolated restore, CSV and PDF reports: previously PASS.

Not testable in this sandbox: Ubuntu 26.04-specific behavior, actual `setfacl`/`getfacl` mutations, rsync execution, an active sshd service, auditd event capture, and privileged live-mode account operations. Those are guarded and reported as unavailable when the corresponding host service/package/permission is absent.
