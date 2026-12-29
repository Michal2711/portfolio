#!/bin/sh
# Publishes the newest commit from GitHub. Does nothing when there is none.
# A failed test or build leaves the previous version of the site running.
set -eu
cd "${1:-/opt/portfolio}"
git fetch -q origin main
[ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ] || exit 0
git merge -q --ff-only origin/main
echo "Publishing $(git log -1 --format='%h %s')"
docker compose up -d --build
docker image prune -f --filter label=com.docker.compose.project=portfolio
