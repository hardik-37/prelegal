#!/usr/bin/env bash
# Shared by start-mac.sh and start-linux.sh. Works with bash 3.2 (macOS default).
set -euo pipefail
cd "$(dirname "$0")/../.."

IMAGE=prelegal
NAME=prelegal
URL=http://localhost:8000

docker build -t "$IMAGE" .
docker rm -f "$NAME" >/dev/null 2>&1 || true

# Pass secrets such as OPENROUTER_API_KEY at run time; they are never baked into the image.
ENV_ARGS=()
if [ -f .env ]; then ENV_ARGS=(--env-file .env); fi
docker run -d --name "$NAME" -p 8000:8000 ${ENV_ARGS[@]+"${ENV_ARGS[@]}"} "$IMAGE" >/dev/null

for _ in $(seq 1 30); do
  if curl -fs "$URL/api/health" >/dev/null 2>&1; then
    echo "Prelegal is running at $URL"
    exit 0
  fi
  sleep 1
done

echo "Prelegal did not become healthy. Recent logs:" >&2
docker logs --tail 50 "$NAME" >&2
exit 1
