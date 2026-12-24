#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if command -v go >/dev/null 2>&1; then
  go_binary="$(command -v go)"
elif [[ -x "$project_root/.tools/go/bin/go" ]]; then
  go_binary="$project_root/.tools/go/bin/go"
else
  printf '%s\n' 'Go is not installed. Download an ARM64 installer for macOS from https://go.dev/dl/.' >&2
  exit 1
fi

export GOCACHE="$project_root/.cache/go-build"
export GOPATH="$project_root/.cache/go"
export GOMODCACHE="$project_root/.cache/go-mod"
export GOTOOLCHAIN=local
mkdir -p "$GOCACHE"
cd "$project_root/backend"
exec "$go_binary" "$@"
