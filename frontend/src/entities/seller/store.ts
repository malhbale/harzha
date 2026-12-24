import { catalog } from "./catalog.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export function openStore(file: string) {
  const db = new DatabaseSync(file);
  // Preserve old password hashes for the migration CLI only. Go owns all sessions.
  db.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS sellers(name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS seller_links(
      name TEXT PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE,
      owner_id TEXT UNIQUE NOT NULL
    );
  `);
  const owner = db.prepare(`SELECT owner_id FROM sellers LEFT JOIN seller_links USING(name) WHERE name=?`);
  return {
    catalog: catalog(db),
    hasSeller(name: string) {
      return !!owner.get(name);
    },
    needsMigration(name: string) {
      return owner.get(name)?.owner_id === null;
    },
    ensureOwner(name: string, ownerId: string): boolean {
      // A matching slug alone must never transfer a catalog to another account.
      const existing = owner.get(name);
      if (existing) return existing.owner_id === ownerId;
      db.exec("BEGIN IMMEDIATE");
      try {
        if (db.prepare("INSERT OR IGNORE INTO sellers(name,salt,hash) VALUES(?,'',X'')").run(name).changes) {
          db.prepare("INSERT OR IGNORE INTO seller_links(name,owner_id) VALUES(?,?)").run(name,ownerId);
        }
        const linked = owner.get(name)?.owner_id === ownerId;
        db.exec(linked ? "COMMIT" : "ROLLBACK");
        return linked;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    close() { db.close(); }
  };
}

let instance: ReturnType<typeof openStore> | undefined;
export function store() {
  if (!instance) {
    const file = process.env.HARZHA_SQLITE_PATH || ".data/sellers.sqlite";
    mkdirSync(dirname(file), {recursive:true, mode:0o700});
    instance = openStore(file);
  }
  return instance;
}
