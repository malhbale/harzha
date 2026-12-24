// Run from repository root with API stopped, after making a SQLite backup.
import { DatabaseSync } from "node:sqlite";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const file = process.env.HARZHA_SQLITE_PATH || "frontend/.data/sellers.sqlite";
if (!existsSync(file) || !process.env.DATABASE_URL) throw Error("Set DATABASE_URL and check the SQLite file");
const db=new DatabaseSync(file);
try {
  db.exec(`PRAGMA foreign_keys=ON;
    BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS seller_links(
      name TEXT PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE,
      owner_id TEXT UNIQUE NOT NULL
    )`);
  const rows=db.prepare(`SELECT name, salt, lower(hex(hash)) AS hash, coalesce(owner_id,'') AS owner
    FROM sellers LEFT JOIN seller_links USING(name) WHERE length(hash)>0`).all();
  const result=spawnSync("./scripts/go-local.sh",["run","./cmd/import-sellers"],{
    input:JSON.stringify(rows),encoding:"utf8",stdio:["pipe","pipe","inherit"]
  });
  if(result.status!==0) throw Error("No SQLite mappings changed");
  const ids=JSON.parse(result.stdout);
  const link=db.prepare("INSERT INTO seller_links(name,owner_id) VALUES(?,?)");
  for (const {name,owner} of rows){
    if (!Object.hasOwn(ids,name) || !ids[name] || (owner && owner!==ids[name])) throw Error("ID mismatch");
    if (!owner) link.run(name,ids[name]);
  }
  db.exec("COMMIT");
  console.log("Legacy accounts verified and linked:",rows.length);
} finally {
  db.close();
}
