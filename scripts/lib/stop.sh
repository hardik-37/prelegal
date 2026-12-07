#!/usr/bin/env bash
# Shared by stop-mac.sh and stop-linux.sh.
set -euo pipefail

# `docker rm -f` succeeds even when the container is missing, so check first.
if [ -n "$(docker ps -aq --filter name=^prelegal$)" ]; then
  docker rm -f prelegal >/dev/null
  echo "Prelegal stopped."
else
  echo "Prelegal was not running."
fi
