# Troubleshooting

Check `logs/medguard.log`. If port 8000 is busy, run `MEDGUARD_PORT=8010 ./start.sh`. If ACL or rsync features show unavailable, install `sudo apt install acl rsync` and restart. The API remains usable when optional Linux services are absent.
