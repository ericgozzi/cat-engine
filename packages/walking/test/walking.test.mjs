// The walking network on its own (no engine): spots, places, points and lines from the scene and its placed things,
// what other plugins add and their loose ends joined, routes from spot to spot, its checks.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import plugin, { resolve, walkGraph, walkRoute, splitStays } from "../index.js";

const placer = (item) => { const t = item.turn || 0, c = Math.cos(t), s = Math.sin(t); return { turn: t, lift: item.y || 0, at: (x, z) => [item.x + x * c + z * s, item.z - x * s + z * c] }; };
const api = (extra = []) => ({ placer, paths: () => extra });

const scene = {
  spots: { door: { at: [0, 0], node: "a" }, sofa: { at: [4, 0], node: "b", pose: "sit" } },
  paths: { nodes: { a: [0, 0], b: [4, 0], c: [8, 0] }, edges: [["a", "b"]] },
  places: { cup: [1, 0.9, 2] },
  layout: [{ asset: "chair", x: 10, z: 0, turn: Math.PI / 2, spots: { chair: { at: [0, 1] } }, places: { seat: [0, 0.4, 0] } }],
};

test("the plugin: its fields, its look at the whole scene, its service", () => {
  assert.equal(plugin.id, "walking");
  assert.deepEqual(Object.keys(plugin.fields), ["paths", "spots", "places"]);
  assert.equal(typeof plugin.check, "function");
  assert.deepEqual(Object.keys(plugin.provides.walking).sort(), ["USES", "resolve", "splitStays", "stayGaps", "walkGraph", "walkRoute"]);
});

test("spots and places from the scene and from what's placed (moved and turned with it)", () => {
  const d = resolve(scene, api());
  assert.equal(d.spots.sofa.pose, "sit");
  assert.ok(Math.abs(d.spots.chair.x - 11) < 1e-9 && Math.abs(d.spots.chair.z) < 1e-9);   // ([0, 1] turned a quarter round, at x 10)
  assert.deepEqual([d.places.cup.x, d.places.cup.y, d.places.cup.z], [1, 0.9, 2]);
  assert.equal(d.places.seat.x, 10);
});

test("what the others add: their lines in, their loose ends joined to what's near (for who can go there)", () => {
  const lane = { nodes: { l0: [8.5, 0], l1: [20, 0] }, edges: [["l0", "l1", { use: ["drive"] }]], uses: { l0: ["drive"], l1: ["drive"] }, ends: [{ n: "l0", skip: (n) => n.startsWith("l") }] };
  const path = { nodes: { p0: [8.6, 0.3], p1: [12, 0] }, edges: [["p0", "p1"]], ends: [{ n: "p0", skip: (n) => n.startsWith("p") }] };
  const d = resolve(scene, api([lane, path]));
  const has = (a, b) => d.edges.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
  assert.ok(has("p0", "c"), "a path's end: to the walking point by it");
  assert.ok(!has("l0", "c"), "a car's lane: not to a walking point");
  assert.deepEqual(d.ends.map((e) => e.n), ["l0", "p0"]);
});

test("routes: from spot to spot along the network; none where it doesn't go", () => {
  const d = resolve(scene, api());
  const g = walkGraph(d.nodes, d.edges);
  assert.deepEqual(g.route("a", "b"), ["a", "b"]);
  assert.equal(g.route("a", "c", { strict: true }), null);
  assert.equal(g.nearest(3.9, 0.2), "b");
  const steps = walkRoute([{ stay: 1, spot: "door" }, { stay: 1, spot: "sofa" }], d);
  assert.ok(steps.some((s) => s.via));
  const split = splitStays([{ stay: 2, at: [5, 5], act: "sip" }], {});
  assert.deepEqual(split.list, [{ stay: 2, act: "sip", spot: "sip" }]);
});

test("its checks: an edge's meta, a spot's node, a point called as a place", () => {
  const out = [];
  const h = { err: (path, message) => out.push({ path, message }), warn: (path, message) => out.push({ path, message, warn: true }), isNum: Number.isFinite };
  plugin.fields.paths.check({ edges: [["a", "b", { use: ["fly"] }]] }, {}, h);
  const bad = { ...scene, spots: { x: { at: [0, 0], node: "nowhere" } }, places: { a: [0, 0] } };
  plugin.check(bad, { ...h, data: resolve(bad, api()) });
  for (const p of ["paths.edges[0].use", "spots.x.node", "paths.nodes.a"]) assert.ok(out.some((x) => x.path === p), p);
});
