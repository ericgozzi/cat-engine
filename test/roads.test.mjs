// Roads: a line of points with rounded corners, as wide as it says at each point (a walkway that widens into a small
// road), built on the ground; its middle is a walking line, its ends join the nearest walking points.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./project.mjs";
import { roadLine, resolveScene } from "../scene/data.js";

const island = {
  format: 1, id: "roadsTest", ground: { shape: "disc", color: "#9BC48A", size: [20, 20] },
  paths: { nodes: { gate: [0, 0], bench: [10, 0.4] }, edges: [] },
  roads: [
    { kind: "walkway", points: [[0, 0.3], [5, 0], [10, 0]], widths: [1, 1, 3.2] },   // a walkway that widens into a road
    { kind: "street", points: [[10, 0], [10, 8]] },
  ],
};

test("a road's line: its ends where they are, its corner rounded, its width going from one to the next", () => {
  const line = roadLine(island.roads[0]);
  assert.ok(line.length > 3);
  assert.deepEqual([line[0].x, line[0].z], [0, 0.3]);
  assert.deepEqual([line.at(-1).x, line.at(-1).z], [10, 0]);
  assert.ok(!line.some((p) => p.x === 5 && p.z === 0));   // (the corner: cut round)
  assert.equal(line[0].w, 1);
  assert.equal(line.at(-1).w, 3.2);
  assert.ok(line.every((p, k) => !k || p.w >= line[k - 1].w - 1e-9));   // (wider bit by bit)
});

test("its middle is a walking line, joined at its ends to the points near them (and to the other road)", () => {
  const d = resolveScene(island);
  const mine = Object.keys(d.nodes).filter((n) => n.startsWith("road0_"));
  assert.ok(mine.length >= 3);
  const last = mine.at(-1), has = (a, b) => d.edges.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
  assert.ok(has("road0_0", "gate"));            // (its start, 30 cm from the gate)
  assert.ok(has(last, "bench") || has(last, "road1_0"));
  assert.ok(has("road1_0", "bench") || has("road1_0", last));
});

test("built: one group a road, a street with its kerbs; the file is checked", () => {
  assert.deepEqual(E.validateScene(island).filter((p) => !p.warn), []);
  const s = E.loadScene(island);
  const roads = s.root.children.filter((o) => o.userData.road !== undefined);
  assert.equal(roads.length, 2);
  assert.ok(roads[1].children.length > roads[0].children.length);   // (dashes and kerbs)
  s.dispose();
  const bad = E.validateScene({ ...island, roads: [{ kind: "motorway", points: [[0, 0]], widths: [1, 2] }] });
  for (const p of ["roads[0].points", "roads[0].kind", "roads[0].widths"]) assert.ok(bad.some((x) => x.path === p), p);
});
