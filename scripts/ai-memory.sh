#!/bin/sh
# Local development only. No global installation, launch agent plist or hooks.
set -eu
umask 077
cd "$(dirname "$0")/.."
root=$(pwd -P)
[ "$(git rev-parse --show-toplevel)" = "$root" ] || exit 1
state="$root/.git/harzha-memory"
data="$state/data"
version=3.8.1
bin="$state/ai-memory-$version"
port=57381
address=127.0.0.1:$port
label="local.harzha.memory.$(printf '%s' "$root" | cksum | cut -d ' ' -f1)"
archive_sha=d04c58717af77b087e9570149c1845c69346e079e384043e1367fc91fb7cc8f6
binary_sha=35599cecbb5ee5f0d4fe38a35550315732ca3756f922be96689f0900edbde635
die() { echo "$*" >&2; exit 1; }
main() {
    [ "$(git symbolic-ref -q HEAD)" = refs/heads/main ] || die 'Harzha requires local main.'
    [ -d .git ] && [ ! -L "$state" ] || die 'Use the original Harzha directory.'
}
verify() {
    [ -f "$bin" ] && [ ! -L "$bin" ] &&
      printf '%s  %s\n' "$binary_sha" "$bin" | shasum -a 256 -c - >/dev/null ||
      die 'Missing or invalid binary. Check docs/ai-memory.md.'
}
run() {
    cd "$state"
    exec env -i PATH=/usr/bin:/bin:/usr/sbin:/sbin HOME="$state/home" \
      AI_MEMORY_PROFILE__ENABLED=false AI_MEMORY_PROFILE__SHARE=off \
      AI_MEMORY_AUTO_IMPROVE__SCHEDULER__ENABLED=false AI_MEMORY_EMBEDDING_PROVIDER=none \
      AI_MEMORY_BIND="$address" "$bin" "$@" --data-dir "$data"
}
install_memory() (
    [ "$(uname -sm)" = "Darwin arm64" ] || die 'Verified release only for macOS arm64.'
    mkdir -p "$state/home" "$data"
    chmod 700 "$state" "$state/home" "$data"
    if [ ! -e "$bin" ]; then
        staging=$(mktemp -d "$state/install.XXXXXX")
        trap 'rm -f "$staging/archive" "$staging/bin"; rmdir "$staging"' EXIT
        curl -q --proto '=https' --proto-redir '=https' --retry 2 -fsSL \
          "https://github.com/akitaonrails/ai-memory/releases/download/v$version/ai-memory-macos-aarch64.tar.gz" \
          -o "$staging/archive"
        printf '%s  %s\n' "$archive_sha" "$staging/archive" | shasum -a 256 -c -
        tar -xOzf "$staging/archive" ./ai-memory > "$staging/bin"
        printf '%s  %s\n' "$binary_sha" "$staging/bin" | shasum -a 256 -c -
        chmod 700 "$staging/bin"
        mv "$staging/bin" "$bin"
    fi
    verify
    if [ ! -e "$data/config.toml" ]; then
        (run init) >"$state/init.log" 2>&1 || die 'Local initialization failed.'
    fi
)
start() {
    verify
    [ -s "$data/auth-token" ] || die 'Run setup first.'
    if ! launchctl list "$label" >/dev/null 2>&1; then
        if /usr/sbin/lsof -nP -iTCP:$port -sTCP:LISTEN -t >/dev/null; then
            die 'Local port busy. No credentials sent.'
        fi
        log="$state/server.log"
        launchctl submit -l "$label" -o "$log" -e "$log" -- "$root/scripts/ai-memory.sh" serve \
          2>>"$log" || launchctl list "$label" >/dev/null
    elif ! listener; then
        launchctl start "$label"
    fi
    for wait in 1 2 3 4 5 6 7 8; do
        if listener; then return; fi
        sleep 1
    done
    die 'Harzha memory did not start.'
}
listener() {
    pid=$(launchctl list | awk -v label="$label" '$3==label {print $1}')
    case "$pid" in ''|*[!0-9]*) return 1;; esac
    /usr/sbin/lsof -nP -a -p "$pid" -iTCP:$port -sTCP:LISTEN -Fn 2>/dev/null |
      grep -Fxq "n$address" &&
    /usr/sbin/lsof -nP -a -p "$pid" -d txt -Fn 2>/dev/null | grep -Fxq "n$bin"
}
gateway() {
    exec /opt/homebrew/bin/python3 -I -B "$root/scripts/harzha-memory.py" "$1"
}
case "${1:-}" in
    setup) main; install_memory; start; gateway sync ;;
    start) main; start; gateway status ;;
    status) listener || die 'Harzha AI Memory stopped or unavailable.'; gateway status ;;
    stop) if launchctl list "$label" >/dev/null 2>&1; then launchctl remove "$label"; fi ;;
    serve) verify; run serve --transport http --bind "$address" --workspace harzha-local \
              --project knowledge --no-watcher ;;
    listener) listener ;;
    mcp|sync) main; start; gateway "$1" ;;
    *) die 'Usage: scripts/ai-memory.sh setup|start|status|stop|sync|mcp' ;;
esac
