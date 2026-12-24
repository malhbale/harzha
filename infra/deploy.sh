#!/usr/bin/env bash
set -euo pipefail
cd /opt/harzha
state=/opt/harzha/releases
mkdir -p "$state"
exec 9>"$state/lock"
flock -n 9 || exit 0
export GIT_SSH_COMMAND="ssh -F /dev/null -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$HOME/.ssh/harzha/known_hosts -i $HOME/.ssh/harzha/repo"
repo=(git --git-dir="$state/repo.git")
if [[ ! -d "$state/repo.git" ]]; then
    git init --bare -q "$state/repo.git"
fi
"${repo[@]}" fetch --quiet --no-tags git@github.com:malhbale/harzha.git refs/heads/main:refs/heads/main
sha=$("${repo[@]}" rev-parse refs/heads/main)
live=$(cat "$state/live" 2>/dev/null || true)
if [[ "$sha" == "$live" || "$sha" == "$(cat "$state/failed" 2>/dev/null || true)" ]]; then
    exit 0
fi

docker_cmd() { sudo -n docker "$@"; }
compose() { docker_cmd compose -f compose.prod.yaml "$@"; }
probe() {
    for path in /api/v1/health /api/v1/ready /demo /login; do
        curl -fsS --max-time 10 --retry 3 --retry-connrefused --resolve harzha.ru:443:127.0.0.1 "https://harzha.ru$path" -o /dev/null || return 1
    done
}
activate() {
    for app in api frontend; do
        docker_cmd tag "harzha-$app:$1" "harzha-$app:latest" || return 1
    done
    compose up -d --no-deps --no-build --wait --wait-timeout 120 api frontend && probe
}

echo "Building $sha"
work=$(mktemp -d "$state/build-XXXXXX")
cleanup() {
    rm -rf "$work"
    for app in api frontend; do
        docker_cmd image rm "harzha-$app:$sha" >/dev/null 2>&1 || true
    done
}
trap cleanup EXIT
# Keep a failed revision out of the timer loop until a fix or explicit retry.
echo "$sha" > "$state/failed"
"${repo[@]}" archive "$sha" backend frontend | tar -xp -C "$work"
docker_cmd build -t "harzha-api:$sha" "$work/backend"
docker_cmd build -t "harzha-frontend:$sha" "$work/frontend"

# Skip an obsolete build if another change landed while images were building.
"${repo[@]}" fetch --quiet --no-tags git@github.com:malhbale/harzha.git refs/heads/main:refs/heads/main
if [[ "$sha" != "$("${repo[@]}" rev-parse refs/heads/main)" ]]; then
    echo "A newer commit is waiting"
    exit 0
fi
sudo -n systemctl start harzha-backup.service
cp "$state/live" "$state/previous" 2>/dev/null || echo initial > "$state/previous"
for app in api frontend; do
    id=$(docker_cmd inspect --format '{{.Image}}' "$(compose ps -q "$app")")
    docker_cmd tag "$id" "harzha-$app:previous"
done
if ! activate "$sha"; then
    echo "Failed to start $sha, restoring previous images" >&2
    activate previous || { echo "Check rollback manually" >&2; exit 1; }
    exit 1
fi
echo "$sha" > "$state/live.tmp"
mv "$state/live.tmp" "$state/live"
rm -f "$state/failed"
echo "Deployed $sha"
