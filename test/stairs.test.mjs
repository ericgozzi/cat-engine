// Stairs: straight, L and U with a landing, spiral round a pole; up step by step to the floor above; a walking line up
// their middle joined to both floors; railings on their sides.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./project.mjs";
import { resolveScene, walkGraph } from "../scene/data.js";
import { stairsLayout } from "../packages/stairs/index.js";

const house = (stairs) => ({
  format: 1, id: "twoFloors",
  levels: [{ id: "ground", y: 0 }, { id: "up", y: 2.8 }],
  rooms: { hall: { label: "Hall", rect: [0, 0, 8, 8], floor: "#D8B48A" }, landing: { label: "Up", rect: [0, 0, 8, 8], floor: "#D8B48A", level: "up" } },
  paths: { nodes: { hall: [4, -1.2, 0], upstairs: [4, 3.9, 2.8], upL: [2.35, 3.95, 2.8], upU: [2.95, 0.3, 2.8], upS: [-0.4, -1.5, 2.8] }, edges: [] },
  stairs: [stairs],
});

for (const [shape, extra] of [["straight", {}], ["L", { length: 2, length2: 1.5, side: "left" }], ["U", { length: 2, length2: 2 }], ["spiral", { width: 0.8 }]]) {
  test(`${shape} stairs: up step by step, all the way to the floor above`, () => {
    const st = { at: [4, 0], to: "up", shape, ...extra }, json = house(st);
    assert.deepEqual(E.validateScene(json).filter((p) => !p.warn), []);
    const L = stairsLayout(json, st), tops = [...L.treads, ...L.wedges].map((t) => t.top);
    assert.ok(Math.abs(Math.max(...tops) - 2.8) < 1e-6, `as high as the floor above: ${Math.max(...tops)}`);
    const sorted = [...tops].sort((a, b) => a - b);
    assert.ok(sorted.every((t, k) => !k || t - sorted[k - 1] < 0.25), "no step higher than 25 cm");
    // (the path: up all the way, never down)
    assert.ok(L.path.every((p, k) => !k || p[2] >= L.path[k - 1][2] - 1e-9));
    assert.equal(L.path[0][2], 0); assert.ok(Math.abs(L.path.at(-1)[2] - 2.8) < 1e-6);
    if (shape === "L" || shape === "U") assert.ok(L.treads.some((t) => Math.abs(t.top - L.treads[0].top) > 0 && t.x1 - t.x0 >= 0.9 - 1e-9 && t.z1 - t.z0 >= 0.9 - 1e-9), "a landing");
    if (shape === "spiral") assert.ok(L.pole && L.wedges.length > 10);
    const s = E.loadScene(json);
    let g; s.root.traverse((o) => { if (o.userData.owned?.kind === "stairs" && o.userData.owned.i === 0) g = o; });
    assert.ok(g.children.some((c) => c.geometry?.type === "CylinderGeometry"), "its railings");
    s.dispose();
  });
}

test("their walking line: from the floor at their foot up to the floor above, joined to both", () => {
  const json = house({ at: [4, 0], to: "up" }), d = resolveScene(json);
  const mine = Object.keys(d.nodes).filter((n) => n.startsWith("stairs0_"));
  assert.ok(mine.length >= 3);
  const g = walkGraph(d.nodes, d.edges);
  const way = g.route("hall", "upstairs", { strict: true });
  assert.ok(way && way.some((n) => n.startsWith("stairs0_")), "up the stairs");
  // walk: false: none
  assert.ok(!Object.keys(resolveScene(house({ at: [4, 0], to: "up", walk: false })).nodes).some((n) => n.startsWith("stairs")));
  // railing: none
  const s = E.loadScene(house({ at: [4, 0], to: "up", railing: "none" }));
  let st; s.root.traverse((o) => { if (o.userData.owned?.kind === "stairs" && o.userData.owned.i === 0) st = o; });
  assert.ok(!st.children.some((c) => c.geometry?.type === "CylinderGeometry"));
  s.dispose();
  const bad = E.validateScene(house({ at: [4, 0], shape: "zigzag", side: "up", railing: "sometimes" }));
  for (const k of ["shape", "side", "railing"]) assert.ok(bad.some((p) => p.path === `stairs[0].${k}`), k);
});
