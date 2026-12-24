import { readdir, readFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../src/", import.meta.url));
const layerOrder = ["shared", "entities", "features", "widgets", "_pages", "_app"];
const failures = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (/\.tsx?$/.test(entry.name)) {
      const current = relative(src, file).split(sep);
      const content = await readFile(file, "utf8");
      for (const [, specifier] of content.matchAll(/(?:from\s+|import\s*)["']([^"']+)["']/g)) {
        const target = specifier.startsWith("@/") ? specifier.slice(2).split("/") :
          specifier.startsWith(".") ? relative(src, resolve(dirname(file), specifier)).split(sep) : null;
        if (!target || !layerOrder.includes(target[0]) || !layerOrder.includes(current[0])) continue;
        const from = layerOrder.indexOf(current[0]);
        const to = layerOrder.indexOf(target[0]);
        if (to > from || (to === from && !["shared", "_app"].includes(current[0]) && current[1] !== target[1])) {
          failures.push(`${relative(src, file)} → ${specifier}`);
        }
        if (specifier.startsWith("@/") && !["shared", "_app"].includes(target[0]) && target.length > 2) {
          failures.push(`Deep import: ${relative(src, file)} → ${specifier}`);
        }
      }
    }
  }
}
await walk(src);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log("FSD import boundaries: OK");
}
