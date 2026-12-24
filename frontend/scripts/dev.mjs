import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// Next.js выбирает порт до загрузки .env.local.
if (!process.env.PORT && existsSync(".env.local")) {
  const { PORT } = parseEnv(readFileSync(".env.local", "utf8"));
  if (PORT) process.env.PORT = PORT;
}

process.argv.splice(2, 0, "dev");
await import("next/dist/bin/next");
