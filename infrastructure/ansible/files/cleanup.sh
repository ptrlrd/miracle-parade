#!/bin/sh
set -u
LOG=/var/log/miracleparade-cleanup.log
log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*" >> "$LOG"; }
disk() { df -h / | awk 'NR==2{print $5" used, "$4" free"}'; }

log "==== cleanup start: $(disk) ===="
keep=$( { docker ps -a --format '{{.Image}}'; docker images --format '{{.Repository}}:{{.Tag}}' | grep -E -- '-(latest|previous)$|:latest$'; } \
  | xargs -r docker image inspect --format '{{.Id}}' 2>/dev/null | sort -u)

docker images --no-trunc --format '{{.ID}} {{.Repository}}:{{.Tag}}' | while read -r id ref; do
  printf '%s\n' "$keep" | grep -qx "$id" && continue
  case "$ref" in
    *"<none>"*) docker rmi "$id" ;;
    *) docker rmi "$ref" ;;
  esac >> "$LOG" 2>&1 || true
done

docker image prune -f >> "$LOG" 2>&1 || true
docker builder prune -f --filter until=168h >> "$LOG" 2>&1 || true
log "==== cleanup done: $(disk) ===="
