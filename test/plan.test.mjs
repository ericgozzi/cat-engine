// A scene's plan beyond rooms and walls: roofs (gable, hip, flat) and stairs build, check, and can be hidden.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./project.mjs";

const house = {
  format: 1, id: "planTest",
  rooms: { hall: { label: "Hall", rect: [0, 0, 4, 3], floor: "#D8B48A" } },
  walls: [{ a: [0, 0], b: [4, 0], kind: "ext" }, { a: [4, 0], b: [4, 3], kind: "ext" }],
  roofs: [{ rect: [0, 0, 4, 3] }, { rect: [5, 0, 2, 5], style: "hip" }, { rect: [0, 4, 2, 2], style: "flat" }],
  stairs: [{ at: [1, 1], turn: 1.571, steps: 10, rise: 2.6 }],
};

test("roofs and stairs: no problems, built, roofs can be hidden", () => {
  assert.deepEqual(E.validateScene(house).filter((p) => !p.warn), []);
  const s = E.loadScene(house);
  const roofs = [], steps = [];
  s.root.traverse((o) => { if (o.userData.roof !== undefined) roofs.push(o); if (o.userData.owned?.kind === "stairs") steps.push(o); });
  assert.equal(roofs.length, 3);
  assert.equal(steps.length, 1);
  assert.equal(steps[0].children.filter((c) => c.geometry?.type !== "CylinderGeometry").length, 10);   // (the steps; not the railing's bars)
  s.showRoofs(false);
  assert.equal(roofs[0].parent.visible, false);
  s.dispose();
});

test("a roof sits on the walls and covers its rectangle with the overhang", () => {
  const s = E.loadScene({ ...house, roofs: [{ rect: [0, 0, 4, 3], over: 0.3, h: 1 }] });
  let roof;
  s.root.traverse((o) => { if (o.userData.roof === 0) roof = o; });
  const geo = roof.geometry || roof.children[0].geometry;   // (a roof: a group, what's on it too)
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  assert.ok(Math.abs(b.min.x + 0.3) < 1e-6 && Math.abs(b.max.x - 4.3) < 1e-6);
  assert.ok(Math.abs(b.max.y - b.min.y - 1) < 1e-6);
  s.dispose();
});

test("a wrong roof or stairs is told", () => {
  const bad = E.validateScene({ ...house, roofs: [{ rect: [0, 0, -1, 2], style: "dome" }], stairs: [{ at: [0], steps: 0 }] }).map((p) => p.path);
  assert.ok(bad.includes("roofs[0].rect") && bad.includes("roofs[0].style") && bad.includes("stairs[0].at") && bad.includes("stairs[0].steps"));
});
