#!/bin/sh
set -eu
umask 077
cd /opt/harzha
compose() {
    docker compose -f compose.prod.yaml "$@"
}
mkdir -p backups
stamp=$(date -u +%Y%m%dT%H%M%SZ)
tmp=$(mktemp -d backups/.pending-XXXXXX)
trap 'rm -rf "$tmp"' EXIT
compose exec -T db pg_dump -U harzha -d harzha -Fc > "$tmp/db.dump"
compose exec -T db pg_restore -l < "$tmp/db.dump" > /dev/null
compose exec -T frontend node --input-type=module -e '
    import { DatabaseSync, backup } from "node:sqlite";
    import { unlinkSync, createReadStream } from "node:fs";
    import { pipeline } from "node:stream/promises";
    const file = "/tmp/backup-" + process.pid + ".sqlite";
    const db = new DatabaseSync(process.env.HARZHA_SQLITE_PATH, {readOnly:true});
    try {
        await backup(db, file);
        await pipeline(createReadStream(file), process.stdout);
    } finally {
        db.close();
        unlinkSync(file);
    }
' > "$tmp/sellers.sqlite"
test -s "$tmp/sellers.sqlite"
mv "$tmp" "backups/$stamp"
find backups -mindepth 1 -maxdepth 1 -type d -name '20??????T??????Z' -mtime +6 -exec rm -rf {} +
