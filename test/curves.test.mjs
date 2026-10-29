// How a joint goes on from one key to the next (its curve): hold, linear, smooth (stops at each key), auto (passes
// through without stopping), bezier (handles shape it).   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./project.mjs";

const N = "head.nod";
// a move: keys at 0, 1, 2 (one round: 3 s) with head.nod 0, 30, 0; each key's curve
const mv = (curve, extra = {}) => ({ id: `t${Math.random()}`, loop: 3, keys: [{ at: 0, [N]: 0, ...curve }, { at: 1, [N]: 30, ...curve, ...extra }, { at: 2, [N]: 0, ...curve }] });
const at = (m, t) => E.playMove(m, {}, t)[N];
const speed = (m, t) => (at(m, t + 1e-4) - at(m, t - 1e-4)) / 2e-4;   // (degrees a second)

test("hold, linear, smooth", () => {
  assert.equal(at(mv({ ease: "hold" }), 0.5), 0);
  assert.ok(Math.abs(at(mv({ ease: "linear" }), 0.5) - 15) < 1e-9);
  assert.ok(Math.abs(speed(mv({}), 1)) < 0.05, "smooth: stops at the key");
});

test("auto passes through a key without stopping", () => {
  const m = mv({}, { curve: { [N]: { ease: "auto" } } });
  const keys = { ...mv({}), keys: mv({}).keys.map((k) => ({ ...k, curve: { [N]: { ease: "auto" } } })) };
  for (const t of [0, 1, 2]) assert.ok(Math.abs(at(keys, t) - [0, 30, 0][t]) < 1e-9, `through key ${t}`);
  // (a key going up then down stops at its top: a key on the way up doesn't)
  const ramp = { id: "ramp", loop: 4, keys: [0, 10, 20, 30].map((v, t) => ({ at: t, [N]: v, curve: { [N]: { ease: "auto" } } })) };
  assert.ok(speed(ramp, 1) > 5, `on the way up it keeps going (${speed(ramp, 1).toFixed(1)}°/s)`);
  assert.ok(Math.abs(speed(m, 1.5)) > 1);
});

test("bezier: through its keys, its handles shape it", () => {
  const plain = { id: "bz", loop: 3, keys: [{ at: 0, [N]: 0, curve: { [N]: { ease: "bezier" } } }, { at: 1, [N]: 30, curve: { [N]: { ease: "bezier" } } }, { at: 2, [N]: 0, curve: { [N]: { ease: "bezier" } } }] };
  for (const t of [0, 1, 2]) assert.ok(Math.abs(at(plain, t) - [0, 30, 0][t]) < 1e-6, `through key ${t}`);
  // (a handle pulled up: it rises faster at first)
  const steep = { ...plain, id: "bz2", keys: plain.keys.map((k, i) => (i === 0 ? { ...k, curve: { [N]: { ease: "bezier", out: [0.3, 40] } } } : k)) };
  assert.ok(at(steep, 0.2) > at(plain, 0.2) + 5, `${at(steep, 0.2)} vs ${at(plain, 0.2)}`);
  // a pair: one handle value each side
  const pair = { id: "bz3", loop: 2, keys: [{ at: 0, "elbow.bend": [0, 0], curve: { "elbow.bend": { ease: "bezier", out: [0.3, [60, 0]] } } }, { at: 1, "elbow.bend": [90, 90] }] };
  const [r, l] = E.playMove(pair, {}, 0.2)["elbow.bend"];
  assert.ok(r > l + 10, `the right side's handle pulled up: ${r} vs ${l}`);
});

test("the shoulder (a ball joint) goes on as its own curve says, not the key's", () => {
  const S = "shoulder.forward", sh = (v, ease) => ({ [S]: [v, v], "shoulder.out": [10, 10], curve: { [S]: { ease }, "shoulder.out": { ease } } });
  const m = (ease) => ({ id: `ball-${ease}`, loop: 2, keys: [{ at: 0, ...sh(0, ease) }, { at: 1, ...sh(90, ease) }] });
  const v = (ease, t) => E.playMove(m(ease), {}, t)[S][0];
  const go = (ease, t) => (v(ease, t + 1e-4) - v(ease, t - 1e-4)) / 2e-4;
  assert.ok(Math.abs(v("hold", 0.9)) < 1e-6, `hold: still at the first key (${v("hold", 0.9)})`);
  // (steady along its arc: as fast leaving the key as halfway, not from a stop)
  assert.ok(Math.abs(go("linear", 0.02) - go("linear", 0.5)) < 0.05 * go("linear", 0.5) && go("linear", 0.02) > 45, `linear: steady from the key (${go("linear", 0.02).toFixed(1)} vs ${go("linear", 0.5).toFixed(1)}°/s)`);
  assert.ok(Math.abs(go("smooth", 0.0001)) < 2, "ease: from a stop");
});

test("each side of a key its own: eases in from the left, leaves straight to the right", () => {
  const m = { id: "sides", loop: 3, keys: [{ at: 0, [N]: 0 }, { at: 1, [N]: 30, curve: { [N]: { left: "smooth", right: "linear" } } }, { at: 2, [N]: 0 }] };
  assert.ok(Math.abs(speed(m, 0.999)) < 0.5, `arrives from a stop (${speed(m, 0.999).toFixed(2)}°/s)`);
  // (the next key arrives as this one leaves: linear, so a straight line down to it)
  assert.ok(Math.abs(speed(m, 1.001) + 30) < 0.5 && Math.abs(at(m, 1.5) - 15) < 1e-6, `leaves steadily (${speed(m, 1.001).toFixed(2)}°/s, ${at(m, 1.5)})`);
  // the other way round: arrives straight, leaves easing (and the next key, arriving smooth, stops)
  const m2 = { ...m, id: "sides2", keys: [m.keys[0], { at: 1, [N]: 30, curve: { [N]: { left: "linear", right: "smooth" } } }, m.keys[2]] };
  assert.ok(Math.abs(speed(m2, 1.001)) < 0.5, "leaves from a stop");
  assert.ok(Math.abs(speed(m2, 0.999) - speed(m2, 0.9)) > 1, "arrives with speed");
});

test("auto round the loop: the short way", () => {
  const S = "shoulder.forward";
  const m = { id: "wrap", loop: 2, keys: [{ at: 0, [S]: [170, 170], ease: "auto" }, { at: 1, [S]: [-170, -170], ease: "auto" }] };
  const v = E.playMove(m, {}, 0.5)[S];
  assert.ok(v.every((x) => Math.abs(Math.abs(x) - 180) < 1e-6), `halfway: straight up (${v})`);
});
