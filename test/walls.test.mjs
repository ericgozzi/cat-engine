// Walls, each one whole and cut by a plane of its own: how it's shown (auto, full, cutaway, cut), lowering when it
// stands between the camera and what's looked at, the viewer's walls up / cutaway / down, its cap on the cut.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { E } from "./project.mjs";

// a room 4 × 3 m: its south wall (z 3) outside, round clockwise; inside walls across it, each shown its own way
const house = {
  format: 1, id: "wallsTest",
  rooms: { hall: { label: "Hall", rect: [0, 0, 4, 3], floor: "#D8B48A" } },
  walls: [
    { a: [4, 3], b: [0, 3], kind: "ext", openings: [{ from: 1, to: 2, type: "door" }] },   // 0: auto (outside)
    { a: [0, 0], b: [4, 0], kind: "ext" },                                                   // 1: auto (outside, the far side)
    { a: [0, 2], b: [4, 2], kind: "int" },                                                   // 2: auto (inside: cut)
    { a: [0, 2.5], b: [4, 2.5], kind: "int", show: "cutaway", cutH: 0.9 },                    // 3: cutaway
    { a: [0, 1], b: [4, 1], kind: "int", show: "full" },                                     // 4: full
    { a: [1, 0], b: [1, 3], kind: "int", show: "cut", cutH: 0.5 },                            // 5: cut
  ],
};
// where wall i is cut now (the top of what's drawn), or null: not cut
function cutOf(s, i) {
  const g = s.root.children.find((o) => o.userData.wall === i);
  const m = g.children.find((c) => c.isMesh && [].concat(c.material)[0].clippingPlanes);
  const k = [].concat(m.material)[0].clippingPlanes[0].constant;
  return k > 1e5 ? null : Math.round(k * 100) / 100;
}
const FROM_SOUTH = new THREE.Vector3(0, -0.7, -0.7).normalize();   // (the camera south of it, looking north and down)

test("a camera from the south: the walls in the way lower to their cut, the rest as they say", () => {
  assert.deepEqual(E.validateScene(house).filter((p) => !p.warn), []);
  const s = E.loadScene(house);
  s.faceCamera(FROM_SOUTH, 1, new THREE.Vector3(2, 0, 0.5));   // (looking at the north of the room)
  assert.equal(cutOf(s, 0), 0.28);   // outside, in the way: down to the rim
  assert.equal(cutOf(s, 1), null);   // outside, behind: up
  assert.equal(cutOf(s, 2), 1.15);   // inside, auto: always cut
  assert.equal(cutOf(s, 3), 0.9);    // cutaway, in the way: at its own cut
  assert.equal(cutOf(s, 4), null);   // full: up, even in the way
  assert.equal(cutOf(s, 5), 0.5);    // cut: always
  // looking at the south of the room instead: the cutaway one isn't in the way any more
  s.faceCamera(FROM_SOUTH, 1, new THREE.Vector3(2, 0, 2.8));
  assert.equal(cutOf(s, 3), null);
  s.dispose();
});

test("the viewer's walls: all up, all cut, each as it says", () => {
  const s = E.loadScene(house);
  s.showWalls("up");
  s.faceCamera(FROM_SOUTH, 1);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => cutOf(s, i)), [null, null, null, null, null, null]);
  s.showWalls("down");
  s.faceCamera(FROM_SOUTH, 1);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => cutOf(s, i)), [0.28, 0.28, 1.15, 0.9, 1.15, 0.5]);
  s.showWalls("cutaway");
  s.faceCamera(FROM_SOUTH, 1);
  assert.equal(cutOf(s, 4), null);
  s.dispose();
});

test("one wall, not two: the cap rides on the cut, with the door's gap", () => {
  const s = E.loadScene(house);
  s.faceCamera(FROM_SOUTH, 1);
  const g = s.root.children.find((o) => o.userData.wall === 0);
  const caps = g.children.filter((c) => c.isMesh && ![].concat(c.material)[0].clippingPlanes && c.visible);
  assert.equal(caps.length, 2);   // (either side of the door)
  // (its top a millimetre under the cut, 0.28: the wall's plane keeps only what's under it, and WebGPU cuts the caps
  // too: a cap on the cut lost its top face)
  for (const c of caps) {
    const box = new THREE.Box3().setFromObject(c);
    assert.ok(box.max.y < 0.28 && box.max.y > 0.278, `cap top ${box.max.y}`);
  }
  // the wall itself is full height (2.6): what's above the cut isn't drawn, nothing is squashed
  const top = Math.max(...g.children.filter((c) => c.isMesh && [].concat(c.material)[0].clippingPlanes).map((c) => new THREE.Box3().setFromObject(c).max.y));
  assert.ok(Math.abs(top - 2.6) < 0.01);
  assert.ok(g.children.every((c) => c.scale.y === 1 || ![].concat(c.material)[0]?.clippingPlanes));
  s.dispose();
});

test("the file is checked: how a wall is shown, where it's cut", () => {
  const bad = E.validateScene({ ...house, walls: [{ a: [0, 0], b: [1, 0], kind: "int", show: "sideways", cutH: -1 }] });
  assert.ok(bad.some((p) => p.path === "walls[0].show"));
  assert.ok(bad.some((p) => p.path === "walls[0].cutH"));
});

test("an outside wall on auto lowers when it faces you, wherever the camera looks (the street, an island)", () => {
  const s = E.loadScene(house);
  s.faceCamera(FROM_SOUTH, 1, new THREE.Vector3(2, 0, 9));   // (looking at something south of the house)
  assert.equal(cutOf(s, 0), 0.28);
  s.dispose();
});

test("a wall's faces look out (lit from outside), and each side is the room it looks into", () => {
  const s = E.loadScene({ format: 1, id: "sides", rooms: { south: { rect: [0, 0, 4, 3], wall: { color: "#3355AA" } }, north: { rect: [0, -3, 4, 3], wall: { color: "#33AA55" } } }, walls: [{ a: [0, 0], b: [4, 0], kind: "int", show: "full" }] });
  const g = s.root.children.find((o) => o.userData.wall === 0), m = g.children.find((c) => c.isMesh && Array.isArray(c.material));
  const pos = m.geometry.attributes.position, nor = m.geometry.attributes.normal;
  const hex = (k) => "#" + m.material[m.geometry.groups.find((gr) => k >= gr.start && k < gr.start + gr.count).materialIndex].color.getHexString().toUpperCase();
  for (let k = 0; k < pos.count; k += 3) {
    const cy = (pos.getY(k) + pos.getY(k + 1) + pos.getY(k + 2)) / 3, cz = (pos.getZ(k) + pos.getZ(k + 1) + pos.getZ(k + 2)) / 3;
    if (Math.abs(nor.getY(k)) > 0.5) assert.ok(Math.sign(nor.getY(k)) === Math.sign(cy - 0.5), "top up, bottom down");
    if (Math.abs(nor.getZ(k)) > 0.5) {
      assert.ok(Math.sign(nor.getZ(k)) === Math.sign(cz), "a side looks away from the wall's middle");
      // (the wall's own +z is the scene's +z here: that side looks into the south room)
      assert.equal(hex(k), cz > 0 ? "#3355AA" : "#33AA55");
    }
  }
  s.dispose();
});
