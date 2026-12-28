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
log() {
  local line
  line="[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"
  if [ "${MP_AUTODEPLOY_QUIET:-0}" = "1" ]; then
    echo "$line" >> "$LOG"
  else
    echo "$line" | tee -a "$LOG"
  fi
}

cd "$REPO"

IMAGE="ptrlrd/miracle-parade"
COMPONENTS="backend frontend"
running_image() {
  docker inspect --format '{{.Image}}' "miracleparade-$1" 2>/dev/null || true
}
keep_previous() {
  local c running changed=0
  for c in $COMPONENTS; do
    running=$(running_image "$c")
    if [ -n "$running" ] && [ "$running" != "$(docker image inspect --format '{{.Id}}' "$IMAGE:$c-latest" 2>/dev/null || true)" ]; then
      changed=1
    fi
  done
  if [ "$changed" != "1" ]; then
    log "  pulled images match the running ones, previous pair left as is"
    return 0
  fi
  for c in $COMPONENTS; do
    running=$(running_image "$c")
    if [ -n "$running" ]; then
      docker tag "$running" "$IMAGE:$c-previous" >> "$LOG" 2>&1 || true
    fi
  done
  log "  running images kept as backend-previous and frontend-previous"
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
  log "==== rollback to the previous images ===="
  for c in $COMPONENTS; do
    if ! docker image inspect "$IMAGE:$c-previous" >/dev/null 2>&1; then
      log "✗ no $IMAGE:$c-previous image on this box, nothing to roll back to"
      exit 1
    fi
    docker tag "$IMAGE:$c-previous" "$IMAGE:$c-latest" >> "$LOG" 2>&1
  done
  docker compose -f "$COMPOSE_FILE" up -d --force-recreate --no-build --pull never backend frontend >> "$LOG" 2>&1
  for name in miracleparade-backend miracleparade-frontend; do
    if wait_healthy "$name"; then log "✓ $name ready"; else log "✗ $name not healthy"; fi
  done
  refresh_nginx
  log "==== rollback done (the next deploy will pull the latest tags again) ===="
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
docker compose -f "$COMPOSE_FILE" pull backend frontend news-sync reset-push planet-scans hoyolab-worker >> "$LOG" 2>&1
HELPER_READY=1
docker compose -f "$COMPOSE_FILE" pull helper >> "$LOG" 2>&1 || HELPER_READY=0
keep_previous

docker compose -f "$COMPOSE_FILE" up -d db backup >> "$LOG" 2>&1
docker compose -f "$COMPOSE_FILE" up -d --force-recreate backend frontend news-sync reset-push planet-scans hoyolab-worker >> "$LOG" 2>&1
if [ "$HELPER_READY" = "1" ]; then
    docker compose -f "$COMPOSE_FILE" up -d --force-recreate helper >> "$LOG" 2>&1 || true
else
    log "  helper image is not on Docker Hub yet, skipped"
fi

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
