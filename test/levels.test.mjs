// A scene's floors (levels): what's on one is built at its height, a scene without them has just the ground floor, and
// the file is checked (each floor once, what's on one names a floor that's there).   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { E } from "./project.mjs";
import { levelsOf, levelOf, levelY } from "../scene/data.js";

const house = {
  format: 1, id: "levelsTest",
  levels: [{ id: "ground", label: "Ground floor", y: 0 }, { id: "laundry", label: "Laundry", y: -2.6, h: 2.2 }],
  rooms: {
    hall: { label: "Hall", rect: [0, 0, 4, 3], floor: "#D8B48A" },
    wash: { label: "Laundry", rect: [0, 0, 3, 3], floor: "#BDB7AE", level: "laundry" },
  },
  walls: [{ a: [0, 0], b: [4, 0], kind: "ext" }, { a: [0, 0], b: [3, 0], kind: "ext", level: "laundry" }],
  stairs: [{ at: [1, 1], steps: 10, level: "laundry" }],
};

test("floors: lowest first, the ground floor for what has none", () => {
  assert.deepEqual(levelsOf(house).map((l) => l.id), ["laundry", "ground"]);
  assert.equal(levelOf(house, null).id, "ground");
  assert.equal(levelY(house, "laundry"), -2.6);
  assert.equal(levelY(house, undefined), 0);
  assert.deepEqual(levelsOf({}).map((l) => l.id), ["ground"]);   // (no levels: just the ground floor)
});

test("what's on a floor is built at its height, its walls as high as it says", () => {
  assert.deepEqual(E.validateScene(house).filter((p) => !p.warn), []);
  const s = E.loadScene(house);
  const floorOf = (id) => s.root.getObjectByName(`floor:${id}`);
  assert.ok(Math.abs(floorOf("hall").position.y - -0.02) < 1e-6);
  assert.ok(Math.abs(floorOf("wash").position.y - -2.62) < 1e-6);
  assert.equal(floorOf("wash").userData.level, "laundry");
  const walls = s.root.children.filter((o) => o.userData.wall !== undefined);
  assert.equal(walls[0].position.y, 0);
  assert.equal(walls[1].position.y, -2.6);
  // the laundry's outside wall: 2.2 m high (its own), the ground floor's: the usual 2.6
  const top = (g) => new THREE.Box3().setFromObject(g).max.y - g.position.y;
  assert.ok(Math.abs(top(walls[1]) - 2.2) < 0.05, `laundry wall ${top(walls[1])}`);
  assert.ok(Math.abs(top(walls[0]) - 2.6) < 0.05, `ground wall ${top(walls[0])}`);
  let stairs;
  s.root.traverse((o) => { if (o.userData.stairs === 0) stairs = o; });
  assert.equal(stairs.position.y, -2.6);
  assert.equal(stairs.userData.level, "laundry");
  s.dispose();
});

test("the file is checked: a floor twice, a floor that isn't there", () => {
  const twice = E.validateScene({ ...house, levels: [...house.levels, { id: "laundry", y: -5 }] });
  assert.ok(twice.some((p) => p.path === "levels[2].id" && !p.warn));
  const missing = E.validateScene({ ...house, walls: [{ a: [0, 0], b: [1, 0], kind: "int", level: "attic" }] });
  assert.ok(missing.some((p) => p.path === "walls[0].level" && !p.warn));
  const noLevels = E.validateScene({ ...house, levels: undefined });   // (a level named, but no floors at all)
  assert.ok(noLevels.some((p) => p.path === "rooms.wash.level"));
});
