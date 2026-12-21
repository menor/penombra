#!/usr/bin/env bash
# Deploys a published image to Omegon Cloud, then waits until the public site runs it.
# Usage: OMEGON_DEPLOY_KEY=... bash deploy/omegon.sh <full commit hash>
set -euo pipefail

DEPLOY_API=https://deploy.api.omegon.cloud/v1
HEALTH_URL=${BASE_URL:-https://penombra.menor.pro}/api/health
WAIT_SECONDS=180

release=${1:-}
if [[ ! $release =~ ^[0-9a-f]{40}$ ]]; then
  echo "Usage: bash deploy/omegon.sh <full commit hash>" >&2
  exit 2
fi
: "${OMEGON_DEPLOY_KEY:?is not set}"

# curl reads the key from a file descriptor, so it never shows up in the process list.
status=$(curl --silent --show-error --max-time 120 --output /dev/null --write-out '%{http_code}' \
  --header @<(printf 'X-Api-Key: %s' "$OMEGON_DEPLOY_KEY") \
  --header 'Content-Type: application/json' \
  --data "{\"imageTag\":\"$release\"}" \
  "$DEPLOY_API")
if [ "$status" != 204 ]; then
  echo "The deploy API answered $status, not 204" >&2
  exit 1
fi
echo "The deploy API accepted $release"

# A 204 may come before the new container serves, so ask the site which release it runs.
SECONDS=0
while ((SECONDS < WAIT_SECONDS)); do
  health=$(curl --silent --fail --max-time 5 "$HEALTH_URL") || health=
  if [[ $health == *"\"release\":\"$release\""* ]]; then
    echo "The site runs $release after $SECONDS s"
    exit 0
  fi
  sleep 1
done
echo "The site does not run $release after $WAIT_SECONDS s. Last answer: ${health:-none}" >&2
exit 1
