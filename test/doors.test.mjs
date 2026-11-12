// Doors and windows: a door's style (single, double, sliding, garage; none: a gap), its hinge and swing, open or shut,
// world.door(name).open(), one that opens by itself when someone comes by; windows plain, French, round, with shutters.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./project.mjs";
import { createWorld } from "../api/index.js";

const hall = (openings) => ({
  format: 1, id: "hall", ground: { w: 20, d: 20 },
  rooms: { hall: { label: "Hall", rect: [0, 0, 6, 4], floor: "#D8B48A" } },
  walls: [{ a: [0, 0], b: [6, 0], kind: "ext", openings }],
  paths: { nodes: { out: [2, -3], in: [2, 2] }, edges: [["out", "in"]] },
});

test("a door: its style, open or shut, opened and closed by its name (and it goes there, not at once)", () => {
  const json = hall([
    { from: 1.5, to: 2.4, type: "door", style: "single", name: "front", hinge: "a", swing: "left" },
    { from: 3, to: 4.6, type: "door", style: "double", open: 1, name: "wide" },
    { from: 5, to: 5.8, type: "door" },   // (no style: a gap, as before)
  ]);
  assert.deepEqual(E.validateScene(json).filter((p) => !p.warn), []);
  const world = createWorld(json);
  assert.deepEqual(world.doors(), ["front", "wide"]);
  const front = world.door("front");
  assert.equal(front.opened, 0);
  front.open();
  world.tick(1 / 30);
  const d = world.three.loaded.doors.find((x) => x.name === "front");
  assert.ok(d.cur > 0 && d.cur < 1, "on its way");
  for (let k = 0; k < 90; k++) world.tick(1 / 30);
  assert.ok(Math.abs(d.cur - 1) < 0.01, "open");
  front.close();
  for (let k = 0; k < 90; k++) world.tick(1 / 30);
  assert.ok(d.cur < 0.01, "shut");
  assert.throws(() => world.door("back"), /door/);
});

test("a door that opens by itself: open while someone's by it, shut again when they've gone", () => {
  const world = createWorld(hall([{ from: 1.5, to: 2.5, type: "door", style: "single", auto: true, name: "auto" }]));
  const d = world.three.loaded.doors[0], cat = world.character("cat", { at: [2, -3] });
  for (let k = 0; k < 30; k++) world.tick(1 / 30);
  assert.ok(d.cur < 0.01, "shut, nobody there");
  cat.walkTo([2, 2]);
  let opened = 0;
  for (let k = 0; k < 30 * 8; k++) { world.tick(1 / 30); opened = Math.max(opened, d.cur); }
  assert.ok(opened > 0.9, `it opened (${opened.toFixed(2)})`);
  assert.ok(d.cur < 0.05, "and shut behind them");
});

test("sliding and garage doors, French and round windows, shutters: built, and the file checked", () => {
  const json = hall([
    { from: 0.3, to: 1.2, type: "door", style: "sliding", open: 0.5 },
    { from: 1.5, to: 3.5, type: "door", style: "garage" },
    { from: 3.8, to: 4.8, type: "window", style: "french", shutters: true },
    { from: 5, to: 5.8, type: "window", style: "round", sill: 1, top: 1.8, shutters: "#335577", open: 0 },
  ]);
  assert.deepEqual(E.validateScene(json).filter((p) => !p.warn), []);
  const s = E.loadScene(json);
  assert.deepEqual(s.doors.map((d) => d.kind), ["door", "door", "shutters", "shutters"]);
  assert.equal(s.doors[3].cur, 0);   // (its shutters shut)
  assert.equal(s.doors[2].cur, 1);   // (open, as shutters are unless they say)
  s.dispose();
  const bad = E.validateScene(hall([{ from: 1, to: 2, type: "door", style: "revolving", hinge: "c", open: 2, auto: "yes" }]));
  for (const k of ["style", "hinge", "open", "auto"]) assert.ok(bad.some((p) => p.path === `walls[0].openings[0].${k}`), k);
});
