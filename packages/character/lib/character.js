// The characters: big heads on thin necks, after the drawings. Everyone is the same body (torso, neck, arms, legs,
// shoes) on the same skeleton (engine/content/skeletons/body.json: its bones and the ways they turn); what makes them
// an animal and what they wear comes from the wardrobe (engine/registry.js; the starter pack's items are one file each
// in engine/content/wardrobe/, guide: its README.md). And how they move: poses, animations (data only: the files in
// engine/content/moves/), blending, breathing, blinking.
//
import * as THREE from "three";
import { box, cyl, sphere, rod, group, mat, disposeTree, sharedGeometry } from "./engine.js";
import { KIT, headTools, topTools, hatTools, PI, INK, THIGH, SHIN, capsule, ball, shade, lum } from "./wardrobe-kit.js";
import { normalizeLook, lookKey, animalOf, TOPS, PANTS, HATS, ACCS, wornExtras, itemColor } from "./engine.js";
import { MOVES, CAST, SKELETONS, CHANNELS } from "./engine.js";
import { restPose, toward, wrapAngle } from "./engine.js";
import { markSpring, springsOf, stepSprings } from "./rig.js";

export const HIP = THIGH + SHIN; // standing hip height
const TRIMS = { "#3D6FC4": "#2F5AA6", "#D2453A": "#B23A30" }; // the drawings' cuffs
const find = (list, id) => list.find((x) => x.id === id) || list[0];

// Which item made each mesh, as userData.part ("hat:wizard", "top:suit"…): the dev page (npm run dev) shows it
// when you click a piece, with a link to its code. Tags whatever is new since the last call.
function tagParts(root, part, seen) {
  root.traverse((o) => { if (o.isMesh && !seen.has(o)) { seen.add(o); o.userData.part = part; } });
}

/**
 * Build a character. kind = who it is (one of the cast, "cat", or anyone: a guest id, "local"), look = engine/looks.js
 * (missing = kind's default). This is the body every character shares (torso, neck, arms, legs, shoes); what makes it
 * an animal and what it wears comes from the wardrobe's items, each given the toolkit (wardrobe-kit.js).
 */
export function buildCharacter(parent, kind, lookIn) {
  const L = normalizeLook(lookIn, kind);
  const fur = L.fur, animal = animalOf(L.animal), top = find(TOPS, L.top);
  const trousers = find(PANTS, top.hidesTrousers ? "skirt" : L.pants);   // a dress: bare legs, whatever the trousers
  const trim = TRIMS[L.topColor] || shade(L.topColor, 0.82);
  const sleeves = top.sleeves;
  const paw = animal.paws || fur;
  const root = group(parent, 0, 0, 0);
  const bones = buildBones(root, SKELETONS.body);
  const body = bones.body, torso = bones.spine;
  body.position.y = HIP;

  // ── top (wardrobe/tops): the body, the hem and the collar, then what makes each one (its build) ──
  box(torso, 0.36, 0.46, 0.22, L.topColor, 0, -0.04, 0, { r: 0.09 });
  if (top.hem !== false) box(torso, 0.37, 0.05, 0.23, trim, 0, -0.06, 0, { r: 0.02 });
  const [cr, ct] = top.collar || [0.06, 0.018];
  const collar = new THREE.Mesh(sharedGeometry(`torus ${cr} ${ct} 8 20`, () => new THREE.TorusGeometry(cr, ct, 8, 20)), mat(trim));
  collar.rotation.x = PI / 2;
  collar.position.y = 0.42;
  torso.add(collar);
  let skirt = top.build?.({ torso, body, L, trim }, { ...KIT, ...topTools(torso) }) || null;
  const seen = new Set();
  tagParts(root, `top:${L.top}`, seen);

  // ── neck + head (wardrobe/animals: ears, nose, everything that makes the animal) ──
  cyl(bones.neck, 0.035, 0.04, 0.12, fur, 0, 0, 0, { seg: 10 });
  const head = bones.head;
  head.scale.setScalar(1.35); // big heads, like the drawings
  const skull = sphere(head, 0.17, fur, 0, -0.02, 0, { seg: 24 }); // (kit spheres sit on y: centre 0.15)
  skull.scale.set(...(animal.skull || [1, 1, 0.9]));
  // eyes: solid black; on dark fur (and some faces, shinyEyes) blacker and shiny so they still show
  const shiny = animal.shinyEyes || lum(fur) < 0.3;
  const eyeMat = shiny ? mat("#050505", { roughness: 0.25 }) : mat(INK);
  const face = { ears: [], earMotion: "twitch", eyes: [0.062, 0.16, 0.152], hatY: 0.3 }; // what head() can change
  animal.head({ head, fur, out: face }, { ...KIT, ...headTools(head, fur, eyeMat, face) });
  const [ex, ey, ez] = face.eyes;
  const eyes = [-1, 1].map((s) => {
    const e = sphere(head, 0.034, null, s * ex, ey - 0.034, ez - 0.017, { m: eyeMat, seg: 12, shadow: false });
    e.scale.set(0.8, 1.15, 0.5);
    return e;
  });
  const ears = face.ears;
  tagParts(root, `head:${L.animal}`, seen);

  // ── arms: shoulder → elbow → hand (sleeves: the top's "long" | "short" | "none") ──
  const arms = [-1, 1].map((s, j) => {
    const shoulder = bones.shoulder[j];
    const long = sleeves === "long";
    if (sleeves === "short") {
      capsule(shoulder, 0.064, 0.05, L.topColor, 0, -0.05, 0);   // short sleeve
      capsule(shoulder, 0.045, 0.17, paw, 0, -0.13, 0);
    } else if (sleeves === "none") {
      ball(shoulder, 0.05, paw, 0, -0.01, 0);
      capsule(shoulder, 0.045, 0.17, paw, 0, -0.12, 0);
    } else capsule(shoulder, 0.055, 0.17, L.topColor, 0, -0.12, 0);
    const elbow = bones.elbow[j];
    capsule(elbow, long ? 0.05 : 0.042, 0.14, long ? L.topColor : paw, 0, -0.09, 0);
    if (long) cyl(elbow, 0.056, 0.056, 0.05, trim, 0, -0.21, 0, { seg: 12 });
    top.sleeve?.({ shoulder, elbow, L }, KIT);
    const hand = bones.wrist[j];
    sphere(hand, 0.05, paw, 0, -0.04, 0, { seg: 12 });
    return { shoulder, elbow, hand, s };
  });
  tagParts(root, `arms:${L.top}`, seen);

  // ── legs: hip → knee → shoe (wardrobe/trousers: leg() below the knee, hips() for skirts and bibs) ──
  const legs = [-1, 1].map((s, j) => {
    const hip = bones.hip[j];
    capsule(hip, trousers.thin ? 0.072 : 0.085, 0.2, trousers.bareThighs ? paw : L.pantsColor, 0, -0.15, 0);
    const knee = bones.knee[j];
    const bare = (from = 0.04) => cyl(knee, 0.05, 0.06, SHIN - from, paw, 0, -SHIN + from, 0, { seg: 12 });
    trousers.leg({ knee, L, paw, bare }, KIT);
    const shoe = bones.ankle[j];
    box(shoe, 0.13, 0.08, 0.24, "#F4F1E8", 0, 0, 0.04, { r: 0.04 });
    box(shoe, 0.135, 0.02, 0.245, "#B8B2A8", 0, 0, 0.04, { r: 0.008 });
    return { hip, knee, shoe, s };
  });
  tagParts(root, `legs:${trousers.id}`, seen);
  if (!top.hidesTrousers) skirt = trousers.hips?.({ torso, body, L }, KIT) || skirt;
  tagParts(root, `pants:${L.pants}`, seen);

  // ── tail (wardrobe/animals: tail(), on the hips pointing back) ──
  let tail = null;
  if (animal.tail) {
    tail = group(body, 0, 0.04, -0.1);
    const W = { speed: 1.4, amp: 0.15 };   // how it wags: tail() can change it
    animal.tail({ t: tail, fur, W }, KIT);
    tail.userData.wag = W;
  }
  tagParts(root, `tail:${L.animal}`, seen);

  // ── props they hold (shown per activity) ──
  const props = {};
  props.book = group(torso, 0, 0.08, 0.3);
  props.book.rotation.x = -0.9;
  box(props.book, 0.2, 0.012, 0.26, CAST[kind]?.book || "#3D6FC4", 0, -0.008, 0, { r: 0.004 });
  for (const s of [-1, 1]) box(props.book, 0.095, 0.014, 0.24, "#FBF7EE", s * 0.05, 0.002, 0, { r: 0.003 }).rotation.z = s * -0.08;
  props.spoon = group(arms[1].hand, 0, -0.05, 0.02);
  rod(props.spoon, [0, 0, 0], [0, -0.03, 0.22], 0.008, "#C79A6B");
  props.knife = group(arms[1].hand, 0, -0.05, 0.02);
  box(props.knife, 0.012, 0.03, 0.16, "#B8C2C8", 0, -0.015, 0.1, { r: 0.004 });
  props.glass = group(arms[1].hand, 0, -0.07, 0.05);
  const glassM = mat("#E9F4F8", { transparent: true, opacity: 0.6, roughness: 0.1 });
  cyl(props.glass, 0.03, 0.03, 0.006, null, 0, -0.1, 0, { m: glassM, seg: 12, shadow: false });
  cyl(props.glass, 0.006, 0.006, 0.07, null, 0, -0.1, 0, { m: glassM, seg: 6, shadow: false });
  cyl(props.glass, 0.038, 0.022, 0.06, "#B23A4A", 0, -0.03, 0, { seg: 12, shadow: false });
  for (const p of Object.values(props)) p.visible = false;
  tagParts(root, "props", seen);

  const c = { kind, look: L, key: lookKey(L), root, bones, body, torso, head, eyes, ears, earMotion: face.earMotion, tail, arms, legs, props, skirt, hatY: face.hatY, eyeAt: face.eyes };
  // ── hat (wardrobe/hats): on top of the skull; build() may return something that spins (the propeller). A hat with
  // its own `colors` gets the one chosen (color); any other hat in look.hatColor is tinted all over (a costume's) ──
  const hat = find(HATS, L.hat);
  c.spin = null;
  if (hat.build) {
    const g = group(head, 0, face.hatY, 0);
    c.spin = hat.build({ g, L, y: face.hatY, color: itemColor(hat, L.hatColor) }, { ...KIT, ...hatTools(g) }) || null;
    if (L.hatColor && !hat.colors) tintHat(g, L.hatColor);
  }
  tagParts(root, `hat:${L.hat}`, seen);
  // ── extras (wardrobe/extras): as many as the look wears (look.acc, look.accs), each in its colour if it has some
  // (look.accColors); build() may return what flaps (the wings) ──
  c.flap = null;
  for (const id of wornExtras(L)) {
    const acc = find(ACCS, id);
    const flap = acc.build?.({ c, L, eye: face.eyes, color: itemColor(acc, L.accColors?.[id]) }, KIT);
    if (flap?.length) c.flap = [...(c.flap || []), ...flap];
    tagParts(root, `acc:${id}`, seen);
  }
  // ── springs (phase 10): the tail and the ears swing, as the skeleton's springs say (the animal's springs: its own);
  // and whatever a wardrobe item marked with kit.spring (a tie, a scarf, a balloon) ──
  const soft = { ...SKELETONS.body?.springs }, own = animal.springs || {};
  for (const k of Object.keys(own)) soft[k] = own[k] === false ? false : { ...soft[k], ...own[k] };
  if (tail && soft.tail) markSpring(tail, soft.tail);
  if (soft.ears) for (const e of ears) if (!e.userData.spring) markSpring(e, soft.ears);
  root.traverse((o) => { o.userData.character = kind; });
  c.springs = springsOf(root);
  return c;
}
/** A hat in another colour (look.hatColor): every part of it in that colour, lighter and darker as it was made. */
function tintHat(g, color) {
  const want = new THREE.Color(color).getHSL({}), was = {};
  g.traverse((m) => {
    if (!m.isMesh || !m.material?.color) return;
    m.material.color.getHSL(was);
    m.material = m.material.clone();   // (the kit's materials are shared)
    m.material.color.setHSL(want.h, want.s, Math.min(0.94, Math.max(0.06, want.l + (was.l - 0.5) * 0.35)));
  });
}
/**
 * The skeleton's bones as groups under root, by id (a pair: [their right, their left]); each one knows what it is
 * (userData.bone: { id, j }) and turns in its own order. Everything of the body hangs on one of them.
 */
function buildBones(root, sk) {
  const bones = {};
  for (const b of sk.bones) {
    const one = (s, j) => {
      const up = b.parent ? bones[b.parent] : root, [x, y, z] = b.at || [0, 0, 0];
      const g = group(Array.isArray(up) ? up[j] : up, x * s, y, z);
      g.rotation.order = b.order || "XYZ";
      g.userData.bone = { id: b.id, j };
      return g;
    };
    bones[b.id] = b.pair ? [one(-1, 0), one(1, 1)] : one(1, undefined);
  }
  return bones;
}
/** Take a character out of the scene and free what is only theirs (shared geometries and materials stay, see kit.js). */
export function disposeCharacter(c) {
  c.root.parent?.remove(c.root);
  disposeTree(c.root);
}

// ── Poses: every channel of the skeleton (CHANNELS: "shoulder.forward", "head.nod", "body.up"…) in its friendly
// numbers (degrees, + = raise / bend; body.up: the hips' height in metres); pairs are [their right, their left]. ──
/** Standing, or sitting on a chair / sofa, or lying in bed, doing nothing (the skeleton's rest poses). */
export function basePose(pose) {
  return restPose(SKELETONS.body, pose);
}
/** The pose for an activity at time t: its animation (engine/content/moves/), or idle's if there's none of that name. */
export function poseFor(act, pose, t, seed) {
  const mv = MOVES[act] || MOVES.idle;
  return mv ? playMove(mv, basePose(pose), t, seed) : basePose(pose);
}
/** Walking, at phase (radians, one stride = 2π): the walk animation, in step with the feet. */
export function walkPose(phase) {
  const mv = MOVES.walk;
  return poseFor("walk", "stand", mv ? (phase / (2 * PI)) * (mv.loop || 1) : 0, 0);
}
/** What they hold doing act (the animation's holds: ["book"]): shown, the others hidden. */
export function showHolds(c, act) {
  const holds = MOVES[act]?.holds || [];
  for (const [name, o] of Object.entries(c.props)) o.visible = holds.includes(name);
}
/** The things an animation can say they hold (holds: […]), on everyone. */
export const HOLDS = { book: ":book-open: A book", spoon: ":utensils: A spoon", knife: ":utensils: A knife", glass: ":wine: A glass" };

// ── Animations (engine/content/moves/, the editor's 🕺 Moves): key poses, blended in a loop, plus waves on top ──
/** A pose's value of a channel, as an animation writes it (base: the pose it starts from; body.up is from there). */
export function channelOf(p, name, base) {
  const v = p[name];
  if (CHANNELS[name]?.add) return v - base[name];
  return Array.isArray(v) ? [...v] : v;
}
const smooth = (f) => f * f * (3 - 2 * f);
const EASE = { smooth, linear: (f) => f, hold: () => 0 };
const tracks = new WeakMap();   // move → { channel: its keys, by time }

// ── A ball joint (the skeleton's bone says ball: true, like the shoulder), blended as a rig does, in swing and twist:
// where it points (the arm) goes along the shortest arc from one key to the next, and its twist (round the arm) on its
// own, the short way, not each number on its own (that bends the path: 20–50° off for a cheer). Where it points is
// measured from straight out to the side, so the one place that can't be told apart is pointing into the chest. ──
const D2R_ = PI / 180;
const ballsOf = new WeakMap();   // skeleton → [{ id, order, names }]
function balls() {
  const sk = SKELETONS.body;
  if (!sk) return [];
  let out = ballsOf.get(sk);
  if (!out) {
    out = sk.bones.filter((b) => b.ball).map((b) => {
      // (which way it points at rest: to the bone it carries, else down)
      const kid = sk.bones.find((c) => c.parent === b.id), at = kid?.at || [0, -1, 0];
      return { id: b.id, order: b.order || "XYZ", pair: !!b.pair, side: Math.sign(b.at?.[0] || 0) || 1,
        rest: new THREE.Vector3(...at).normalize(),
        names: Object.keys(b.axes || {}).map((a) => `${b.id}.${a}`).filter((n) => CHANNELS[n]?.turn && !CHANNELS[n].add) };
    });
    ballsOf.set(sk, out);
  }
  return out;
}
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _e = new THREE.Euler();
const sideSign = (c, s) => c.k * (c.mirror ? s : 1);
// its numbers ({ channel: degrees }) → its turn (s: −1 their right, +1 their left)
function ballQuat(b, vals, s, q) {
  const r = { x: 0, y: 0, z: 0 };
  for (const n of b.names) r[CHANNELS[n].turn] = (vals[n] || 0) * sideSign(CHANNELS[n], s) * D2R_;
  return q.setFromEuler(_e.set(r.x, r.y, r.z, b.order));
}
// a turn → its numbers: of the two ways to write it, the one nearest `near`
function ballValues(b, q, s, near) {
  _e.setFromQuaternion(q, b.order);
  const one = { x: _e.x, y: _e.y, z: _e.z }, two = {}, mid = b.order[1].toLowerCase();
  for (const ax of "xyz") two[ax] = ax === mid ? PI - one[ax] : one[ax] + PI;
  const vals = (r) => Object.fromEntries(b.names.map((n) => [n, wrapAngle(r[CHANNELS[n].turn] / D2R_ / sideSign(CHANNELS[n], s))]));
  const A = vals(one), B = vals(two);
  const off = (V) => b.names.reduce((d, n) => d + Math.abs(wrapAngle(V[n] - near[n])), 0);
  return off(A) <= off(B) ? A : B;
}
// a turn → { d: where it points, tw: its twist round that (radians) } (s: the side)
const _ref = new THREE.Vector3(), _qr = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _qt = new THREE.Quaternion();
function outward(b, s) {   // (straight out to the side, and the turn that points it there)
  _ref.set(b.side * (b.pair ? s : 1), 0, 0);
  return _qr.setFromUnitVectors(b.rest, _ref);
}
function swingTwist(b, q, s) {
  const qref = outward(b, s).clone(), d = b.rest.clone().applyQuaternion(q);
  _qs.setFromUnitVectors(_ref, d).multiply(qref);                 // pointing at d, no twist
  _qt.copy(_qs).invert().multiply(q);                             // what's left: a twist round the rest way
  const tw = 2 * Math.atan2(_qt.x * b.rest.x + _qt.y * b.rest.y + _qt.z * b.rest.z, _qt.w);
  return { d, tw };
}
function fromSwingTwist(b, d, tw, s, q) {
  const qref = outward(b, s);
  return q.setFromUnitVectors(_ref, d).multiply(qref).multiply(_qt.setFromAxisAngle(b.rest, tw));
}
/** A ball joint from `from` to `to` ({ channel: degrees }) by f (0…1): where it points along the shortest arc, its twist the short way. */
export function ballToward(b, from, to, f, s) {
  const A = swingTwist(b, ballQuat(b, from, s, _qa), s), B = swingTwist(b, ballQuat(b, to, s, _qb), s);
  const d = A.d.clone().applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(A.d, B.d), f));
  const tw = toward(A.tw / D2R_, B.tw / D2R_, f, true) * D2R_;
  fromSwingTwist(b, d, tw, s, _qa);
  const near = Object.fromEntries(b.names.map((n) => [n, toward(from[n] || 0, to[n] || 0, f, true)]));
  return ballValues(b, _qa, s, near);
}
// a channel's value at time `time` in its keys (wrapping round the loop of length L)
// ── A joint's curve at a key, on each side: how it leaves (right: curve[joint].right, else .ease, else the key's
// ease, else "smooth") and how it arrives (left: curve[joint].left, else as the key before leaves). Each side is the
// curve's slope there: linear: straight at the key on that side; smooth (ease): flat, a stop; auto: through the keys
// around (Catmull-Rom); bezier: its handle (curve[joint].out leaving, .in arriving: [seconds, value], a pair's value
// [their right, their left]). hold (leaving only): stays, then jumps. Both sides linear: a straight line; both smooth:
// eases in and out ──
export const CURVES = ["hold", "linear", "smooth", "auto", "bezier"];
export const curveOf = (k, name) => k.curve?.[name]?.right ?? k.curve?.[name]?.ease ?? k.ease ?? "smooth";
/** How a joint arrives at key k (its left side), from key prev before it. */
export const curveIn = (k, prev, name) => k.curve?.[name]?.left ?? curveOf(prev, name);
const flowing = (mode) => mode === "auto" || mode === "bezier";
const sideOf = (v, j) => (j < 0 ? v : v?.[j]);
// how fast it goes through key i (value per second): from the key before to the one after, round the loop
export function slopeAt(ks, i, name, j, L) {
  const n = ks.length;
  if (n < 2) return 0;
  const k = ks[i], p = ks[(i - 1 + n) % n], q = ks[(i + 1) % n];
  const back = ((k.at - p.at + L) % L) || L, on = ((q.at - k.at + L) % L) || L;
  let vp = sideOf(p[name], j), vq = sideOf(q[name], j);
  const vk = sideOf(k[name], j);
  if (CHANNELS[name]?.loop) { vp = vk - wrapAngle(vk - vp); vq = vk + wrapAngle(vq - vk); }
  return (vq - vp) / (back + on);
}
// a key's handle ("in" | "out") of a joint, side j, as [seconds, value] (none given: as auto would go)
export function handleOf(ks, i, name, j, which, L) {
  const k = ks[i], h = k.curve?.[name]?.[which], n = ks.length;
  const other = which === "out" ? ks[(i + 1) % n] : ks[(i - 1 + n) % n];
  const span = (which === "out" ? ((other.at - k.at + L) % L) : ((k.at - other.at + L) % L)) || L;
  if (h) {
    const dt = which === "out" ? Math.max(0, Math.min(span, h[0])) : Math.max(-span, Math.min(0, h[0]));
    return [dt, Array.isArray(h[1]) ? h[1][j < 0 ? 0 : j] : h[1]];
  }
  const m = slopeAt(ks, i, name, j, L), dt = (which === "out" ? 1 : -1) * span / 3;
  return [dt, m * dt];
}
function bezierAt(x, x1, y1, x2, y2, x3, y0, y3) {   // (x from 0 to x3, monotone: the u where it's x)
  let lo = 0, hi = 1, u = x / x3;
  for (let n = 0; n < 30; n++) {
    const xu = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u * x3;
    if (xu < x) lo = u; else hi = u;
    u = (lo + hi) / 2;
  }
  return (1 - u) ** 3 * y0 + 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3 * y3;
}
// (0 … 1 between two keys with slopes ma, mb at its ends (in "the whole way per segment"): a cubic Hermite)
const hermite = (s, va, ma, vb, mb) => (2 * s ** 3 - 3 * s * s + 1) * va + (s ** 3 - 2 * s * s + s) * ma + (-2 * s ** 3 + 3 * s * s) * vb + (s ** 3 - s * s) * mb;
// a side's slope in "the whole way per segment" when it isn't drawn by hand: linear 1, smooth 0
const TIMING = { linear: 1, smooth: 0 };
function keyedAt(ks, name, time, L, timing = false, use = null) {
  const n = ks.length;
  let i = ks.findIndex((k) => k.at > time);
  if (i < 0) i = 0;
  const ib = i, ia = (i - 1 + n) % n, b = ks[ib], a = ks[ia];
  const span = ((b.at - a.at + L) % L) || L, x = ((((time - a.at) % L) + L) % L), s = x / span;
  const out = use ? use(a, "out") : curveOf(a, name), inn = use ? use(b, "in", a) : curveIn(b, a, name);
  // (timing only: how far from a to b, for what goes as a whole: a ball joint)
  const f = n < 2 || out === "hold" ? 0 : flowing(out) || flowing(inn) ? s : hermite(s, 0, TIMING[out] ?? 0, 1, TIMING[inn] ?? 0);
  if (timing) return { a, b, f, flows: flowing(out) || flowing(inn) };
  const loop = CHANNELS[name].loop;   // (a joint round the loop: the short way)
  const one = (j) => {
    const va = sideOf(a[name], j), vb0 = sideOf(b[name], j);
    if (n < 2 || out === "hold") return va;
    const vb = loop ? va + wrapAngle(vb0 - va) : vb0;
    // each side's slope (value a second): linear straight at the other key, smooth flat, auto through the keys around
    const slope = (type, at) => (type === "linear" ? (vb - va) / span : type === "smooth" ? 0 : slopeAt(ks, at, name, j, L));
    let v;
    if (out !== "bezier" && inn !== "bezier") v = hermite(s, va, slope(out, ia) * span, vb, slope(inn, ib) * span);
    else {
      const [ox, oy] = out === "bezier" ? handleOf(ks, ia, name, j, "out", L) : [span / 3, slope(out, ia) * span / 3];
      const [ix, iy] = inn === "bezier" ? handleOf(ks, ib, name, j, "in", L) : [-span / 3, -slope(inn, ib) * span / 3];
      v = bezierAt(x, ox, va + oy, span + ix, vb + iy, span, va, vb);
    }
    return loop ? wrapAngle(v) : v;
  };
  return { a, b, f, v: Array.isArray(a[name]) ? a[name].map((_, j) => one(j)) : one(-1) };
}
/**
 * Pose p (from basePose) at time t of animation mv: each channel blended between the keys that set it (its curve: a
 * key's ease, or curve[channel].ease: "smooth" (the default), "linear", "hold", "auto", "bezier"), then its waves added on top (a sway:
 * { joint, amp, period (s), phase (0 … 1) }). seed: where in the loop they are (0 … 1), so a crowd isn't in step.
 */
export function playMove(mv, p, t, seed = 0) {
  const L = mv.loop || 2, at = t + seed * L, time = at % L < 0 ? (at % L) + L : at % L;   // (not ((x % L) + L) % L: 0.502 would come out a hair early)
  let tr = tracks.get(mv);
  if (!tr) {
    tr = {};
    const keys = [...(mv.keys || [])].sort((a, b) => a.at - b.at);
    for (const name of Object.keys(CHANNELS)) { const ks = keys.filter((k) => k[name] !== undefined); if (ks.length) tr[name] = ks; }
    tracks.set(mv, tr);
  }
  const before = {};   // (what the pose had: a ball joint's numbers no key sets)
  for (const b of balls()) for (const n of b.names) before[n] = p[n];
  for (const [name, ks] of Object.entries(tr)) {
    const { v } = keyedAt(ks, name, time, L);
    p[name] = CHANNELS[name].add ? p[name] + v : v;
  }
  // a ball joint: between the keys that set any of its ways, one turn (each way at those keys: its own track's)
  for (const b of balls()) {
    const own = b.names.filter((n) => tr[n]);
    if (!own.length) continue;
    const ks = [...new Set(own.flatMap((n) => tr[n]))].sort((x, y) => x.at - y.at);
    if (ks.length < 2) continue;
    // (how it leaves a key and arrives at the next: its own curve, the first of its numbers that key sets says;
    // shaped by hand (auto, bezier) on either side: each number as its curve says)
    const first = (k) => b.names.find((n) => k[n] !== undefined) || b.names[0];
    const ballCurve = (k, side, prev) => (side === "out" ? curveOf(k, first(k)) : curveIn(k, prev, first(k)));
    const { a, b: nb, f, flows } = keyedAt(ks, "__ball", time, L, true, ballCurve);
    if (flows) continue;
    const at = (k, n) => (k[n] !== undefined ? k[n] : tr[n] ? keyedAt(tr[n], n, k.at, L).v : before[n]);
    for (const j of b.pair ? [0, 1] : [-1]) {
      const pick = (k) => Object.fromEntries(b.names.map((n) => { const v = at(k, n); return [n, j < 0 ? v : v?.[j]]; }));
      const v = ballToward(b, pick(a), pick(nb), f, j === 0 ? -1 : 1);
      for (const n of b.names) { if (j < 0) p[n] = v[n]; else (p[n] = Array.isArray(p[n]) ? [...p[n]] : [0, 0])[j] = v[n]; }
    }
  }
  for (const w of mv.waves || []) {
    if (!CHANNELS[w.joint] || !w.period) continue;
    const s = Math.sin(2 * PI * (at / w.period + (w.phase || 0)));
    const v = p[w.joint], round = CHANNELS[w.joint].loop ? wrapAngle : (x) => x;
    if (Array.isArray(v)) p[w.joint] = v.map((x, j) => round(x + [].concat(w.amp)[Array.isArray(w.amp) ? j : 0] * s));
    else p[w.joint] = round(v + (Array.isArray(w.amp) ? w.amp[0] : w.amp) * s);
  }
  return p;
}
/** Blend pose `cur` towards `target` (k = 0..1). */
export function blendPose(cur, target, k) {
  const done = new Set();
  for (const b of balls()) {   // (a ball joint: one turn, the short way)
    if (!b.names.some((n) => target[n] !== undefined)) continue;
    for (const j of b.pair ? [0, 1] : [-1]) {
      const pick = (src) => Object.fromEntries(b.names.map((n) => { const v = src[n] ?? target[n] ?? (b.pair ? [0, 0] : 0); return [n, j < 0 ? v : v[j]]; }));
      const v = ballToward(b, pick(cur), pick(target), k, j === 0 ? -1 : 1);
      for (const n of b.names) { if (j < 0) cur[n] = v[n]; else { cur[n] = Array.isArray(cur[n]) ? cur[n] : [0, 0]; cur[n][j] = v[n]; } }
    }
    for (const n of b.names) done.add(n);
  }
  for (const [name, v] of Object.entries(target)) {
    if (done.has(name)) continue;
    const loop = CHANNELS[name]?.loop;   // (round the loop: the short way)
    if (Array.isArray(v)) { cur[name] ??= [...v]; for (const j of [0, 1]) cur[name][j] = toward(cur[name][j], v[j], k, loop); }
    else cur[name] = toward(cur[name] ?? v, v, k, loop);
  }
}
const D2R = PI / 180;
/** Put pose `cur` on character `c`, plus breathing, blinking and ears. s = { seed, blink, twitch, phase } (mutated). */
export function applyPose(c, cur, s, t, dt, { asleep = false, walking = false } = {}) {
  for (const [name, ch] of Object.entries(CHANNELS)) {   // every bone, every way it turns (the skeleton's)
    const v = cur[name];
    if (v === undefined) continue;
    const put = (o, x, s) => {
      x *= ch.k * (ch.mirror ? s : 1);
      if (ch.turn) o.rotation[ch.turn] = x * D2R; else o.position[ch.move] = ch.at * (ch.move === "x" ? s : 1) + x;
    };
    if (ch.pair) c.bones[ch.bone].forEach((o, j) => put(o, v[j], j ? 1 : -1));
    else put(c.bones[ch.bone], v, 1);
  }
  c.torso.scale.z = 1 + Math.sin(t * (asleep ? 1.2 : 2.2) + s.seed * 7) * 0.025; // breathing
  if (c.skirt) { // sitting: tipped forward and flattened over the lap (walking: the legs swing under it)
    const hf = cur["hip.forward"] || [0, 0], fold = Math.min(0, -((hf[0] + hf[1]) / 2) * D2R);
    c.skirt.rotation.x = fold;
    c.skirt.scale.z = 1 + (fold / (PI / 2)) * 0.55;
  }
  // blink (eyes shut while asleep), ears twitch / sway
  s.blink -= dt;
  if (s.blink < -0.12) s.blink = 2 + Math.random() * 4;
  const shut = asleep ? 0.12 : s.blink < 0 ? 0.15 : 1.15;
  c.eyes.forEach((e) => { e.scale.y += (shut - e.scale.y) * Math.min(1, dt * 20); });
  if (c.earMotion === "twitch") {
    s.twitch -= dt;
    if (s.twitch < -0.25) s.twitch = 3 + Math.random() * 5;
    c.ears[1].rotation.x = s.twitch < 0 ? Math.sin(-s.twitch * 40) * 0.3 : 0;
  } else if (c.earMotion === "flop") {
    const flop = walking ? Math.sin(s.phase) * 0.12 : Math.sin(t * 1.3 + s.seed) * 0.05;
    c.ears.forEach((e, j) => { e.rotation.x = -0.05 + flop * (j ? 1 : 0.7); });
  } else if (c.earMotion === "flap") { // the elephant fans itself
    const k = Math.sin(t * 2.2 + s.seed * 5) * 0.18;
    c.ears.forEach((e, j) => { e.rotation.y = (j ? -1 : 1) * (0.05 + k); });
  }
  if (c.tail) {
    const w = c.tail.userData.wag;
    c.tail.rotation.y = Math.sin(t * w.speed + s.seed * 5) * w.amp;
  }
  if (c.spin) c.spin.rotation.y += dt * (walking ? 16 : 7);     // the propeller hat
  if (c.flap) c.flap.forEach((w) => { w.rotation.y = w.userData.s * (0.45 + Math.sin(t * 2.4 + s.seed * 3) * 0.18); });
  if (!c.root.userData.rig && c.root.visible) stepSprings(c.springs, dt);   // (with a rig: it swings them, after its own)
}
