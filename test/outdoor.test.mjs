// Structure and outdoors: columns and beams up to the floor above, a terrace with steps and a railing, a pool, a garden
// bed with plants; the ground flattened under what's built on it, easing back into the hills.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { E } from "./project.mjs";
import { groundOf, distanceTo } from "../scene/outdoor.js";
import { groundHeight } from "../scene/ground.js";

// a hill: 1 m everywhere (h at every grid point round here)
const hill = () => { const h = {}; for (let i = -40; i <= 80; i++) for (let j = -40; j <= 80; j++) h[`${i},${j}`] = 1; return { step: 0.25, h }; };
const yard = (more = {}) => ({
  format: 1, id: "yard", ground: { shape: "square", size: [30, 30], relief: hill() },
  rooms: { hut: { label: "Hut", rect: [0, 0, 4, 3], floor: "#D8B48A" } },
  walls: [{ a: [0, 0], b: [4, 0], kind: "ext" }],
  columns: [{ at: [6, 1] }, { at: [8, 1], shape: "square", size: 0.4, h: 2 }],
  beams: [{ a: [6, 1], b: [8, 1] }],
  terraces: [{ points: [[0, 5], [4, 5], [4, 8], [0, 8]], height: 0.6, steps: 2 }],
  pools: [{ points: [[8, 5], [12, 5], [12, 8], [8, 8]] }],
  beds: [{ points: [[0, 10], [3, 10], [3, 11], [0, 11]] }],
  ...more,
});

test("the ground flattens under what's built (the hut, the terrace, the pool, the bed), easing back into the hill", () => {
  const json = yard(), G = groundOf(json);
  assert.equal(groundHeight(json.ground, 2, 1.5), 1);   // (as drawn: the hill)
  assert.equal(groundHeight(G, 2, 1.5), 0);              // (under the hut: its floor)
  assert.equal(groundHeight(G, 10, 6), 0);               // (the pool)
  const near = groundHeight(G, 2, -1.2), far = groundHeight(G, 2, -5);   // (0.8 m off the hut's flat, and well away)
  assert.ok(near > 0 && near < 1, `easing: ${near}`);
  assert.equal(far, 1);
  assert.equal(groundOf(yard({ ground: { ...json.ground, flatten: false } })).flats, undefined);
  assert.equal(distanceTo([[0, 0], [1, 0], [1, 1], [0, 1]], 2, 0.5), 1);
});

test("columns, beams, the terrace (steps, railing), the pool, the bed: built, the file checked", () => {
  const json = yard();
  assert.deepEqual(E.validateScene(json).filter((p) => !p.warn), []);
  const s = E.loadScene(json);
  const of = (kind) => s.root.children.filter((o) => o.userData.arch?.kind === kind);
  assert.equal(of("column").length, 2);
  const col = new THREE.Box3().setFromObject(of("column")[0]);
  assert.ok(Math.abs(col.max.y - 2.6) < 1e-6, `a column up to the floor above: ${col.max.y}`);
  const beam = new THREE.Box3().setFromObject(of("beam")[0]);
  assert.ok(Math.abs(beam.max.y - 2.6) < 1e-6);
  const terrace = of("terrace")[0];
  assert.ok(terrace.children.some((c) => c.isInstancedMesh), "its railing");
  assert.ok(terrace.children.some((c) => c.isGroup && c.children.length >= 2), "its steps");
  assert.equal(of("pool").length, 1);
  assert.ok(of("bed")[0].children.length > 4, "its plants");
  s.dispose();
  const bad = E.validateScene(yard({ columns: [{ at: 3, shape: "oval" }], pools: [{ points: [[0, 0]] }] }));
  for (const p of ["columns[0].at", "columns[0].shape", "pools[0].points"]) assert.ok(bad.some((x) => x.path === p), p);
});
