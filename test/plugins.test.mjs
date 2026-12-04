// The core and its plugins (docs/roadmap.md phase 18; core/plugins.js, docs/plugins.md): the contract, and its rules
// held: the core never imports a plugin, a plugin imports nothing of the engine, a field is one plugin's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve, dirname, sep } from "node:path";
import * as THREE from "three";
import { definePlugin, registerPlugin, pluginById, fieldOwner, usesPlugin, pluginList } from "../core/plugins.js";
import { BUILTIN } from "../plugins.js";
import { loadScene } from "../scene/build.js";
import { validateScene } from "../scene/data.js";

const ENGINE = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const files = (dir, out = []) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (f === "node_modules" || f.startsWith(".")) continue;
    if (statSync(p).isDirectory()) files(p, out); else if (/\.(m?js|vue)$/.test(f)) out.push(p);
  }
  return out;
};
const imports = (file) => [...readFileSync(file, "utf8").matchAll(/^\s*(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|^\s*import\s+["']([^"']+)["']/gm)].map((m) => m[1] || m[2]);

test("the engine comes with its plugins registered: fences, roads, walking, stairs, setups, characters", () => {
  assert.deepEqual(BUILTIN.map((p) => p.id), ["fences", "roads", "walking", "stairs", "setups", "character"]);
  assert.equal(pluginById("fences"), BUILTIN[0]);
  assert.equal(fieldOwner("fences"), BUILTIN[0]);
  assert.equal(fieldOwner("walls"), null);   // (the core's still)
  assert.ok(usesPlugin({ fences: [] }, BUILTIN[0]));
  assert.ok(!usesPlugin({ walls: [] }, BUILTIN[0]));
});

// (a plugin: a package whose package.json says catEngine: { engine, editor? })
const pluginDirs = () => readdirSync(join(ENGINE, "packages")).filter((d) => { try { return !!JSON.parse(readFileSync(join(ENGINE, "packages", d, "package.json"), "utf8")).catEngine; } catch { return false; } });

test("a plugin's engine part imports only three.js (and its own files); its frontend only vue, catuix, three.js and the editor's api; its tests node's too", () => {
  const dirs = pluginDirs();
  assert.ok(dirs.includes("fences"));
  assert.ok(!dirs.includes("catuix") && !dirs.includes("editor-api"), "(the design system and the editor's api: packages, not plugins)");
  for (const pkg of dirs) for (const f of files(join(ENGINE, "packages", pkg))) {
    const front = /[\\/]editor[\\/]/.test(f);
    const own = (s) => /^\.\.?\//.test(s) && resolve(dirname(f), s).startsWith(join(ENGINE, "packages", pkg) + sep);   // (its own package's files: its engine part too)
    const three = (s) => /^three(\/addons\/.*)?$/.test(s);
    const tests = /[\\/]test[\\/]/.test(f);   // (its own tests: node's too)
    const bad = imports(f).filter((s) => !(tests && /^node:/.test(s)) && (front ?!(/^(vue|catuix|@cat-engine\/editor-api)$/.test(s) || three(s) || own(s)) : !(three(s) || own(s))));   // (an engine part: three.js, its own files)
    assert.deepEqual(bad, [], `${pkg}: ${f} imports`);
  }
});

test("the core and the editor never import a plugin (only plugins.js names them; the editor finds their frontends)", () => {
  assert.ok(imports(join(ENGINE, "scene", "build.js")).includes("../plugins.js"), "(the scan sees imports)");
  // (engine.js: the engine's public api says the Character plugin's functions, as before, till the editor's step)
  const allowed = new Set([join(ENGINE, "plugins.js"), join(ENGINE, "engine.js")]);
  for (const dir of ["core", "scene", "api", join("editor", "src")]) {
    for (const f of files(join(ENGINE, dir))) {
      if (allowed.has(f)) continue;
      const bad = imports(f).filter((s) => /packages\//.test(s) || /(^|\/)fences\.js$/.test(s));
      assert.deepEqual(bad, [], `${f} imports a plugin`);
    }
  }
});

test("definePlugin checks a plugin; registerPlugin keeps a field to one plugin", () => {
  assert.throws(() => definePlugin({ id: "Bad Id" }), /needs an id/);
  assert.throws(() => definePlugin({ id: "x", fields: { y: {} } }), /needs check/);
  assert.throws(() => definePlugin({ id: "x", build: 3 }), /build should be a function/);
  assert.throws(() => registerPlugin(definePlugin({ id: "fences" })), /there's a plugin "fences" already/);
  assert.throws(() => registerPlugin(definePlugin({ id: "more-fences", fields: { fences: { check() {} } } })), /the field "fences" is fences's/);
  assert.equal(registerPlugin(BUILTIN[0]), BUILTIN[0]);   // (again: nothing)
});

test("a plugin of one's own: its field is a scene setting, its checks run, its build gets the api", () => {
  let got = null;
  const flags = registerPlugin(definePlugin({
    id: "test-flags",
    fields: { flags: { check(v, json, { err }) { if (!Array.isArray(v)) err("flags", "a list of [x, z]"); } } },
    build(root, json, api) {
      got = api;
      for (const [x, z] of json.flags) { const pole = new THREE.Group(); pole.name = "flag"; pole.position.set(x, api.groundAt(x, z) ?? api.floorY(), z); root.add(pole); }
      const door = { name: "flagdoor", kind: "gate", at: new THREE.Vector3(), auto: false, rest: 0, cur: 0, want: 0, apply() {} };
      return { doors: [door], tickDoors() { door.ticked = true; } };
    },
  }));
  assert.ok(pluginList().includes(flags));
  const scene = { format: 1, id: "flags", ground: { w: 6, d: 6 }, flags: [[1, 1], [-1, 2]] };
  assert.deepEqual(validateScene(scene).filter((p) => p.path === "flags"), []);
  assert.deepEqual(validateScene({ ...scene, flags: 3 }).filter((p) => p.path === "flags").map((p) => p.message), ["a list of [x, z]"]);
  const s = loadScene(scene);
  assert.equal(s.root.children.filter((c) => c.name === "flag").length, 2);
  assert.deepEqual(Object.keys(got).sort(), ["THREE", "floorY", "groundAt", "kit", "own", "place"]);
  assert.deepEqual(Object.keys(got.kit).sort(), ["box", "floorTexture", "mat", "material", "railingAlong"]);
  assert.ok(Object.isFrozen(got), "the api can't be changed by a plugin");
  assert.ok(s.doors.some((d) => d.name === "flagdoor"), "its doors are the scene's");
  s.tickDoors(0.1);
  assert.equal(s.doors.find((d) => d.name === "flagdoor").ticked, true);
  // a file without its field: its build isn't called
  got = null;
  loadScene({ format: 1, id: "none", ground: { w: 4, d: 4 } });
  assert.equal(got, null);
});

test("a plugin's package could be a repository of its own: nothing in it reaches out of its folder; it names its peers", () => {
  for (const pkg of pluginDirs()) {
    const dir = join(ENGINE, "packages", pkg), meta = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    assert.match(meta.name, /^@cat-engine\//, `${pkg}: its npm name`);
    for (const f of [...files(dir), ...readdirSync(dir).filter((x) => x.endsWith(".md")).map((x) => join(dir, x))]) {
      const text = readFileSync(f, "utf8");
      for (const m of text.matchAll(/["'(]((?:\.\.\/)+[^"')\s]*)/g)) assert.ok(resolve(dirname(f), m[1]).startsWith(dir + sep), `${pkg}: ${f} reaches out: ${m[1]}`);
    }
    const uses = new Set(files(dir).flatMap(imports).filter((s) => !/^(\.|node:)/.test(s)).map((s) => (s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0])));
    for (const u of uses) assert.ok(meta.peerDependencies?.[u] || meta.dependencies?.[u], `${pkg}: uses ${u}: a peer dependency`);
  }
});

test("a plugin can need others: off with them; the graph from the core down; package and engine part say the same", async () => {
  const { setPluginsOn, isPluginOn, pluginGraph, knownPlugins } = await import("../core/plugins.js");
  const base = registerPlugin(definePlugin({ id: "test-base", fields: { testBase: { check() {} } } }));
  const top = registerPlugin(definePlugin({ id: "test-top", needs: ["test-base"], fields: { testTop: { check() {} } } }));
  assert.throws(() => definePlugin({ id: "x", needs: ["x"] }), /needs should be/);
  assert.ok(isPluginOn("test-top"));
  setPluginsOn(["test-top"]);                         // (its need not chosen: off too)
  assert.ok(!isPluginOn("test-top") && !isPluginOn("test-base"));
  setPluginsOn(["test-top", "test-base"]);
  assert.ok(isPluginOn("test-top"));
  setPluginsOn(null);
  const g = pluginGraph(), at = (id) => g.nodes.find((n) => n.id === id);
  assert.equal(at("test-base").depth, 1);
  assert.equal(at("test-top").depth, 2);
  assert.deepEqual(g.problems, []);
  assert.ok(top && base);
  // (each package's catEngine.needs is its engine part's needs)
  for (const pkg of pluginDirs()) {
    const meta = JSON.parse(readFileSync(join(ENGINE, "packages", pkg, "package.json"), "utf8")).catEngine;
    const p = knownPlugins().find((x) => x.id === pkg);
    if (p) assert.deepEqual([...(p.needs || [])].sort(), [...(meta.needs || [])].sort(), `${pkg}: needs`);
    for (const n of meta.needs || []) assert.ok(pluginDirs().includes(n), `${pkg} needs ${n}: a plugin there is`);
  }
});
