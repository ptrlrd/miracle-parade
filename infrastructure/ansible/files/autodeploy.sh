#!/usr/bin/env bash

set -euo pipefail

FORCE=0
ROLLBACK=0
for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    --rollback) ROLLBACK=1 ;;
    *) echo "unknown option: $arg (use --force or --rollback)" >&2; exit 2 ;;
  esac
done
exec 9>/var/lock/miracleparade-autodeploy.lock
if ! flock -n 9; then
  echo "another deploy is running" >&2
  exit 0
fi

REPO="${MP_REPO:-/var/www/miracleparade}"
LOG="${MP_AUTODEPLOY_LOG:-/var/log/miracleparade-autodeploy.log}"
COMPOSE_FILE="${MP_COMPOSE_FILE:-docker-compose.prod.yml}"
NGINX="${MP_NGINX_CONTAINER:-web-server}"

touch "$LOG"
log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*" | tee -a "$LOG"; }

cd "$REPO"

IMAGES="ptrlrd/miracleparade-backend ptrlrd/miracleparade-frontend"
running_image() {
  docker inspect --format '{{.Image}}' "${1#ptrlrd/}" 2>/dev/null || true
}
keep_previous() {
  local img running changed=0
  for img in $IMAGES; do
    running=$(running_image "$img")
    if [ -n "$running" ] && [ "$running" != "$(docker image inspect --format '{{.Id}}' "$img:latest" 2>/dev/null || true)" ]; then
      changed=1
    fi
  done
  if [ "$changed" != "1" ]; then
    log "  pulled images match the running ones, :previous left as is"
    return 0
  fi
  for img in $IMAGES; do
    running=$(running_image "$img")
    if [ -n "$running" ]; then
      docker tag "$running" "$img:previous" >> "$LOG" 2>&1 || true
    fi
  done
  log "  running images kept as :previous"
}

wait_healthy() {
  local name="$1" st="" deadline=$(( $(date +%s) + 180 ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    st=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$name" 2>/dev/null || true)
    [ "$st" = "healthy" ] && return 0
    [ "$st" = "unhealthy" ] && return 1
    sleep 2
  done
  return 1
}

refresh_nginx() {
  docker exec "$NGINX" sh -c 'rm -rf /var/cache/nginx/pages/* 2>/dev/null' >> "$LOG" 2>&1 || true
  if docker exec "$NGINX" nginx -s reload >> "$LOG" 2>&1; then
    log "✓ nginx reloaded"
  else
    log "⚠ nginx reload failed or $NGINX is not on this host"
  fi
}

if [ "$ROLLBACK" = "1" ]; then
  log "==== rollback to :previous images ===="
  for img in $IMAGES; do
    if ! docker image inspect "$img:previous" >/dev/null 2>&1; then
      log "✗ no $img:previous image on this box, nothing to roll back to"
      exit 1
    fi
    docker tag "$img:previous" "$img:latest" >> "$LOG" 2>&1
  done
  docker compose -f "$COMPOSE_FILE" up -d --force-recreate --no-build --pull never backend frontend >> "$LOG" 2>&1
  for name in miracleparade-backend miracleparade-frontend; do
    if wait_healthy "$name"; then log "✓ $name ready"; else log "✗ $name not healthy"; fi
  done
  refresh_nginx
  log "==== rollback done (the next deploy will pull :latest again) ===="
  log "note: a database migration that the newer release ran is not undone by this"
  exit 0
fi

BEFORE=$(git rev-parse HEAD)
git fetch origin main --quiet
git reset --hard origin/main >> "$LOG" 2>&1
AFTER=$(git rev-parse HEAD)

if [ "$BEFORE" = "$AFTER" ] && [ "$FORCE" != "1" ]; then
  [ "${DEBUG:-0}" = "1" ] && log "no change ($AFTER)"
  exit 0
fi

if [ "$FORCE" = "1" ]; then
  log "==== forced deploy at ${AFTER:0:8} ===="
else
  log "==== change detected: ${BEFORE:0:8} -> ${AFTER:0:8} ===="
fi

log "  deploying $COMPOSE_FILE"
docker compose -f "$COMPOSE_FILE" pull backend frontend news-sync >> "$LOG" 2>&1
keep_previous

docker compose -f "$COMPOSE_FILE" up -d db backup >> "$LOG" 2>&1
docker compose -f "$COMPOSE_FILE" up -d --force-recreate backend frontend news-sync >> "$LOG" 2>&1

for name in miracleparade-backend miracleparade-frontend; do
  if wait_healthy "$name"; then
    log "✓ $name ready"
  else
    log "✗ $name not healthy, stopping before the nginx reload; check: docker logs $name"
    exit 1
  fi
done

refresh_nginx
log "==== deploy done at ${AFTER:0:8} ===="
