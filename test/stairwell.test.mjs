// Stairs meeting the floor they go up to: a landing on to it, and a stairwell left open in it.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { E } from "./project.mjs";
import { stairsLayout, stairwellsAt, stairsToScene } from "../packages/stairs/index.js";

const two = (upRect, stairs) => ({
  format: 1, id: "wellTest",
  levels: [{ id: "g", label: "Ground", y: 0 }, { id: "u", label: "Up", y: 2.8 }],
  rooms: { down: { rect: [0, 0, 6, 5], floor: "#D8B48A" }, up: { rect: upRect, level: "u", floor: "#D8B48A" } },
  stairs: [{ at: [1, 0.5], length: 3, ...stairs }],
});

test("stairs ending short of the floor up there: a landing on to it", () => {
  const json = two([0, 4, 6, 1], {});   // (the floor up there from z 4: the top step ends at z 3.5)
  const L = stairsLayout(json, json.stairs[0]);
  assert.ok(L.landing, "a landing");
  const far = Math.max(...L.landing.pts.map((p) => p[1]));
  assert.ok(far >= 3.5 && far <= 3.65, `as far as the floor (${far})`);
  assert.equal(L.landing.top, 2.8);
  // the walking line ends on the floor
  const end = stairsToScene(json, json.stairs[0], L.path.at(-1));
  assert.ok(end[1] > 4, `onto the floor (${end[1]})`);
});

test("stairs ending at the floor's edge, or with no floor up there: no landing", () => {
  const json = two([0, 3.5, 6, 1.5], {});
  assert.equal(stairsLayout(json, json.stairs[0]).landing, undefined);
  const none = { format: 1, id: "x", rooms: { a: { rect: [0, 0, 4, 4] } }, stairs: [{ at: [1, 1], rise: 2.6 }] };
  assert.equal(stairsLayout(none, none.stairs[0]).landing, undefined);
});

test("a stairwell through the floor up there: the steps under it, not the top one", () => {
  const json = two([0, 0, 6, 5], { steps: 14 });
  const wells = stairwellsAt(json, 2.8);
  assert.equal(wells.length, 1);
  const zs = wells[0].map((p) => p[1]);
  assert.ok(Math.min(...zs) < 0.5 && Math.max(...zs) < 3.5 && Math.max(...zs) > 3.2);
  assert.deepEqual(stairwellsAt(json, 0), []);   // (none through the floor they stand on)
  // built: the floor up there leaves it open (a ray down through the well reaches the steps, not the floor)
  const s = E.loadScene(json);
  let floorUp;
  s.root.traverse((o) => { if (o.name === "floor:up") floorUp = o; });
  floorUp.geometry.computeBoundingBox();
  const pos = floorUp.geometry.attributes.position, cx = 3, cz = 2.5;   // (its numbers round its middle)
  const index = floorUp.geometry.index;
  let over = false;
  const n = index ? index.count : pos.count;
  for (let k = 0; k < n; k += 3) {
    const t = [0, 1, 2].map((q) => { const i = index ? index.getX(k + q) : k + q; return [pos.getX(i) + cx, pos.getZ(i) + cz]; });
    const [a, b, c] = t, p = [1, 1.8], sg = (u, v) => (p[0] - v[0]) * (u[1] - v[1]) - (u[0] - v[0]) * (p[1] - v[1]);
    const d1 = sg(a, b), d2 = sg(b, c), d3 = sg(c, a);
    if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) over = true;
  }
  assert.equal(over, false, "no floor over the stairs");
  s.dispose();
});

test("what stops lamps' light: invisible copies of the walls, slabs and roofs (no made-up ceilings), only lamps' shadows see", async () => {
  const { LID_LAYER } = await import("../scene/lighting.js");
  const json = {
    format: 1, id: "lidTest",
    rooms: { a: { rect: [0, 0, 4, 4] }, b: { rect: [4, 0, 4, 4], lid: false } },
    walls: [{ a: [0, 0], b: [8, 0], kind: "ext" }, { a: [4, 0], b: [4, 4], kind: "int", openings: [{ type: "door", from: 1, to: 2 }] }],
    roofs: [{ rect: [0, 0, 8, 4] }],
    lights: [{ name: "lamp", at: [2, 1.6, 2] }],
  };
  const s = E.loadScene(json);
  const blockers = s.root.getObjectByName("lightBlockers");
  assert.ok(blockers.children.length >= 5);
  assert.ok(blockers.children.every((m) => m.layers.mask === 1 << LID_LAYER && m.castShadow));
  assert.ok(!blockers.children.some((m) => m.name.startsWith("lid:")));   // (no ceilings of its own: only the roof over it)
  // no roof: nothing over the rooms (a lamp above lights them); only the walls and the floors
  const open = E.loadScene({ ...json, id: "noRoof", roofs: [] });
  const ob = open.root.getObjectByName("lightBlockers");
  ob.updateMatrixWorld(true);
  const top = Math.max(...ob.children.map((m) => new THREE.Box3().setFromObject(m).max.y));
  const roofed = Math.max(...blockers.children.map((m) => { blockers.updateMatrixWorld(true); return new THREE.Box3().setFromObject(m).max.y; }));
  assert.ok(ob.children.length < blockers.children.length);
  assert.ok(roofed > top, "the roof is the highest thing that stops the light");
  open.dispose();
  let lamp;
  s.root.traverse((o) => { if (o.isPointLight && o.name === "lamp") lamp = o; });
  assert.ok(lamp.castShadow && lamp.shadow.camera.layers.isEnabled(LID_LAYER) && lamp.shadow.camera.layers.isEnabled(0));
  s.dispose();
});

test("an invisible wall, roof or slab: not drawn, not clicked, still casting its shadows", () => {
  const json = { format: 1, id: "unseenTest", rooms: { a: { rect: [0, 0, 4, 4] } },
    walls: [{ a: [0, 0], b: [4, 0], kind: "ext", invisible: true }], roofs: [{ rect: [0, 0, 4, 4], invisible: true }], slabs: [{ rect: [5, 0, 2, 2], invisible: true }] };
  assert.deepEqual(E.validateScene(json).filter((p) => !p.warn), []);
  const s = E.loadScene(json), unseen = [];
  s.root.traverse((o) => { if (o.isMesh && o.userData.unseen) unseen.push(o); });
  assert.ok(unseen.length >= 3);
  assert.ok(unseen.every((m) => m.castShadow));
  const hits = [];
  unseen[0].raycast({ ray: null }, hits);
  assert.equal(hits.length, 0);
  s.dispose();
});
