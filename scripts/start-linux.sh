#!/usr/bin/env bash
# Build and start Prelegal in Docker at http://localhost:8000 (Linux).
set -euo pipefail
exec "$(dirname "$0")/lib/start.sh"
