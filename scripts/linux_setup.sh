#!/usr/bin/env bash
set -euo pipefail
if [[ "$(id -u)" -eq 0 ]]; then echo 'Do not run the web application as root.'; fi
printf 'Optional live integrations: sudo apt install acl rsync openssh-server auditd\n'
printf 'MedGuard defaults to DEMO mode and does not modify existing OS accounts.\n'
