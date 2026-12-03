// The stairs on their own (no engine: a stand-in for its floors api): their layout up to the floor above, the landing
// on to it, the stairwell they leave open, their walking line and its loose ends, their checks.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import plugin, { stairsLayout, stairsRise, stairsSteps, stairwellsAt, paths, check, snapToFloor } from "../index.js";

// the floors api the engine hands over (plugin-api.js), as simply as a test needs: levels, rectangles of rooms
const inside = (o, x, z) => { let c = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const [xi, zi] = o[i], [xj, zj] = o[j]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const levelsOf = (j) => (j.levels?.length ? [...j.levels].sort((a, b) => a.y - b.y) : [{ id: "ground", y: 0 }]);
const levelOf = (j, id) => levelsOf(j).find((l) => l.id === id) || levelsOf(j)[0];
const levelY = (j, id) => (id == null ? 0 : levelOf(j, id).y ?? 0);
globalThis[Symbol.for("cat-engine.api")] = { floors: {
  levelsOf, levelOf, levelY, insidePolygon: inside,
  floorHeight: (j, id) => { const y = levelY(j, id), up = levelsOf(j).find((l) => l.y > y + 0.01); return up ? up.y - y : 2.6; },
  floorOutlines: (j, id) => Object.values(j.rooms || {}).filter((r) => (r.level ?? null) === (id === "g" ? null : id) || r.level === id).map(({ rect: [x, z, w, d] }) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d]]),
} };

const two = (upRect, st = {}) => ({
  levels: [{ id: "g", y: 0 }, { id: "u", y: 2.8 }],
  rooms: { down: { rect: [0, 0, 6, 5] }, up: { rect: upRect, level: "u" } },
  stairs: [{ at: [1, 0.5], length: 3, ...st }],
});

test("the plugin: it needs the walking network; its field, its hooks", () => {
  assert.equal(plugin.id, "stairs");
  assert.deepEqual(plugin.needs, ["walking"]);
  assert.deepEqual(Object.keys(plugin.fields), ["stairs"]);
  for (const k of ["build", "paths", "wells"]) assert.equal(typeof plugin[k], "function");
});

test("up to the floor above, step by step, in every shape", () => {
  for (const shape of ["straight", "L", "U", "spiral"]) {
    const json = two([0, 0, 6, 5], { shape, to: "u" }), st = json.stairs[0], L = stairsLayout(json, st);
    assert.equal(stairsRise(json, st), 2.8);
    assert.equal(stairsSteps(json, st), 16);
    const tops = [...L.treads, ...L.wedges].map((t) => t.top);
    assert.ok(Math.abs(Math.max(...tops) - 2.8) < 1e-9, shape);
    assert.ok(L.path.every((p, k) => !k || p[2] >= L.path[k - 1][2] - 1e-9), `${shape}: never down`);
  }
});

test("a landing on to the floor up there, when they end short of it", () => {
  const json = two([0, 4, 6, 1]), L = stairsLayout(json, json.stairs[0]);
  assert.ok(L.landing && L.landing.level === "u");
  assert.equal(stairsLayout(two([0, 3.5, 6, 1.5]), two([0, 3.5, 6, 1.5]).stairs[0]).landing, undefined);
});

test("the stairwell: open over the steps under a floor, none through the floor they stand on", () => {
  const json = two([0, 0, 6, 5], { steps: 14 });
  assert.equal(stairwellsAt(json, 2.8).length, 1);
  assert.deepEqual(stairwellsAt(json, 0), []);
  assert.equal(plugin.wells, stairwellsAt);
});

test("their walking line: up the middle, its two ends loose (the Walking network joins them); walk: false, none", () => {
  const json = two([0, 0, 6, 5]), p = paths(json), names = Object.keys(p.nodes);
  assert.ok(names.length >= 3 && names.every((n) => n.startsWith("stairs0_")));
  assert.equal(p.edges.length, names.length - 1);
  assert.deepEqual(p.ends.map((e) => e.n), [names[0], names.at(-1)]);
  assert.ok(p.ends.every((e) => e.skip("stairs0_2") && !e.skip("hall") && e.flat > 0));
  assert.deepEqual(paths(two([0, 0, 6, 5], { walk: false })).nodes, {});
});

test("their checks", () => {
  const said = [], h = { err: (path) => said.push(path), warn: () => {}, isNum: (v) => typeof v === "number" && isFinite(v), isPt: (p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === "number"), onLevel: (path, x) => { if (x.level != null && x.level !== "u") said.push(`${path}.level`); } };
  check([{ at: [0], steps: 0, shape: "zigzag", to: "attic", level: "cellar" }], two([0, 0, 1, 1]), h);
  assert.deepEqual(said, ["stairs[0].at", "stairs[0].steps", "stairs[0].shape", "stairs[0].to", "stairs[0].level"]);
});

test("their items: placed and turned, on a floor, in the Plan, not copied with a floor; moved, onto the floor's edge up there", () => {
  const it = plugin.fields.stairs.items;
  assert.deepEqual([it.kind, it.at, it.turn, it.level, it.plan, it.copy], ["stairs", true, true, true, true, false]);
  assert.equal(it.snap, snapToFloor);
  // the floor up there from z 4: stairs 3 m long with their foot at z 0.8 end at 3.8, 20 cm short: shifted on by 20 cm
  const json = two([0, 4, 6, 1], { to: "u" }), near = { ...json.stairs[0], at: [1, 0.8] };
  const d = snapToFloor(json, near);
  assert.ok(d && Math.abs(d[0]) < 1e-9 && Math.abs(d[1] - 0.2) < 1e-9, JSON.stringify(d));
  assert.equal(snapToFloor(json, { ...near, at: [1, 0] }), null);   // (a metre short: too far)
});
