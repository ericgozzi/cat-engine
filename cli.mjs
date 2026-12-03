#!/usr/bin/env node
// The engine's command, in your project's folder (after npm install of the engine):
//   npx cat-engine new      a page, a first scene and the scripts below, to start from (nothing is overwritten)
//   npm run dev               your pages, live (they import the engine by name: no import map, no three.js to set up)
//   npm run editor            the scene editor, saving in your scenes/
//   npm test                  the engine's tests on your project (its content and scenes)
//   npm run build             dist/: your pages with the engine and three.js next to them, for any static host
//   cat-engine engine         the engine on its own (its editor; `engine workshops`: the workshops), from any folder
//   cat-engine open [folder]  a project folder in the desktop app
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, cpSync, rmSync } from "node:fs";
import { join, dirname, relative, resolve, sep } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { NAME, threeDir, importsFor, withImportMap } from "./workshops/three.mjs";
import { upgradeBadge } from "./core/badge.js";

const ENGINE = dirname(fileURLToPath(import.meta.url));
const HERE = process.cwd();
const [command, ...args] = process.argv.slice(2);
process.env.ENGINE_PROJECT ??= HERE;

// ---- new: what a project starts with
function start() {
  const park = JSON.parse(readFileSync(join(ENGINE, "content/islands/park.json"), "utf8"));
  write("scenes/first.json", JSON.stringify(upgradeBadge({ ...park, id: "first", emoji: "🌳", label: "My first scene" }), null, 2) + "\n");
  // (your own assets, materials, moves… go in content/: the dev server and the editor fill this in as they appear)
  write("content/index.js", [
    "// Your project's own content, on top of the starter pack (the same id is yours instead). The engine's server writes",
    "// this file again when a folder of it appears: the editor and the workshops load it, and so do your pages",
    '// (import "./content/index.js" before open()).',
    `import "${NAME}/content/index.js";`,
    `import { register } from "${NAME}/registry.js";`,
    "",
    "register({  });",
    "",
  ].join("\n"));
  write("index.html", PAGE);
  write(".gitignore", "node_modules/\ndist/\n");
  const pkg = existsSync(join(HERE, "package.json")) ? JSON.parse(readFileSync(join(HERE, "package.json"), "utf8")) : { name: "my-scene", private: true };
  pkg.scripts = { dev: `${NAME} dev`, editor: `${NAME} editor`, build: `${NAME} build`, ...pkg.scripts };
  writeFileSync(join(HERE, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
  console.log(`\n  Ready. npm run dev shows index.html; npm run editor edits scenes/first.json.\n`);
}
function write(file, text) {
  const to = join(HERE, file);
  if (existsSync(to)) return console.log(`  ${file}: there already, left as it is`);
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, text);
  console.log(`  ${file}`);
}
const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>My scene</title>
<style>
  html, body { margin: 0; height: 100%; background: #F4EFE6; }
  #stage { height: 100%; }
</style>
</head>
<body>
<div id="stage"></div>
<script type="module">
  import "./content/index.js";   // your own assets, materials, moves… (made in the editor)
  import { open } from "${NAME}";

  const world = await open("#stage", "scenes/first.json");
  window.world = world;   // (try things in the browser's console too: world.names())

  const fox = world.character("fox");
  await fox.walkTo("stand");
  await fox.say("Hello!");
  fox.do("wave", { times: 2 });
</script>
</body>
</html>
`;

// ---- dev: the workshops' server, opening your page
async function dev() {
  if (!process.argv.includes("--page")) process.argv.push("--page", "/");
  await import("./server.mjs");
}

// ---- editor
async function editor() {
  await import("./editor/start.mjs");
}

// ---- test: the engine's tests, on this project (its content and scenes too: engine.config.json, its setup)
async function test() {
  const { pathToFileURL } = await import("node:url");
  const dir = join(ENGINE, "test"), tests = readdirSync(dir).filter((f) => f.endsWith(".test.mjs")).map((f) => join(dir, f));
  const run = spawnSync(process.execPath, ["--import", pathToFileURL(join(dir, "three.mjs")).href, "--test", ...tests], { stdio: "inherit", cwd: HERE });
  process.exitCode = run.status ?? 1;
}

// ---- build: the project's files, the engine and the bits of three.js it uses, in dist/; every page gets its import map
function build(out = "dist") {
  const OUT = resolve(HERE, out), three = threeDir();
  if (!three) throw new Error("three.js isn't installed: npm install");
  // (a fresh dist/, so nothing that's gone from the project stays in it; only ever a folder inside the project)
  const inside = relative(HERE, OUT);
  if (!inside || inside.startsWith("..") || /^[a-z]:/i.test(inside)) throw new Error(`build: ${out} must be a folder inside the project`);
  rmSync(OUT, { recursive: true, force: true });
  const skip = new Set(["node_modules", "package.json", "package-lock.json", "engine.config.json", relative(HERE, OUT).split(sep)[0]]);
  if (resolve(ENGINE).startsWith(HERE + sep)) skip.add(relative(HERE, ENGINE).split(sep)[0]);   // (an engine/ folder in the project)
  // (no node_modules or hidden folders, at any depth, and nothing git ignores: dist/ may well be served, or committed)
  const ignored = gitIgnored();
  const copied = (src) => { const rel = relative(HERE, src).split(sep).join("/"); return !/[\\/](node_modules|\.[^\\/]+)$/.test(src) && !ignored.has(rel) && !ignored.has(`${rel}/`); };
  for (const top of readdirSync(HERE)) if (!top.startsWith(".") && !top.endsWith(".log") && !skip.has(top)) cpSync(join(HERE, top), join(OUT, top), { recursive: true, filter: copied });

  const lib = join(OUT, "lib");
  for (const part of ["api", "core", "scene", "content", "fonts", "index.js", "engine.js", "looks.js", "registry.js", "plugins.js", "plugin-api.js", "characters.js", "packages"]) {
    // (packages/: the plugins, not catUIX: the editor's controls)
    cpSync(join(ENGINE, part), join(lib, NAME, part), { recursive: true, filter: (src) => !/README\.md$|TUTORIAL\.md$|update\.mjs$|[\\/](catuix|node_modules)$/.test(src) });
  }
  // three.js: the module and the addons the engine uses, with what they import
  const addons = new Set();
  for (const file of files(join(lib, NAME))) for (const m of readFileSync(file, "utf8").matchAll(/["']three\/addons\/([^"']+)["']/g)) addons.add(m[1]);
  const wanted = [join(three, "build/three.module.js"), join(three, "build/three.webgpu.js"), join(three, "build/three.tsl.js"), ...[...addons].map((a) => join(three, "examples/jsm", a))], seen = new Set();
  while (wanted.length) {
    const file = wanted.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const to = join(lib, "three", relative(three, file));
    mkdirSync(dirname(to), { recursive: true });
    cpSync(file, to);
    for (const m of readFileSync(file, "utf8").matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)) wanted.push(join(dirname(file), m[1]));
  }

  let pages = 0;
  for (const file of files(OUT)) {
    if (!file.endsWith(".html") || file.startsWith(lib + sep)) continue;
    const up = relative(dirname(file), OUT).split(sep).join("/"), base = up ? `${up}/lib/` : "./lib/";
    writeFileSync(file, withImportMap(readFileSync(file, "utf8"), importsFor({ three: `${base}three/`, engine: `${base}${NAME}/` })));
    pages++;
  }
  console.log(`  ${relative(HERE, OUT) || "."}/: ${pages} page${pages === 1 ? "" : "s"}, the engine and three.js (${seen.size} files). Put it on any static host.`);
}
// what git ignores in the project (its .gitignore): "file", "folder/" (none when it isn't a git repo)
function gitIgnored() {
  const run = spawnSync("git", ["ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z"], { cwd: HERE, encoding: "utf8" });
  return new Set(run.status === 0 ? run.stdout.split("\0").filter(Boolean) : []);
}
function files(dir) {
  return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });
}

// ---- engine: the engine on its own, no project (from any folder): the editor, or `engine workshops`
async function engine(...args) {
  process.env.ENGINE_PROJECT = ENGINE;
  if (args[0] !== "workshops") return editor();
  await import("./server.mjs");   // (its flags pass through: --no-open, --page /x.html)
}

// ---- run: `cat run engine` (the shell's `cat` hands `run …` to this, see the README)
async function run(what, ...rest) {
  if (what !== "engine") throw new Error(`${NAME} run engine [workshops]`);
  await engine(...rest);
}

// ---- open: a folder in the desktop app (installed, else the one in this engine's desktop/ folder, after its npm install)
function openApp(folder = ".") {
  const where = resolve(HERE, folder), local = process.env.LOCALAPPDATA || "";
  const installed = ["Cat engine", "cat-engine-desktop"].map((d) => join(local, "Programs", d, "Cat engine.exe")).find((p) => existsSync(p));
  const dev = join(ENGINE, "desktop", "node_modules", "electron", "dist", process.platform === "win32" ? "electron.exe" : "electron");
  const [exe, args] = installed ? [installed, [where]] : existsSync(dev) ? [dev, [join(ENGINE, "desktop"), where]] : [];
  if (!exe) { console.log("  The Cat engine app isn't installed (its installer: the GitHub releases; or npm install in the engine's desktop/ folder)."); process.exit(1); }
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;   // (a terminal in VS Code has it: the app would start as plain Node)
  spawn(exe, args, { detached: true, stdio: "ignore", env }).unref();
  console.log(`  Opening ${where} in the Cat engine app`);
}

const commands = { new: start, dev, editor, build, test, engine, run, open: openApp };
if (!commands[command]) {
  console.log(`${NAME} new | dev | editor | build | test   (in your project's folder)`);
  console.log(`${NAME} engine [workshops]                  (the engine on its own, from anywhere)`);
  console.log(`${NAME} open [folder]                       (a project folder in the desktop app)`);
  process.exit(command ? 1 : 0);
}
await commands[command](...args);
