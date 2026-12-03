#!/usr/bin/env bash
# Forced command for the CI deploy key (see deploy/README.md). The only thing the key can do:
#   ssh deploy-zenithlane@aqua deploy <git-sha> < image.tar.gz
# Loads the image from stdin, switches the compose service to it, waits for the health check and
# rolls back to the previous tag if the new container doesn't become healthy.
set -euo pipefail

DIR=/opt/zenithlane-web
IMAGE=zenithlane-web
KEEP=3
cd "$DIR"

read -r cmd tag extra <<<"${SSH_ORIGINAL_COMMAND:-}"
if [[ "$cmd" != "deploy" || -n "${extra:-}" || ! "$tag" =~ ^[0-9a-f]{7,40}$ ]]; then
  echo "usage: deploy <git-sha> < image.tar.gz" >&2
  exit 2
fi

log() { echo "[deploy $(date -u +%FT%TZ)] $*"; }

log "loading image $IMAGE:$tag"
loaded=$(gunzip -c | docker load)
echo "$loaded"
docker image inspect "$IMAGE:$tag" >/dev/null || { echo "image $IMAGE:$tag not in the upload" >&2; exit 3; }

prev=$(sed -n 's/^TAG=//p' .env 2>/dev/null || true)
echo "TAG=$tag" > .env
log "starting $IMAGE:$tag (previous: ${prev:-none})"
docker compose up -d --remove-orphans

for _ in $(seq 1 30); do
  state=$(docker inspect -f '{{.State.Health.Status}}' zenithlane-web 2>/dev/null || echo missing)
  [[ "$state" == healthy ]] && break
  sleep 2
done

if [[ "$state" != healthy ]]; then
  log "new container is '$state', rolling back"
  docker logs --tail 50 zenithlane-web >&2 || true
  if [[ -n "$prev" ]]; then
    echo "TAG=$prev" > .env
    docker compose up -d
  fi
  exit 4
fi

echo "$(date -u +%FT%TZ) $tag" >> deployments.log
log "healthy, pruning old images (keeping $KEEP)"
docker image ls "$IMAGE" --format '{{.Tag}} {{.CreatedAt}}' | sort -k2 -r | awk -v keep="$KEEP" -v cur="$tag" 'NR>keep && $1!=cur {print $1}' \
  | while read -r old; do docker image rm "$IMAGE:$old" >/dev/null && log "removed $IMAGE:$old"; done
docker image prune -f >/dev/null
log "done: $IMAGE:$tag is live"
