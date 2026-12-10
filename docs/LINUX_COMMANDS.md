# Linux safety and integrations

All subprocess calls use `shell=False`, argument arrays and a small allowlist. Frontend values never become shell fragments. Demo mode uses `data/demo_shared` and never creates or modifies OS users. Live mode reads system data and only the backend service account's explicitly approved operations should be granted through sudoers.

Optional packages for richer live integration: `acl` (getfacl/setfacl), `rsync`, `openssh-server`, `auditd`. MedGuard does not modify SSH configuration, firewall rules, existing accounts, patient records or backup directories automatically.
