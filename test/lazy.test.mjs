// The Characters plugin loaded only when it's needed (roadmap phase 18, Characters step 3): known from the start, its
// code downloaded when a scene has people (readyFor, open), when asked (loadPlugins, characters.js), never when it's off.
// Each case in a fresh Node (CAT_LAZY=1: test/three.mjs loads no plugin), as a page starts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sceneNeeds } from "../core/plugins.js";

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Runs a module's body in a fresh Node, as a page: → what it printed (JSON). */
function fresh(body) {
  const r = spawnSync(process.execPath, ["--import", "./test/three.mjs", "--input-type=module", "-e", body], { cwd: ENGINE, env: { ...process.env, CAT_LAZY: "1" }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim().split("\n").at(-1));
}

test("what a scene needs: people when it has someone, the cast's routes or tracks, a cast to show", () => {
  assert.deepEqual(sceneNeeds({ format: 1, parts: [] }), []);
  assert.deepEqual(sceneNeeds({ locals: [{ name: "a" }] }), ["people"]);
  assert.deepEqual(sceneNeeds({ steps: [{}] }), ["people"]);
  assert.deepEqual(sceneNeeds({ timeline: { tracks: [{ target: "cast:cat" }] } }), ["people"]);
  assert.deepEqual(sceneNeeds({ timeline: { tracks: [{ target: "part:door" }] } }), []);
  assert.deepEqual(sceneNeeds({}, { cast: 2 }), ["people"]);
  assert.deepEqual(sceneNeeds({}, { people: true }), ["people"]);
});

test("the engine's main entry: Characters known, not loaded; a scene without people doesn't load it", () => {
  const r = fresh(`
    const E = await import("./index.js");
    const P = await import("./core/plugins.js");
    const before = { known: P.knownPlugins().map((p) => p.id), people: !!P.service("people"), label: P.providerOf("people")?.label };
    await E.readyFor({ format: 1, parts: [] });
    console.log(JSON.stringify({ ...before, after: !!P.service("people"), buildCharacter: "buildCharacter" in E }));`);
  assert.deepEqual(r, { known: ["fences", "roads", "walking", "stairs", "setups", "character"], people: false, label: "Characters", after: false, buildCharacter: false });
});

test("a scene with people: readyFor loads the plugin; its service is there", () => {
  const r = fresh(`
    const E = await import("./index.js");
    const P = await import("./core/plugins.js");
    await E.readyFor({ format: 1, locals: [{ name: "Mo" }] });
    const p = P.pluginById("character");
    console.log(JSON.stringify({ people: typeof P.service("people")?.buildCharacter, later: !!p.later, once: await P.loadPlugin("character") === p }));`);
  assert.deepEqual(r, { people: "function", later: false, once: true });
});

test("off in this project: a scene with people doesn't load it (nobody drawn); asking says so", () => {
  const r = fresh(`
    const E = await import("./index.js");
    const P = await import("./core/plugins.js");
    E.setPluginsOn(["fences"]);
    await E.readyFor({ format: 1, locals: [{ name: "Mo" }] });
    console.log(JSON.stringify({ people: !!P.service("people"), later: !!P.pluginById("character").later, need: await E.needService("people") }));`);
  assert.deepEqual(r, { people: false, later: true, need: null });
});

test("characters.js: the plugin's functions, and the plugin loaded", () => {
  const r = fresh(`
    const C = await import("./characters.js");
    const P = await import("./core/plugins.js");
    console.log(JSON.stringify({ fns: ["buildCharacter", "poseFor", "applyPose", "makeRig", "HOLDS"].filter((k) => !(k in C)), wardrobe: typeof C.wardrobeKit, people: !!P.service("people") }));`);
  assert.deepEqual(r, { fns: [], wardrobe: "object", people: true });
});
