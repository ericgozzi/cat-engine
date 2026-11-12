// Architecture: walls that join (mitred at a corner, cut to the other's face at a T, overlapping where three meet), a
// wall's own thickness; rooms of any shape (an outline); the room inside the walls round a point.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { E } from "./project.mjs";
import { wallJoins, wallThickness, roomAround, roomAt, resolveScene, polygonArea, insidePolygon } from "../scene/data.js";

const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a}, not ${b}`);

test("two walls at a corner: mitred, the outside of each reaching past the corner, the inside stopping at the other", () => {
  const [w0, w1] = wallJoins({ walls: [{ a: [0, 0], b: [4, 0], kind: "ext" }, { a: [4, 0], b: [4, 3], kind: "ext" }] });
  // (w0 goes east; w1 turns south from its end: w0's left, +z, is inside the corner)
  close(w0.b.l, -0.1, "w0 inside"); close(w0.b.r, 0.1, "w0 outside");
  close(w1.a.l, -0.1, "w1 inside"); close(w1.a.r, 0.1, "w1 outside");
  close(w0.a.l, 0, "a free end"); close(w0.a.r, 0, "a free end");
  // thicker and thinner: each stops at the other's face
  const [x0, x1] = wallJoins({ walls: [{ a: [0, 0], b: [4, 0], kind: "ext", t: 0.4 }, { a: [4, 0], b: [4, 3], kind: "int" }] });
  close(x0.b.l, -0.06, "the thick one, inside: at the thin one's face"); close(x1.a.l, -0.2, "the thin one, inside: at the thick one's face");
  assert.equal(wallThickness({ kind: "int", t: 0.3 }), 0.3);
});

test("a wall ending against another's side (a T) stops at its face; three at a point overlap", () => {
  const [, t] = wallJoins({ walls: [{ a: [0, 0], b: [4, 0], kind: "ext" }, { a: [2, 0], b: [2, 3], kind: "int" }] });
  close(t.a.l, -0.1, "left"); close(t.a.r, -0.1, "right");
  const three = wallJoins({ walls: [{ a: [0, 0], b: [2, 0], kind: "int" }, { a: [0, 0], b: [0, 2], kind: "int" }, { a: [0, 0], b: [-2, 0], kind: "ext" }] });
  close(three[0].a.l, 0.1, "past the point by half the thickest other");
  // (walls on another floor don't join)
  const [f] = wallJoins({ walls: [{ a: [0, 0], b: [4, 0], kind: "ext" }, { a: [4, 0], b: [4, 3], kind: "ext", level: "up" }] });
  close(f.b.l, 0, "another floor's");
});

test("a room of any shape: its outline, its box, which room a point is in, its floor; the file checked", () => {
  const L = { format: 1, id: "ell", rooms: { ell: { label: "L", points: [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]], floor: "#D8B48A" } } };
  assert.deepEqual(E.validateScene(L).filter((p) => !p.warn), []);
  const d = resolveScene(L);
  assert.deepEqual([d.rooms.ell.x, d.rooms.ell.z, d.rooms.ell.w, d.rooms.ell.d], [0, 0, 4, 4]);
  assert.equal(roomAt(d.rooms, 1, 3), "ell");
  assert.equal(roomAt(d.rooms, 3, 3), null);   // (the bit cut out of the L)
  assert.equal(polygonArea(L.rooms.ell.points), 12);
  const s = E.loadScene(L);
  assert.ok(s.root.getObjectByName("floor:ell"));
  s.dispose();
  assert.ok(E.validateScene({ ...L, rooms: { bad: { points: [[0, 0], [1, 1]] } } }).some((p) => p.path === "rooms.bad.points"));
});

test("the room inside the walls round a point: the smallest closed off all round", () => {
  // a 4 × 3 square split in two by a wall, and an L of walls on its own
  const plan = { walls: [
    { a: [0, 0], b: [4, 0] }, { a: [4, 0], b: [4, 3] }, { a: [4, 3], b: [0, 3] }, { a: [0, 3], b: [0, 0] }, { a: [2, 0], b: [2, 3] },
    { a: [10, 0], b: [14, 0] }, { a: [14, 0], b: [14, 2] }, { a: [14, 2], b: [12, 2] }, { a: [12, 2], b: [12, 4] }, { a: [12, 4], b: [10, 4] }, { a: [10, 4], b: [10, 0] },
  ] };
  const left = roomAround(plan, 1, 1), right = roomAround(plan, 3, 2);
  assert.equal(polygonArea(left), 6); assert.ok(insidePolygon(left, 1, 1) && !insidePolygon(left, 3, 1));
  assert.equal(polygonArea(right), 6);
  const ell = roomAround(plan, 11, 3);
  assert.equal(polygonArea(ell), 12);
  assert.equal(roomAround(plan, 7, 1), null);   // (between them: nothing closed)
  assert.equal(roomAround(plan, 13, 3), null);   // (the bit outside the L)
  // a wall that stops in the middle of a room: no spike in the room's outline, no point on a straight side
  const open = roomAround({ walls: [{ a: [0, 0], b: [4, 0] }, { a: [4, 0], b: [4, 3] }, { a: [4, 3], b: [0, 3] }, { a: [0, 3], b: [0, 0] }, { a: [2, 0], b: [2, 1.5] }] }, 1, 2);
  assert.equal(open.length, 4);
  assert.equal(polygonArea(open), 12);
});

test("each side of a wall is its room's: its colour, its skirting (not across a door); a ceiling with the walls up", () => {
  const two = {
    format: 1, id: "two",
    rooms: {
      blue: { label: "Blue", rect: [0, 0, 4, 3], floor: "#D8B48A", wall: { color: "#3355AA" }, skirting: true, ceiling: "#EEEEEE", pattern: "herringbone" },
      green: { label: "Green", rect: [0, 3, 4, 3], floor: "#D8B48A", wall: { color: "#33AA55" }, pattern: "bigTiles" },
    },
    walls: [{ a: [0, 3], b: [4, 3], kind: "int", openings: [{ from: 1, to: 1.9, type: "door" }] }, { a: [4, 0], b: [4, 6], kind: "ext", openings: [{ from: 1, to: 2.1, type: "arch", top: 2.3 }] }],
  };
  assert.deepEqual(E.validateScene(two).filter((p) => !p.warn), []);
  const s = E.loadScene(two);
  const g = s.root.children.find((o) => o.userData.wall === 0);
  const piece = g.children.find((c) => c.isMesh && Array.isArray(c.material));
  const hex = (m) => "#" + m.color.getHexString().toUpperCase();
  // (going east along z 3: its left, +z, looks into the green room; its right into the blue one)
  assert.equal(hex(piece.material[1]), "#33AA55");
  assert.equal(hex(piece.material[2]), "#3355AA");
  // the blue side's skirting: two runs (either side of the door), the green side none
  const skirts = g.children.filter((c) => c.isMesh && !Array.isArray(c.material) && new THREE.Box3().setFromObject(c).max.y < 0.09 && new THREE.Box3().setFromObject(c).max.y > 0.07);
  assert.equal(skirts.length, 2);
  // the outside wall: its outside side as the walls are, its inside the rooms'
  const outer = s.root.children.find((o) => o.userData.wall === 1).children.find((c) => c.isMesh && Array.isArray(c.material));
  assert.equal(hex(outer.material[2]), "#F3EEE6");   // (going north, its right is the outside)
  // an arch: an opening with a round top (a piece over it, its geometry curved)
  assert.ok(s.root.children.find((o) => o.userData.wall === 1).children.some((c) => c.isMesh && Array.isArray(c.material) && c.geometry.attributes.position.count > 100));
  // the ceiling: only with the walls up
  const ceilings = s.root.getObjectByName("ceilings");
  assert.equal(ceilings.children.length, 1);
  assert.equal(ceilings.visible, false);
  s.showWalls("up"); assert.equal(ceilings.visible, true);
  s.showWalls("cutaway"); assert.equal(ceilings.visible, false);
  s.dispose();
  const bad = E.validateScene({ ...two, rooms: { x: { rect: [0, 0, 1, 1], pattern: "zigzag", skirting: 3 } }, walls: [{ a: [0, 0], b: [1, 0], kind: "int", openings: [{ from: 0.1, to: 0.5, type: "hole" }] }], dims: [{ a: [0, 0] }] });
  for (const p of ["rooms.x.pattern", "rooms.x.skirting", "walls[0].openings[0].type", "dims"]) assert.ok(bad.some((x) => x.path === p), p);
});
