#!/usr/bin/env bash
# Stop and remove the Prelegal container (macOS).
set -euo pipefail
exec "$(dirname "$0")/lib/stop.sh"
