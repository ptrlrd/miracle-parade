#!/bin/sh
set -u
while true; do
  pg_dump -h db -U mp miracleparade | gzip > "/backups/mp-$(date +%F).sql.gz"
  find /backups -name 'mp-*.sql.gz' -mtime +14 -delete
  sleep 86400
done
