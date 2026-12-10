# User guide

The sidebar opens only the modules permitted for the signed-in role. Dashboard metrics are collected from the running host. User creation, account activation/deactivation, and administrator-controlled password reset are Super Administrator actions; employee changes are persistent in SQLite and recorded in the audit log.

## Roles

Super Administrator has the complete infrastructure dashboard, user management, access control, backups, storage, security, audit logs, reports, and settings. Doctor has medical/security signals and audit history. Nurse has assigned-folder/access inspection and audit history. Administration Staff has backup management, storage monitoring, reports, audit history, and settings.

Sessions expire after the configured period (30 minutes by default). Five failed attempts lock an account for 15 minutes. Sign out invalidates the session and records a logout event. The backend enforces these rules even when a user calls a protected URL or API directly.

Run backup creates a timestamped demo copy and integrity manifest. Restore always writes to an isolated destination and never overwrites protected data. Reports download current API data. Demo mode is the safe default; settings and API health identify the active mode.
