// Roads: a line of points with rounded corners, as wide as it says at each point (a walkway that widens into a small
// road), built on the ground; its middle is a walking line, its ends join the nearest walking points.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./project.mjs";
import { resolveScene } from "../scene/data.js";
import { roadLine } from "../packages/roads/index.js";

const island = {
  format: 1, id: "roadsTest", ground: { shape: "disc", color: "#9BC48A", size: [20, 20] },
  paths: { nodes: { gate: [0, 0], bench: [10, 0.4], corner: [7.4, -0.4] }, edges: [] },   // (corner: by the street's right sidewalk, where it starts)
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
  // (the street: four lanes, "road1l0_0"…; its sidewalks' ends join the walkway's end and the bench, its car lanes don't)
  const street = (j) => Object.keys(d.nodes).filter((n) => n.startsWith(`road1l${j}_`));
  assert.equal([0, 1, 2, 3].filter((j) => street(j).length).length, 4);
  // (going north, its right sidewalk starts at x 7.4: it joins what people walk on there, the walkway or the corner)
  const out = (n) => d.edges.filter(([a, b]) => a === n || b === n).map(([a, b]) => (a === n ? b : a)).filter((m) => !m.startsWith("road1"));
  assert.ok(out(street(3)[0]).some((m) => m === "corner" || m.startsWith("road0_")));
  assert.ok(![1, 2].some((j) => out(street(j)[0]).includes("corner")));   // (a car's lane: not to a walking point)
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

test("a road goes up and down: it slopes from one point's height to the next, its walking line too", () => {
  const hill = { format: 1, id: "hill", roads: [{ kind: "road", points: [[0, 0, 0], [10, 0, 2], [20, 0, 0.5]] }] };
  const line = roadLine(hill.roads[0]);
  assert.ok(line.every((p, k) => !k || p.x >= line[k - 1].x));
  const top = Math.max(...line.map((p) => p.y));
  assert.ok(top > 1 && top <= 2);                                   // (the top: rounded, not a sharp crest)
  const nodes = Object.values(resolveScene(hill).nodes);
  assert.ok(nodes.some((n) => n[2] > 1));                            // (walking up it)
  const s = E.loadScene(hill), g = s.root.children.find((o) => o.userData.road === 0);
  const pos = g.children[0].geometry.attributes.position, ys = Array.from({ length: pos.count }, (_, k) => pos.getY(k));
  assert.ok(Math.max(...ys) > 1 && Math.min(...ys) < 0.1);
  s.dispose();
});
