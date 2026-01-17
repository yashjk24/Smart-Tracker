#!/usr/bin/env bash
set -euo pipefail
docker compose run --rm -e PYTHONPATH=/app api pytest -q
