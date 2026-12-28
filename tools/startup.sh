#!/bin/bash
set -e

MODE=""
BYPASS=0
for arg in "$@"; do
    case "$arg" in
        --bypass) BYPASS=1 ;;
        release) MODE="release" ;;
        rollback) MODE="rollback" ;;
    esac
done

AUTODEPLOY=/usr/local/bin/miracleparade-autodeploy
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [ "$BYPASS" != "1" ] && [ -x "$AUTODEPLOY" ]; then
    LOG=/var/log/miracleparade-autodeploy.log
    SCRIPT_SRC="$REPO_ROOT/infrastructure/ansible/files/autodeploy.sh"
    if ! cmp -s "$SCRIPT_SRC" "$AUTODEPLOY"; then
        echo "installing the checkout's autodeploy script"
        sudo install -m 755 "$SCRIPT_SRC" "$AUTODEPLOY"
    fi
    tail_pid=""
    stop_follow() {
        [ -n "$tail_pid" ] || return 0
        sleep 1
        sudo pkill -P "$tail_pid" 2>/dev/null || true
        sudo kill "$tail_pid" 2>/dev/null || true
        wait "$tail_pid" 2>/dev/null || true
        tail_pid=""
    }
    trap stop_follow EXIT
    run_and_follow() {
        sudo touch "$LOG"
        sudo tail -n 0 -f "$LOG" &
        tail_pid=$!
        sudo env MP_AUTODEPLOY_QUIET=1 "$AUTODEPLOY" "$@"
        stop_follow
    }
    if [ "$MODE" = "release" ]; then
        echo "forcing a full deploy via miracleparade-autodeploy --force"
        run_and_follow --force
    elif [ "$MODE" = "rollback" ]; then
        echo "rolling back to the previous images via miracleparade-autodeploy --rollback"
        run_and_follow --rollback
    else
        echo "delegating to miracleparade-autodeploy"
        run_and_follow
    fi
    exit 0
fi

cd "$REPO_ROOT"

if [ "$BYPASS" != "1" ]; then
    git pull
fi

IMAGE="ptrlrd/miracle-parade"
COMPONENTS="backend frontend"
COMPOSE="docker-compose.prod.yml"

docker compose -f "$COMPOSE" pull backend frontend news-sync reset-push planet-scans hoyolab-worker
HELPER_READY=1
docker compose -f "$COMPOSE" pull helper || HELPER_READY=0
changed=0
for c in $COMPONENTS; do
    running=$(docker inspect --format '{{.Image}}' "miracleparade-$c" 2>/dev/null || true)
    if [ -n "$running" ] && [ "$running" != "$(docker image inspect --format '{{.Id}}' "$IMAGE:$c-latest" 2>/dev/null || true)" ]; then
        changed=1
    fi
done
if [ "$changed" = "1" ]; then
    for c in $COMPONENTS; do
        running=$(docker inspect --format '{{.Image}}' "miracleparade-$c" 2>/dev/null || true)
        if [ -n "$running" ]; then
            docker tag "$running" "$IMAGE:$c-previous" || true
        fi
    done
fi
docker compose -f "$COMPOSE" up -d db backup
docker compose -f "$COMPOSE" up -d --force-recreate backend frontend news-sync reset-push planet-scans hoyolab-worker
if [ "$HELPER_READY" = "1" ]; then
    docker compose -f "$COMPOSE" up -d --force-recreate helper || true
else
    echo "helper image is not on Docker Hub yet, skipped"
fi

for name in miracleparade-backend miracleparade-frontend; do
    for _ in $(seq 1 90); do
        st=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$name" 2>/dev/null)
        [ "$st" = "healthy" ] && break
        sleep 2
    done
    echo "$name: ${st:-missing}"
done

docker exec web-server sh -c 'rm -rf /var/cache/nginx/pages/* 2>/dev/null' 2>/dev/null || true
docker exec web-server nginx -s reload 2>/dev/null \
    && echo "nginx reloaded" \
    || echo "nginx reload skipped (web-server not running here)"
