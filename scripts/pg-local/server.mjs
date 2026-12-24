// Local fallback only. Restrict access to clients with a private startup token.
// pglite-socket does not authenticate PostgreSQL passwords.
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { mkdirSync, writeFileSync, unlinkSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { resolve } from "node:path";

process.umask(0o077);
const dir = resolve(process.env.HARZHA_PG_DIR || ".local/pg-lite");
mkdirSync(dir, {recursive:true, mode:0o700});
const port = Number(process.env.HARZHA_PG_PORT || 55432);
const token = randomBytes(24).toString("hex");
const config = dir + "/connection";
const marker = Buffer.from("application_name\0"+token+"\0");
// Check the startup packet before the PGlite handler receives any data.
// This local adapter targets the exact package version in package-lock.json.
class LocalServer extends PGLiteSocketServer {
  handleConnection(socket) {
    socket.setTimeout(4000,()=>socket.destroy());
    socket.on("error",()=>socket.destroy());
    socket.once("data", packet=>{
      if(packet.length<8 || packet.readUInt32BE(0)!==packet.length ||
         packet.readUInt32BE(4)!==196608 || !packet.includes(marker)) return socket.destroy();
      socket.setTimeout(0);
      socket.pause();
      socket.unshift(packet);
      super.handleConnection(socket).then(()=>socket.resume()).catch(()=>socket.destroy());
    });
  }
}
if(typeof PGLiteSocketServer.prototype.handleConnection!=="function") throw Error("Unsupported pglite-socket");
// Fail before accessing the data directory when another instance is live.
const probe = createServer();
await new Promise((ok,fail)=>probe.once("error",fail).listen(port,"127.0.0.1",ok));
await new Promise(ok=>probe.close(ok));
const db = await PGlite.create(dir + "/data");
const server = new LocalServer({db,host:"127.0.0.1",port,maxConnections:1});
await server.start();
writeFileSync(config, "postgres://postgres@127.0.0.1:"+port+"/postgres?sslmode=disable&default_query_exec_mode=exec&pool_max_conns=1&application_name="+token);
console.log("PGlite ready on loopback",port);
async function stop() {
  unlinkSync(config);
  await server.stop();
  await db.close();
  process.exit(0);
}
process.once("SIGTERM",stop);
process.once("SIGINT",stop);
