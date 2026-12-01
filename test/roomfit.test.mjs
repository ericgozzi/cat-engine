// A room's floor fitted to its walls (scene/data.js fitRoomToWalls): flush with them whatever its own numbers say.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fitRoomToWalls } from "../scene/data.js";

const walls = [{ a: [0, 0], b: [5, 0], kind: "ext" }, { a: [5, 0], b: [5, 4], kind: "ext" }, { a: [5, 4], b: [0, 4], kind: "ext" }, { a: [0, 4], b: [0, 0], kind: "ext" }, { a: [2.5, 0], b: [2.5, 4], kind: "int" }];

test("a room a little off its walls: its floor goes to them, its slab to their outer faces", () => {
  const f = fitRoomToWalls([[2.62, 0.12], [4.92, 0.12], [4.92, 3.87], [2.62, 3.87]], walls);
  assert.ok(f.fitted);
  assert.deepEqual(f.pts, [[2.5, 0], [5, 0], [5, 4], [2.5, 4]]);
  assert.deepEqual(f.slab, [[2.44, -0.1], [5.1, -0.1], [5.1, 4.1], [2.44, 4.1]]);
});

test("the same whichever way round its corners go", () => {
  const a = fitRoomToWalls([[0, 0], [2.5, 0], [2.5, 4], [0, 4]], walls), b = fitRoomToWalls([[0, 0], [2.5, 0], [2.5, 4], [0, 4]].reverse(), walls);
  assert.deepEqual([...b.slab].reverse().map(String).sort(), a.slab.map(String).sort());
});

test("far from any wall, or on another floor: as it is", () => {
  const pts = [[10, 10], [12, 10], [12, 12], [10, 12]];
  assert.deepEqual(fitRoomToWalls(pts, walls), { pts, slab: pts, fitted: false });
  assert.equal(fitRoomToWalls([[0, 0], [2.5, 0], [2.5, 4], [0, 4]], walls, "upstairs").fitted, false);
});

test("a wall only beside a short bit of an edge doesn't pull it", () => {
  const f = fitRoomToWalls([[0, 0.3], [2.5, 0.3], [2.5, 4], [0, 4]], [{ a: [2.2, 0], b: [2.5, 0], kind: "int" }]);
  assert.equal(f.fitted, false);
});
