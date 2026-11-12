// Roofs: over any outline (flat, shed), hip and gable over a right-angled one (an L: two rectangles, the same pitch),
// auto over the top floor's outside walls; roof windows, dormers, chimneys at the roof's height.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { E } from "./project.mjs";
import { rectCover, roofPlan, roofHeightAt, offsetPolygon, rightAngled } from "../scene/roofs.js";
import { outsideOutline, polygonArea } from "../scene/data.js";

const L = [[0, 0], [6, 0], [6, 3], [3, 3], [3, 6], [0, 6]];
const house = (roofs) => ({
  format: 1, id: "ell",
  rooms: { ell: { label: "L", points: L, floor: "#D8B48A" } },
  walls: L.map((p, k) => ({ a: p, b: L[(k + 1) % L.length], kind: "ext" })),
  roofs,
});

test("an L is covered by its two biggest rectangles; outlines pushed out, right-angled or not", () => {
  const rc = rectCover(L).map((r) => r.join(",")).sort();
  assert.deepEqual(rc, ["0,0,3,6", "0,0,6,3"]);
  assert.ok(rightAngled(L) && !rightAngled([[0, 0], [4, 0], [2, 3]]));
  const out = offsetPolygon(L, 0.3);
  assert.ok(Math.abs(polygonArea(out) - (polygonArea(L) + 0.3 * 24 + 0.09 * 4)) < 0.6, `${polygonArea(out)}`);
});

test("auto: the top floor's outside walls; hip by default, the same pitch everywhere", () => {
  const json = house([{ auto: true, pitch: 30, windows: [{ at: [1.5, 1.5] }], dormers: [{ at: [4.5, 1.5] }], chimneys: [{ at: [1, 5] }] }]);
  assert.deepEqual(E.validateScene(json).filter((p) => !p.warn), []);
  assert.equal(polygonArea(outsideOutline(json)), 27);
  const plan = roofPlan(json, json.roofs[0]);
  assert.equal(plan.style, "hip");
  assert.equal(plan.parts.length, 2);
  // (in the middle of the 3 m wide arm: as high as half its width at 30°, with the overhang)
  const h = roofHeightAt(plan, 1.5, 4.5), want = Math.tan(Math.PI / 6) * (1.5 + 0.3);
  assert.ok(Math.abs(h - want) < 1e-6, `${h} vs ${want}`);
  assert.equal(roofHeightAt(plan, 5, 5), 0);   // (the bit cut out of the L)
  const s = E.loadScene(json);
  let g; s.root.traverse((o) => { if (o.userData.roof === 0) g = o; });
  const b = new THREE.Box3().setFromObject(g);
  assert.ok(b.max.y > 2.6 + want, "the chimney and the dormer stick up above it");
  s.dispose();
});

test("flat and shed over any outline; hip over a shape that isn't right-angled falls back to flat", () => {
  const tri = [[0, 0], [5, 0], [2, 4]];
  const shed = roofPlan(house([]), { points: tri, style: "shed", dir: 0, pitch: 10 });
  assert.ok(roofHeightAt(shed, 2, 3) > roofHeightAt(shed, 2, 0.5));   // (up the way it says: +z)
  assert.equal(roofPlan(house([]), { points: tri, style: "hip" }).style, "flat");
  const json = house([{ points: tri, style: "shed" }, { points: tri, style: "flat" }]);
  assert.deepEqual(E.validateScene(json).filter((p) => !p.warn), []);
  E.loadScene(json).dispose();
  const bad = E.validateScene(house([{ points: [[0, 0]], style: "dome", pitch: 90, chimneys: [{ at: 3 }] }]));
  for (const k of ["points", "style", "pitch", "chimneys[0].at"]) assert.ok(bad.some((p) => p.path === `roofs[0].${k}`), k);
});
