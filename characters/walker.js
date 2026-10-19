// Following a routine: a list of steps, go(x, z, act) = walk / swim / ride there, stay(secs, x, z, act, face, pose)
// = do something on the spot (see engine/islands/kit.js), played in a loop. Shared by the two of us on an outing
// (engine/islands/view.js) and by the islands' locals that have a routine (npc(…, { routine }) in engine/islands/kit.js).
// Also the things a character can carry on an outing (a bike, a beer, a racket…).
import * as THREE from "three";
import { box, cyl, rod, group, mat } from "../core/kit.js";
import { poseFor, blendPose, applyPose } from "./character.js";

const PI = Math.PI;
const turn = (from, to, k) => from + ((((to - from) % (2 * PI)) + 3 * PI) % (2 * PI) - PI) * k;

/** Someone who follows steps: character c (from buildCharacter), extra = their things to carry (addProps), or null. */
export function makeWalker(c, { seed = 0.5, extra = null } = {}) {
  return { c, extra, cur: poseFor("idle", "stand", 0, 0), seed, blink: 2, twitch: 3, phase: 0, steps: [], si: 0, wt: 0, pos: new THREE.Vector3(), rot: 0 };
}
/** Start a routine at step si: they're put right there, facing the step's way if it has one. */
export function startWalker(w, steps, si = 0) {
  w.steps = steps;
  w.si = si;
  w.wt = 0;
  const st = steps[si], [x, z, y] = st.to || st.at;
  w.pos.set(x, y, z);
  if (st.face != null) w.rot = st.face;
  w.c.root.position.copy(w.pos);
  w.c.root.rotation.y = w.rot;
}
/**
 * One frame: walk / swim / ride to the next point, or do something on the spot; then pose them.
 * props = what they carry when the step doesn't say (the island's). Returns the step they're on now.
 */
export function stepWalker(w, t, dt, { props = null } = {}) {
  let st = w.steps[w.si], moving = false;
  if (st.to) {
    const [x, z, y] = st.to;
    const dx = x - w.pos.x, dz = z - w.pos.z, d = Math.hypot(dx, dz), step = st.speed * dt;
    if (d <= step + 1e-4) { w.pos.set(x, y, z); w.si = (w.si + 1) % w.steps.length; w.wt = 0; }
    else {
      w.pos.x += (dx / d) * step; w.pos.z += (dz / d) * step;
      w.pos.y += (y - w.pos.y) * Math.min(1, step / d);
      w.rot = turn(w.rot, st.face ?? Math.atan2(dx, dz), Math.min(1, dt * 8));
      moving = true;
    }
  } else {
    const [x, z, y] = st.at, k = Math.min(1, dt * 6);
    w.pos.x += (x - w.pos.x) * k; w.pos.z += (z - w.pos.z) * k; w.pos.y += (y - w.pos.y) * k;
    if (st.face != null) w.rot = turn(w.rot, st.face, Math.min(1, dt * 5));
    w.wt += dt;
    if (w.wt >= st.wait) { w.si = (w.si + 1) % w.steps.length; w.wt = 0; }
  }
  st = w.steps[w.si];
  w.c.root.position.copy(w.pos);
  w.c.root.rotation.y = w.rot;
  if (moving) w.phase += dt * 7;
  blendPose(w.cur, poseFor(st.act, st.pose || "stand", t, w.seed), Math.min(1, dt * (moving ? 12 : 7)));
  applyPose(w.c, w.cur, w, t, dt, { walking: moving && st.act === "walk" });
  // what they carry: this step's things, else the default ones
  if (w.extra) {
    const want = new Set(st.props || props || []);
    for (const [name, v] of Object.entries(w.extra)) [].concat(v).forEach((o) => { o.visible = want.has(name); });
  }
  w.c.props.book.visible = st.act === "read";
  w.c.props.spoon.visible = w.c.props.knife.visible = false;
  return st;
}

// Things they carry on an outing (made once per character, shown per island / step).
// Their names are what props: [...] and stay(…, props) use: bike, dumbbells, beer, cup, bottle, can, bags, racket, backpack.
export function addProps(c) {
  const p = {};
  p.bike = group(c.root, 0, 0, 0);
  const frame = "#E0473A";
  for (const z of [-0.5, 0.5]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 8, 24), mat("#22262A"));
    w.rotation.y = PI / 2; w.position.set(0, 0.33, z); w.castShadow = true; p.bike.add(w);
  }
  rod(p.bike, [0, 0.33, -0.5], [0, 0.74, -0.12], 0.02, frame);
  rod(p.bike, [0, 0.74, -0.12], [0, 0.33, 0], 0.02, frame);
  rod(p.bike, [0, 0.33, 0], [0, 0.85, 0.38], 0.02, frame);
  rod(p.bike, [0, 0.33, -0.5], [0, 0.33, 0], 0.016, frame);
  rod(p.bike, [0, 0.85, 0.38], [0, 0.33, 0.5], 0.02, frame);
  rod(p.bike, [-0.22, 0.95, 0.4], [0.22, 0.95, 0.4], 0.016, "#2F3A40");
  rod(p.bike, [0, 0.85, 0.38], [0, 0.95, 0.4], 0.016, "#2F3A40");
  box(p.bike, 0.12, 0.04, 0.22, "#2F3A40", 0, 0.74, -0.14, { r: 0.02 });
  p.dumbbells = c.arms.map((a) => {
    const d = group(a.hand, 0, -0.05, 0);
    rod(d, [-0.1, 0, 0], [0.1, 0, 0], 0.014, "#7D868E");
    for (const x of [-0.1, 0.1]) cyl(d, 0.05, 0.05, 0.05, "#2F3A40", x, -0.025, 0, { seg: 10 }).rotation.z = PI / 2;
    return d;
  });
  p.beer = group(c.arms[1].hand, 0, -0.06, 0.04);
  cyl(p.beer, 0.05, 0.05, 0.13, "#E8A33A", 0, -0.065, 0, { seg: 12 });
  cyl(p.beer, 0.052, 0.052, 0.03, "#FFFFFF", 0, 0.065, 0, { seg: 12 });
  p.cup = group(c.arms[1].hand, 0, -0.06, 0.04);
  cyl(p.cup, 0.04, 0.035, 0.09, "#FFFFFF", 0, -0.045, 0, { seg: 12 });
  p.bottle = group(c.arms[1].hand, 0, -0.06, 0.04);
  cyl(p.bottle, 0.035, 0.035, 0.18, "#5FB6D9", 0, -0.09, 0, { seg: 10 });
  p.can = group(c.arms[1].hand, 0, -0.08, 0.06);
  cyl(p.can, 0.08, 0.07, 0.16, "#5DAA68", 0, -0.12, 0, { seg: 12 });
  rod(p.can, [0, -0.02, 0.06], [0, -0.06, 0.25], 0.012, "#5DAA68");
  p.bags = c.arms.map((a, i) => {
    const b = group(a.hand, 0, -0.08, 0);
    box(b, 0.18, 0.2, 0.08, i ? "#E8B04B" : "#C95C93", 0, -0.22, 0, { r: 0.01 });
    rod(b, [-0.05, -0.02, 0], [0.05, -0.02, 0], 0.006, "#2F3A40");
    return b;
  });
  p.racket = group(c.arms[1].hand, 0, -0.06, 0.03); // tennis
  rod(p.racket, [0, 0, 0], [0, -0.26, 0.02], 0.016, "#2F3A40");
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.12, 20), mat("#F4F1E8", { transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  strings.position.set(0, -0.4, 0.03); p.racket.add(strings);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.014, 6, 24), mat("#E0473A"));
  rim.position.set(0, -0.4, 0.03); rim.castShadow = true; p.racket.add(rim);
  p.backpack = group(c.torso, 0, 0.05, -0.17);
  box(p.backpack, 0.28, 0.32, 0.14, "#D2694D", 0, 0, -0.04, { r: 0.05 });
  for (const v of Object.values(p)) [].concat(v).forEach((o) => { o.visible = false; });
  return p;
}
