#!/usr/bin/env bash
set -euo pipefail

image="$1"
component="$2"

git fetch --no-tags --quiet --depth=200 origin main
for newer in $(git log --format=%H "$GITHUB_SHA..FETCH_HEAD" -- "$component"); do
  if docker buildx imagetools inspect "$image:$component-$newer" >/dev/null 2>&1; then
    echo "::notice::$image:$component-${newer:0:8} is newer and already pushed, leaving $image:$component-latest alone"
    exit 0
  fi
done
docker buildx imagetools create -t "$image:$component-latest" "$image:$component-$GITHUB_SHA"
echo "$image:$component-latest -> ${GITHUB_SHA:0:8}"
