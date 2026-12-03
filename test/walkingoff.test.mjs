// The walking network off (a project without the plugin; docs/plugins.md): no spots, places or routes; people stand
// where they are; Roads, which needs it, is off too; the files keep it all, and say so.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { setPluginsOn, isPluginOn } from "../core/plugins.js";
import { resolveScene, validateScene, walkGraph, walkRoute } from "../scene/data.js";
import { loadScene } from "../scene/build.js";
import { createWorld } from "../api/index.js";

const yard = {
  format: 1, id: "yard", ground: { w: 20, d: 20 },
  spots: { gate: { at: [0, 0], node: "a" }, bench: { at: [6, 0], node: "b" } },
  paths: { nodes: { a: [0, 0], b: [6, 0] }, edges: [["a", "b"]] },
  roads: [{ kind: "path", points: [[0, 2], [6, 2]] }],
  locals: [{ name: "pat", look: 1, at: [0, 0], steps: [{ stay: 2, spot: "gate" }, { stay: 2, spot: "bench" }] }],
};

test("on: spots, a route from one to the next, the road's lane in the network", () => {
  const d = resolveScene(yard);
  assert.ok(d.spots.bench && d.nodes.road0_0);
  assert.ok(walkRoute(yard.locals[0].steps, d).some((s) => s.via) || walkGraph(d.nodes, d.edges).route("a", "b").length === 2);
});

test("off: no spots or routes, Roads off with it; the scene still loads, its people stand; the file says so", async () => {
  try {
    setPluginsOn(["fences", "roads", "character", "scene-stats"]);   // (roads chosen, but what it needs isn't)
    assert.equal(isPluginOn("walking"), false);
    assert.equal(isPluginOn("roads"), false, "Roads needs the walking network");
    const d = resolveScene(yard);
    assert.deepEqual([d.spots, d.nodes, d.edges, d.places], [{}, {}, [], {}]);
    assert.equal(walkGraph(d.nodes, d.edges).route("a", "b", { strict: true }), null);
    assert.equal(walkRoute(yard.locals[0].steps, d), yard.locals[0].steps);
    const p = validateScene(yard);
    assert.deepEqual(p.filter((x) => !x.warn), [], "nothing wrong: kept, not shown");
    for (const k of ["spots", "paths", "roads"]) assert.ok(p.some((x) => x.path === k && x.warn), `${k}: said`);
    assert.ok(p.some((x) => x.path === "locals" && /stand where they are/.test(x.message)));
    const s = loadScene(yard);
    assert.equal(s.root.children.filter((o) => o.userData.road !== undefined).length, 0);
    s.dispose();
    const world = createWorld(yard);
    assert.deepEqual(world.names().spots, []);
    assert.throws(() => world.pointOf("bench"), /needs? the Walking network plugin/);   // (no such spot: said why)
    world.dispose();
  } finally { setPluginsOn(null); }
});

test("off: Stairs, which needs it too, off; stairs in a file stay there, not built, the floor over them whole", () => {
  const house = {
    format: 1, id: "house", levels: [{ id: "g", y: 0 }, { id: "u", y: 2.8 }],
    rooms: { down: { rect: [0, 0, 6, 5] }, up: { rect: [0, 0, 6, 5], level: "u" } },
    stairs: [{ at: [1, 0.5], length: 3, to: "u" }],
  };
  const stairsIn = (s) => { let n = 0; s.root.traverse((o) => { if (o.userData.owned?.kind === "stairs") n++; }); return n; };
  const on = loadScene(house);
  assert.equal(stairsIn(on), 1);
  assert.ok(resolveScene(house).nodes.stairs0_0, "their line in the walking network");
  on.dispose();
  try {
    setPluginsOn(["fences", "roads", "stairs", "character", "scene-stats"]);
    assert.equal(isPluginOn("stairs"), false, "Stairs needs the walking network");
    const p = validateScene(house);
    assert.deepEqual(p.filter((x) => !x.warn), []);
    assert.ok(p.some((x) => x.path === "stairs" && x.warn), "stairs: said");
    const off = loadScene(house);
    assert.equal(stairsIn(off), 0);
    off.dispose();
  } finally { setPluginsOn(null); }
});
