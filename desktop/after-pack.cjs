// After electron-builder has packed the app: the engine's own packages (three.js, Vite, Vue…) into resources/engine/
// node_modules. electron-builder leaves node_modules out of extraResources, and without them the editor's server
// can't start (it only seemed to work inside the repository, where Node finds the repository's node_modules above).
const { cpSync, existsSync, rmSync } = require("node:fs");
const { join, resolve, sep } = require("node:path");

const SKIP = [`${sep}.cache`, `${sep}.bin`, `${sep}electron${sep}`, `${sep}electron-builder`];

exports.default = async function afterPack(context) {
  const from = resolve(__dirname, "..", "node_modules");
  const to = join(context.appOutDir, "resources", "engine", "node_modules");
  if (!existsSync(join(from, "vite"))) throw new Error(`The engine's packages aren't installed (npm install in ${resolve(__dirname, "..")})`);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true, dereference: true, filter: (src) => !SKIP.some((s) => src.includes(s)) && !src.endsWith(".map") });
  if (!existsSync(join(to, "vite", "package.json"))) throw new Error("node_modules wasn't copied into the app");
  console.log(`  • the engine's packages copied  to=${to}`);
};
