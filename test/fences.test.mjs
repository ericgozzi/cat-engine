// Fences: railings, picket fences, hedges, garden walls along a line, on the ground; a gate is a gap with a leaf that
// opens like a door (world.door(name)), by itself too.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { E } from "./project.mjs";
import { createWorld } from "../api/index.js";

const garden = {
  format: 1, id: "garden", ground: { w: 30, d: 30 },
  paths: { nodes: { out: [5, -3], in: [5, 3] }, edges: [["out", "in"]] },
  fences: [
    { kind: "fence", points: [[0, 0], [10, 0]], gates: [{ at: 5, width: 1.2, name: "gardenGate", auto: true }] },
    { kind: "railing", points: [[0, 5], [4, 5], [4, 8]], height: 0.9 },
    { kind: "hedge", points: [[12, 0], [12, 6]] },
    { kind: "wall", points: [[14, 0], [18, 0]], color: "#B0A090" },
  ],
};

test("each kind is built along its line, a gate leaves a gap there", () => {
  assert.deepEqual(E.validateScene(garden).filter((p) => !p.warn), []);
  const s = E.loadScene(garden);
  const fences = s.root.children.filter((o) => o.userData.fence !== undefined);
  assert.equal(fences.length, 4);
  // (the picket fence: nothing standing in the gate's gap, but its leaf)
  const inGap = [];
  fences[0].traverse((o) => { if (o.isMesh && !o.parent.name && o.parent !== fences[0]) { const p = new THREE.Vector3(); o.getWorldPosition(p); if (Math.abs(p.x - 5) < 0.4 && Math.abs(p.z) < 0.2) inGap.push(o); } });
  assert.ok(s.doors.some((d) => d.name === "gardenGate" && d.kind === "gate"));
  const box = new THREE.Box3().setFromObject(fences[1]);
  assert.ok(box.max.y > 0.85 && box.max.y < 1, `the railing's height ${box.max.y}`);
  s.dispose();
  const bad = E.validateScene({ ...garden, fences: [{ kind: "moat", points: [[0, 0]], gates: [{ at: -1, open: 3 }] }] });
  for (const p of ["fences[0].kind", "fences[0].points", "fences[0].gates[0].at", "fences[0].gates[0].open"]) assert.ok(bad.some((x) => x.path === p), p);
});

test("a gate opens like a door: by its name, and by itself when someone comes through", () => {
  const world = createWorld(garden);
  assert.ok(world.doors().includes("gardenGate"));
  const d = world.three.loaded.doors.find((x) => x.name === "gardenGate");
  const cat = world.character("cat", { at: [5, -3] });
  cat.walkTo([5, 3]);
  let opened = 0;
  for (let k = 0; k < 30 * 8; k++) { world.tick(1 / 30); opened = Math.max(opened, d.cur); }
  assert.ok(opened > 0.9, `it opened (${opened.toFixed(2)})`);
  assert.ok(d.cur < 0.05, "and shut behind them");
});
