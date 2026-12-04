// Which plugins a project uses (docs/plugins.md; roadmap phase 18, step 3): engine.config.json "plugins", the core's
// on and off (an off plugin's fields kept, said, not built), and the editor's request that writes the choice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setPluginsOn, isPluginOn, pluginList, knownPlugins, fieldOwner, knownOwner, ownedKinds } from "../core/plugins.js";
import { validateScene } from "../scene/data.js";
import { loadScene } from "../scene/build.js";

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const garden = { format: 1, id: "garden", ground: { w: 10, d: 10 }, fences: [{ kind: "hedge", points: [[-2, 0], [2, 0]] }] };
const hedges = (s) => s.root.children.filter((o) => o.userData.fence !== undefined).length;

test("a plugin off: known, not asked; its fields said and kept, not built", () => {
  try {
    setPluginsOn(["somebody-else"]);
    assert.equal(isPluginOn("fences"), false);
    assert.deepEqual(pluginList().map((p) => p.id), []);
    assert.deepEqual(knownPlugins().map((p) => p.id), ["fences", "roads", "walking", "stairs", "setups", "character"]);
    assert.equal(fieldOwner("fences"), null);
    assert.equal(knownOwner("fences").id, "fences");
    assert.deepEqual(ownedKinds(), []);
    const w = validateScene(garden).filter((p) => p.path === "fences");
    assert.equal(w.length, 1);
    assert.equal(w[0].warn, true);
    assert.match(w[0].message, /needs the Fences plugin, off in this project/);
    assert.equal(hedges(loadScene(garden)), 0, "not built");
    assert.deepEqual(validateScene({ ...garden, fences: "nonsense" }).filter((p) => !p.warn && p.path.startsWith("fences")), [], "(nor checked)");
    setPluginsOn(null);
    assert.equal(isPluginOn("fences"), true);
    assert.deepEqual(validateScene(garden).filter((p) => p.path === "fences"), []);
    assert.equal(hedges(loadScene(garden)), 1);
    setPluginsOn(["fences"]);
    assert.equal(hedges(loadScene(garden)), 1);
  } finally { setPluginsOn(null); }
});

// the editor's request, in a process of its own (the API takes its project when it's loaded)
function ask(project, body) {
  const code = `
    import { Readable } from "node:stream";
    const { handle, CONFIG } = await import(${JSON.stringify(pathToFileURL(join(ENGINE, "workshops", "api.mjs")).href)});
    const before = CONFIG.plugins;
    const req = Readable.from([JSON.stringify(${JSON.stringify(body)})]);
    Object.assign(req, { url: "/__plugins", method: "POST", headers: { "content-type": "application/json" } });
    let out = "";
    const res = { writeHead(c) { out += c + " "; }, setHeader() {}, write(x) { out += x; }, end(x = "") { out += x; console.log("ANSWER " + JSON.stringify({ before, out, after: CONFIG.plugins })); process.exit(0); } };
    await handle(req, res);`;
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd: project, env: { ...process.env, ENGINE_PROJECT: project }, encoding: "utf8", timeout: 60000 });
  const line = run.stdout.split("\n").find((l) => l.startsWith("ANSWER "));
  assert.ok(line, `no answer: ${run.stderr}`);
  return JSON.parse(line.slice(7));
}

test("/__plugins writes the choice in the project's engine.config.json, its other settings kept", () => {
  const project = mkdtempSync(join(tmpdir(), "cat-plugins-"));
  try {
    mkdirSync(join(project, "scenes"));
    writeFileSync(join(project, "engine.config.json"), JSON.stringify({ scenes: ["scenes"], cast: [{ id: "a", label: "A" }] }));
    const cfg = () => JSON.parse(readFileSync(join(project, "engine.config.json"), "utf8"));
    let r = ask(project, { plugins: ["scene-stats"] });
    assert.equal(r.before, null);
    assert.match(r.out, /^200 /);
    assert.deepEqual(r.after, ["scene-stats"]);
    assert.deepEqual(cfg(), { scenes: ["scenes"], cast: [{ id: "a", label: "A" }], plugins: ["scene-stats"] });
    r = ask(project, { plugins: null });
    assert.deepEqual(r.before, ["scene-stats"], "(read from the file when it loads)");
    assert.equal(r.after, null);
    assert.ok(!("plugins" in cfg()), "all of them: the setting taken out");
    r = ask(project, { plugins: ["Not An Id"] });
    assert.match(r.out, /^400 .*a list of ids/);
    assert.ok(!("plugins" in cfg()), "(a bad one changes nothing)");
  } finally { rmSync(project, { recursive: true, force: true }); }
});

test("Characters off: people stay in the file, not drawn; the scene says so; world.character needs the plugin", async () => {
  const park = JSON.parse(readFileSync(join(ENGINE, "content", "islands", "park.json"), "utf8"));
  const drawn = (s) => { let n = 0; s.root.traverse((o) => { if (o.userData.character !== undefined) n++; }); return n; };
  const { createWorld } = await import("../api/index.js");
  try {
    assert.ok(park.locals?.length, "(the park has people living in it)");
    const on = drawn(loadScene(park));
    assert.ok(on > 0, "on: they're drawn");
    setPluginsOn(["fences"]);
    assert.equal(drawn(loadScene(park)), 0, "off: nobody drawn");
    const said = validateScene(park).filter((p) => /Characters plugin, off in this project/.test(p.message));
    assert.equal(said.length, 1);
    assert.equal(said[0].warn, true);
    assert.equal(park.locals.length > 0, true, "(kept)");
    const world = createWorld(park);
    assert.throws(() => world.character("cat"), /world.character: needs the Characters plugin, off in this project/);
    world.tick(0.1);   // (a world without people still goes on)
    world.dispose();
  } finally { setPluginsOn(null); }
  assert.ok(drawn(loadScene(park)) > 0, "on again: drawn");
});
