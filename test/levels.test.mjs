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
  s.root.traverse((o) => { if (o.userData.owned?.kind === "stairs" && o.userData.owned.i === 0) stairs = o; });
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

test("walls and stairs go up to a floor: the one above, the one they say, or their own height", async () => {
  const { wallHeight, floorHeight } = await import("../scene/data.js");
  const { stairsRise, stairsSteps } = await import("../packages/stairs/index.js");
  const two = {
    format: 1, id: "twoFloors",
    levels: [{ id: "cellar", y: -2.9 }, { id: "ground", y: 0 }, { id: "attic", y: 3, h: 2 }],
    walls: [
      { a: [0, 0], b: [3, 0], kind: "ext", level: "cellar" },              // up to the ground floor: 2.9
      { a: [0, 0], b: [3, 0], kind: "ext", level: "cellar", to: "attic" },  // through two floors: 5.9
      { a: [0, 0], b: [3, 0], kind: "int", h: 1.8 },                         // its own
      { a: [0, 0], b: [3, 0], kind: "ext", level: "attic" },                 // the attic's own: 2
    ],
    stairs: [{ at: [1, 1], level: "cellar" }, { at: [1, 1], level: "ground", to: "attic" }, { at: [1, 1], rise: 1, steps: 4 }],
  };
  assert.deepEqual(two.walls.map((w) => +wallHeight(two, w).toFixed(2)), [2.9, 5.9, 1.8, 2]);
  assert.equal(floorHeight(two, undefined), 3);   // (the ground floor: up to the attic)
  assert.deepEqual(two.stairs.map((s) => +stairsRise(two, s).toFixed(2)), [2.9, 3, 1]);
  assert.deepEqual(two.stairs.map((s) => stairsSteps(two, s)), [16, 17, 4]);
  assert.deepEqual(E.validateScene(two).filter((p) => !p.warn), []);
  const bad = E.validateScene({ ...two, walls: [{ a: [0, 0], b: [1, 0], kind: "int", to: "roof", h: -1 }] });
  assert.ok(bad.some((p) => p.path === "walls[0].to") && bad.some((p) => p.path === "walls[0].h"));
  // built that high
  const s = E.loadScene(two);
  const g = s.root.children.find((o) => o.userData.wall === 0);
  const top = Math.max(...g.children.filter((c) => c.isMesh && [].concat(c.material)[0].clippingPlanes).map((c) => new THREE.Box3().setFromObject(c).max.y));
  assert.ok(Math.abs(top - 0) < 0.01, `cellar wall top ${top}`);   // (-2.9 + 2.9: it meets the ground floor)
  s.dispose();
});

test("a wall up to the floor above stops under its slab, where that floor is over it (not through it)", () => {
  const two = {
    format: 1, id: "underFloorTest",
    levels: [{ id: "ground", y: 0 }, { id: "up", y: 2.8 }],
    rooms: { hall: { rect: [0, 0, 4, 3], floor: "#D8B48A" }, bed: { rect: [0, 0, 4, 3], floor: "#D8B48A", level: "up" } },
    walls: [{ a: [0, 0], b: [4, 0], kind: "ext" }, { a: [8, 0], b: [10, 0], kind: "ext" }],
  };
  const s = E.loadScene(two);
  const walls = s.root.children.filter((o) => o.userData.wall !== undefined);
  const top = (g) => new THREE.Box3().setFromObject(g).max.y - g.position.y;
  assert.ok(Math.abs(top(walls[0]) - (2.8 - 0.32)) < 0.02, `under the bedroom ${top(walls[0])}`);   // (the slab's underside)
  assert.ok(Math.abs(top(walls[1]) - 2.8) < 0.02, `nothing over it ${top(walls[1])}`);   // (no floor there: up to the level)
});

test("a cellar's walls stop under the ground floor's slab too (a floor at y 0 over them)", () => {
  const cellar = {
    format: 1, id: "cellarTest",
    levels: [{ id: "cellar", y: -2.9 }, { id: "ground", y: 0 }],
    rooms: { hall: { rect: [0, 0, 4, 3], floor: "#D8B48A" }, store: { rect: [0, 0, 4, 3], floor: "#D8B48A", level: "cellar" } },
    walls: [{ a: [0, 0], b: [4, 0], kind: "ext", level: "cellar" }, { a: [8, 0], b: [10, 0], kind: "ext", level: "cellar" },
      { a: [0, 3], b: [4, 3], kind: "int", level: "cellar", to: "ground" }],
  };
  const s = E.loadScene(cellar);
  const walls = s.root.children.filter((o) => o.userData.wall !== undefined);
  const top = (g) => new THREE.Box3().setFromObject(g).max.y;
  assert.ok(Math.abs(top(walls[0]) - -0.32) < 0.02, `under the hall ${top(walls[0])}`);       // (not up through the hall's floor)
  assert.ok(Math.abs(top(walls[1]) - 0) < 0.02, `nothing over it ${top(walls[1])}`);          // (no floor there: up to the ground)
  assert.ok(Math.abs(top(walls[2]) - -0.32) < 0.02, `"to" the ground, under it ${top(walls[2])}`);
  s.dispose();
});
