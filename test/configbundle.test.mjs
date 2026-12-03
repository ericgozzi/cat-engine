// The editor's server starts. Vite bundles its config (editor/vite.config.js) with the workshops' api and the engine
// (configureServer imports them) and runs that bundle; in one bundle a module's top-level await (core/nodes.js) blocks
// what comes after it, so an import cycle that's harmless as modules can hang there for ever (2026-12-03: plugin-api.js
// importing scene/data.js, which imports plugins.js, which imports plugin-api.js first: the editor never opened). So
// the engine's api for plugins imports nothing that leads back to plugins.js.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve, relative } from "node:path";

const ENGINE = fileURLToPath(new URL("..", import.meta.url));
/** Every engine file a file imports, all the way down (static imports of relative paths). */
function reach(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const src = readFileSync(file, "utf8");
  for (const [, a, b] of src.matchAll(/^\s*(?:import|export)\s[^;]*?from\s+"(\.{1,2}\/[^"]+)"|^\s*import\s+"(\.{1,2}\/[^"]+)"/gm)) reach(resolve(dirname(file), a || b), seen);
  return seen;
}

test("plugin-api.js leads to nothing that imports plugins.js back (no cycle through it)", () => {
  const files = [...reach(resolve(ENGINE, "plugin-api.js"))].map((f) => relative(ENGINE, f).split("\\").join("/"));
  assert.ok(files.includes("core/plugins.js"));
  assert.deepEqual(files.filter((f) => f === "plugins.js" || f.startsWith("scene/") || f.startsWith("packages/")), []);
});
