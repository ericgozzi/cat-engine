// Markers and world.timeline (docs/roadmap.md phase 16; scene/keys.js, api/playhead.js): named moments, a part of the
// timeline played once, looped or back and forth, and waiting for a moment.
import { test } from "node:test";
import assert from "node:assert/strict";
import { markersOf, momentOf } from "../scene/keys.js";
import { validateScene } from "../scene/data.js";
import { createPlayhead } from "../api/playhead.js";
import { Interrupted } from "../api/clock.js";
import { createWorld } from "../api/index.js";

const TL = { length: 10, loop: true, markers: [{ at: 6, name: "inside" }, { at: 2, name: "door opens" }] };
const run = (h, seconds, dt = 0.1) => { for (let t = 0; t < seconds - 1e-9; t += dt) h.tick(dt); };
const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) < d, `${a} ≉ ${b}`);
const settle = () => new Promise((r) => setImmediate(r));

test("markers: in time order, by name; a name not there is null", () => {
  assert.deepEqual(markersOf(TL).map((m) => m.name), ["door opens", "inside"]);
  assert.equal(momentOf(TL, "inside"), 6);
  assert.equal(momentOf(TL, 3.5), 3.5);
  assert.equal(momentOf(TL, "nope"), null);
  assert.equal(momentOf(TL, undefined), undefined);
  assert.deepEqual(markersOf({ markers: [{ at: 1 }, { name: "x" }, null] }), []);
});

test("validateScene: a marker needs a name, once, and a moment inside the timeline", () => {
  const bad = (markers) => validateScene({ timeline: { length: 10, tracks: [], markers } }).filter((p) => !p.warn && p.path.startsWith("timeline.markers")).map((p) => p.path);
  assert.deepEqual(bad([{ at: 2, name: "a" }, { at: 4, name: "b" }]), []);
  assert.deepEqual(bad([{ at: 2, name: "a" }, { at: 4, name: "a" }]), ["timeline.markers[1].name"]);
  assert.deepEqual(bad([{ at: 12, name: "late" }, { at: -1, name: "early" }, { at: 1 }]), ["timeline.markers[0].at", "timeline.markers[1].at", "timeline.markers[2].name"]);
  assert.deepEqual(bad("x"), ["timeline.markers"]);
});

test("the playhead plays as the file says: from 0, looping", () => {
  const h = createPlayhead(TL);
  assert.equal(h.playing, true);
  run(h, 12.5);
  near(h.time, 2.5);
  const once = createPlayhead({ ...TL, loop: false });
  run(once, 12);
  assert.equal(once.time, 10); assert.equal(once.ended, true); assert.equal(once.playing, false);
});

test("reached: when it gets to a marker, playing; again round the loop", async () => {
  const h = createPlayhead(TL);
  let n = 0;
  h.reached("door opens").then(() => n++);
  run(h, 1.9); await settle();
  assert.equal(n, 0);
  run(h, 0.2); await settle();
  assert.equal(n, 1);
  const again = h.reached("door opens");
  run(h, 10); assert.equal(await again, true);
  assert.throws(() => h.reached("nope"), /no marker "nope".*"door opens", "inside"/);
});

test("play({ from, to }): once, done when it gets there; a newer one takes over", async () => {
  const h = createPlayhead(TL);
  const p = h.play({ from: "door opens", to: "inside" });
  near(h.time, 2);
  run(h, 3); assert.equal(h.playing, true);
  run(h, 1.5);
  assert.equal(await p, true);
  assert.equal(h.time, 6); assert.equal(h.playing, false);
  const q = h.play({ from: 0, to: 9 });
  const r = h.play({ to: 3 });
  await assert.rejects(q, Interrupted);
  run(h, 4); assert.equal(await r, true); assert.equal(h.time, 3);
});

test("backwards, looped, back and forth", async () => {
  const h = createPlayhead(TL);
  const back = h.play({ from: "inside", to: "door opens" });
  run(h, 1); near(h.time, 5);
  run(h, 4); assert.equal(await back, true); assert.equal(h.time, 2);

  h.play({ from: 2, to: 4, loop: true });
  run(h, 3); near(h.time, 3);   // (2 → 4, round to 2, on to 3)
  assert.equal(h.playing, true);

  const bounce = h.play({ from: 2, to: 4, bounce: true });
  run(h, 3); near(h.time, 3);   // (2 → 4, back to 3)
  run(h, 1.5);
  assert.equal(await bounce, true); assert.equal(h.time, 2);

  h.play({ from: 2, to: 4, bounce: true, loop: true });
  run(h, 5); near(h.time, 3);   // (2 → 4 → 2 → 3)
  assert.equal(h.playing, true);
});

test("pause, resume, seek; a timeline without one never plays", () => {
  const h = createPlayhead(TL);
  run(h, 1); h.pause(); run(h, 5); near(h.time, 1);
  h.seek("inside"); assert.equal(h.time, 6);
  h.resume(); run(h, 1); near(h.time, 7);
  const none = createPlayhead(null);
  run(none, 3); assert.equal(none.time, 0); assert.equal(none.playing, false);
  assert.equal(none.sceneTime, 0);
});

test("a world: its things follow world.timeline (seek, play from a marker)", async () => {
  const json = {
    format: 1, id: "door", ground: { w: 4, d: 4 },
    parts: [{ name: "door", shape: "box", size: [1, 2, 0.1], at: [0, 1, 0] }],
    timeline: { length: 4, loop: true, markers: [{ at: 2, name: "open" }], tracks: [{ target: "door", prop: "turnY", keys: [[0, 0, "linear"], [2, 90, "hold"], [4, 90]] }] },
  };
  const world = createWorld(json);
  const door = world.three.loaded.root.getObjectByName("door");
  assert.ok(door, "the door part");
  const deg = () => Math.round((door.rotation.y * 180) / Math.PI);
  world.tick(0.5); assert.equal(deg(), 23);
  world.timeline.seek("open"); world.tick(0.01); assert.equal(deg(), 90);
  world.timeline.play({ from: 0, to: "open" });
  world.tick(1); assert.equal(deg(), 45);
  const there = world.timeline.reached("open");
  for (let i = 0; i < 40; i++) world.tick(0.05);
  assert.equal(await there, true);
  assert.equal(world.timeline.playing, false); assert.equal(deg(), 90);
  world.dispose();
});
