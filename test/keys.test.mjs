// Keys and their eases (docs/roadmap.md phase 16; engine/scene/keys.js): [t, value, ease?], how a value goes between keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { valueAt, eased, easeOf, isEase, cubicBezier, EASES, EASE_KINDS, timelineTime } from "../scene/keys.js";
import { lookAt } from "../scene/look.js";
import { validateScene } from "../scene/data.js";
import * as E from "../engine.js";

const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) < d, `${a} ≉ ${b}`);

test("a key without an ease is smooth, as before: files that don't say play as they did", () => {
  const keys = [[0, 0], [2, 10]];
  near(valueAt(keys, 0.5), 10 * (0.25 * 0.25 * (3 - 0.5)));
  near(valueAt(keys, 1), 5);
  assert.equal(easeOf([0, 0]), "smooth");
  assert.equal(easeOf([0, 0, "nope"]), "smooth");
});

test("each ease: linear steady, in starts slow, out ends slow, hold stays then jumps", () => {
  const at = (ease, t) => valueAt([[0, 0, ease], [1, 100]], t);
  near(at("linear", 0.25), 25);
  assert.ok(at("in", 0.25) < 25 && at("out", 0.25) > 25);
  near(at("in", 0.5) + at("out", 0.5), 100);   // (mirror images)
  assert.equal(at("hold", 0.99), 0);
  assert.equal(at("hold", 1), 100);
  for (const e of Object.keys(EASES)) { near(eased(e, 0), 0); if (e !== "hold") near(eased(e, 1), 1); }
});

test("the ease is the key that leaves: each stretch its own", () => {
  const keys = [[0, 0, "linear"], [1, 10, "hold"], [2, 20]];
  near(valueAt(keys, 0.5), 5);
  assert.equal(valueAt(keys, 1.5), 10);
  assert.equal(valueAt(keys, 2), 20);
  assert.equal(valueAt(keys, 9), 20);
  assert.equal(valueAt(keys, -1), 0);
  // (written in any order)
  near(valueAt([[2, 20], [0, 0, "linear"], [1, 10, "linear"]], 1.5), 15);
});

test("a bezier, as CSS's cubic-bezier(): its ends, linear when on the diagonal, overshoot past 1", () => {
  near(cubicBezier(0.25, 0.1, 0.25, 1, 0), 0);
  near(cubicBezier(0.25, 0.1, 0.25, 1, 1), 1);
  for (const f of [0.1, 0.37, 0.8]) near(cubicBezier(1 / 3, 1 / 3, 2 / 3, 2 / 3, f), f, 1e-6);
  near(cubicBezier(0.25, 0.1, 0.25, 1, 0.5), 0.8024, 2e-3);   // (CSS's "ease" half way)
  const over = [[0, 0, [0.3, 1.6, 0.6, 1]], [1, 10]];
  assert.ok(Math.max(...[0.5, 0.6, 0.7, 0.8].map((t) => valueAt(over, t))) > 10);
});

test("eases move cameras' { at, look } too, and names still jump half way", () => {
  const cam = valueAt([[0, { at: [0, 0, 0], look: [0, 0, 1] }, "linear"], [4, { at: [4, 8, 0], look: [0, 0, 1] }]], 1);
  assert.deepEqual(cam.at, [1, 2, 0]);
  assert.equal(valueAt([[0, "a", "linear"], [1, "b"]], 0.4), "a");
  assert.equal(valueAt([[0, "a", "linear"], [1, "b"]], 0.6), "b");
});

test("which eases a file can say", () => {
  for (const e of [undefined, null, "smooth", "linear", "in", "out", "hold", [0.4, 0, 0.2, 1]]) assert.ok(isEase(e), String(e));
  for (const e of ["fast", 3, [1, 2, 3], [0, "a", 1, 1]]) assert.ok(!isEase(e), String(e));
  assert.deepEqual(EASE_KINDS.map((k) => k[0]).filter((k) => k !== "bezier"), Object.keys(EASES));
});

test("validateScene: a key's ease is checked; a good one is fine", () => {
  const scene = (ease) => ({ timeline: { length: 4, tracks: [{ target: "box", prop: "y", keys: [[0, 0, ease], [2, 1]] }] } });
  const bad = (s) => validateScene(s).filter((p) => !p.warn && p.path.startsWith("timeline"));
  assert.deepEqual(bad(scene("linear")), []);
  assert.deepEqual(bad(scene([0.4, 0, 0.2, 1])), []);
  assert.deepEqual(bad(scene("fast")).map((p) => p.path), ["timeline.tracks[0].keys[0][2]"]);
});

test("the look's keys ease the same way (its own copy is gone)", () => {
  const json = { look: { fog: { far: 40 } }, timeline: { length: 4, tracks: [{ target: "look", prop: "fog.far", keys: [[0, 10, "hold"], [2, 30]] }] } };
  assert.equal(lookAt(json, 1).fog.far, 10);
  assert.equal(lookAt(json, 2).fog.far, 30);
});

test("the engine says them, and timelineTime is the one it had", () => {
  assert.equal(E.valueAt, valueAt);
  assert.equal(E.timelineTime, timelineTime);
  assert.equal(timelineTime({ length: 4 }, 5), 1);
  assert.equal(timelineTime({ length: 4, loop: false }, 5), 4);
});

test("catUIX's graph draws the same eases the engine plays (packages/catuix/src/ease.js: its own copy)", async () => {
  const ui = await import("../packages/catuix/src/ease.js");
  for (const e of [...Object.keys(EASES), "nope", [0.3, 1.6, 0.6, 1]]) for (const f of [0, 0.2, 0.5, 0.9, 1]) {
    if (e === "hold" && f === 1) continue;
    near(ui.eased(e, f), eased(e, f));
  }
});
