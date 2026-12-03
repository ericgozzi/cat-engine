// Export (POST /__export, engine/workshops/api.mjs): a scene as a web page in exports/<id>/, with the engine in it.
// A project whose engine is outside it (the desktop app's projects: the engine is the app's) once had the engine
// copied to its path from the project, ../../…, out of the export and anywhere on the disk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), "..");

// the export, run in a process of its own (the API takes its project when it's loaded, and watches its files)
function exportIn(project, file) {
  const code = `
    import { Readable } from "node:stream";
    const { handle } = await import(${JSON.stringify(pathToFileURL(join(ENGINE, "workshops", "api.mjs")).href)});
    const req = Readable.from([JSON.stringify({ file: ${JSON.stringify(file)} })]);
    Object.assign(req, { url: "/__export", method: "POST", headers: { "content-type": "application/json" } });
    let out = "";
    const res = { writeHead() {}, setHeader() {}, write(x) { out += x; }, end(x = "") { out += x; console.log("ANSWER " + out); process.exit(0); } };
    await handle(req, res);`;
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd: project, env: { ...process.env, ENGINE_PROJECT: project }, encoding: "utf8", timeout: 60000 });
  const line = run.stdout.split("\n").find((l) => l.startsWith("ANSWER "));
  assert.ok(line, `no answer: ${run.stderr}`);
  return JSON.parse(line.slice(7));
}

test("a project with the engine outside it: the export has the engine inside it, and nothing goes elsewhere", () => {
  const base = mkdtempSync(join(tmpdir(), "cat-export-")), project = join(base, "a", "b", "project");
  try {
    mkdirSync(join(project, "scenes"), { recursive: true });
    writeFileSync(join(project, "engine.config.json"), JSON.stringify({ scenes: ["scenes"] }));
    mkdirSync(join(project, "content", "hdri"), { recursive: true });
    writeFileSync(join(project, "content", "hdri", "mine.hdr"), "not really one");
    writeFileSync(join(project, "scenes", "pond.json"), JSON.stringify({ format: 1, id: "pond", ground: { shape: "disc" }, look: { environment: { hdri: "content/hdri/mine.hdr" } } }));
    const before = new Set(readdirSync(base));
    const answer = exportIn(project, "scenes/pond.json");
    assert.equal(answer.ok, true, JSON.stringify(answer));
    const out = join(project, "exports", "pond");
    // the engine where the page looks for it, without the editor, the tests or the desktop app
    // (and its plugins: the engine builds scenes with them, plugins.js → packages/<id>)
    for (const f of ["api/index.js", "index.js", "scene/player.js", "scene/environment.js", "content/hdri/park.hdr", "plugins.js", "packages/fences/index.js"]) assert.ok(existsSync(join(out, "node_modules", "cat-engine", f)), f);
    for (const d of ["editor", "test", "desktop", "node_modules", "packages/catuix"]) assert.ok(!existsSync(join(out, "node_modules", "cat-engine", d)), `${d} left out`);
    const page = readFileSync(join(out, "index.html"), "utf8"), play = readFileSync(join(out, "play.js"), "utf8");
    assert.match(page, /"cat-engine":".\/node_modules\/cat-engine\/api\/index.js"/);
    assert.match(play, /from ".\/node_modules\/cat-engine\/index.js"/);
    assert.ok(!/\.\.\//.test(page + play), "no path out of the export");
    // its HDRI came along; nothing was written next to the project or above it
    assert.ok(existsSync(join(out, "content", "hdri", "mine.hdr")));
    assert.deepEqual(new Set(readdirSync(base)), before);
    assert.deepEqual(readdirSync(join(base, "a")), ["b"]);
    assert.deepEqual(readdirSync(join(base, "a", "b")), ["project"]);
  } finally { rmSync(base, { recursive: true, force: true }); }
});
