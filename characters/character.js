// The characters: big heads on thin necks, after the drawings. Everyone is the same body (torso, neck, arms, legs,
// shoes) on the same skeleton (engine/content/skeletons/body.json: its bones and the ways they turn); what makes them
// an animal and what they wear comes from the wardrobe (engine/registry.js; the starter pack's items are one file each
// in engine/content/wardrobe/, guide: its README.md). And how they move: poses, animations (data only: the files in
// engine/content/moves/), blending, breathing, blinking.
//
import * as THREE from "three";
import { box, cyl, sphere, rod, group, mat, disposeTree, sharedGeometry } from "../core/kit.js";
import { KIT, headTools, topTools, hatTools, PI, INK, THIGH, SHIN, capsule, ball, shade, lum } from "./wardrobe-kit.js";
import { normalizeLook, lookKey, animalOf, TOPS, PANTS, HATS, ACCS } from "../looks.js";
import { MOVES, CAST, SKELETONS, CHANNELS } from "../registry.js";
import { restPose } from "./skeleton.js";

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

  // ── tail (wardrobe/animals: tail(), on the hips pointing back; Cat & Bunny have none, like the drawings) ──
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
  for (const p of Object.values(props)) p.visible = false;
  tagParts(root, "props", seen);

  const c = { kind, look: L, key: lookKey(L), root, bones, body, torso, head, eyes, ears, earMotion: face.earMotion, tail, arms, legs, props, skirt, hatY: face.hatY, eyeAt: face.eyes };
  // ── hat (wardrobe/hats): on top of the skull; build() may return something that spins (the propeller) ──
  const hat = find(HATS, L.hat);
  c.spin = null;
  if (hat.build) {
    const g = group(head, 0, face.hatY, 0);
    c.spin = hat.build({ g, L, y: face.hatY }, { ...KIT, ...hatTools(g) }) || null;
  }
  tagParts(root, `hat:${L.hat}`, seen);
  // ── extra (wardrobe/extras): build() may return what flaps (the wings) ──
  const acc = find(ACCS, L.acc);
  c.flap = acc.build?.({ c, L, eye: face.eyes }, KIT) || null;
  tagParts(root, `acc:${L.acc}`, seen);
  root.traverse((o) => { o.userData.character = kind; });
  return c;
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
export const HOLDS = { book: "📖 A book", spoon: "🥄 A spoon", knife: "🔪 A knife" };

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
/**
 * Pose p (from basePose) at time t of animation mv: each channel blended between the keys that set it (a key's ease:
 * how it goes on to the next: "smooth" (the default), "linear", "hold"), then its waves added on top (a sway:
 * { joint, amp, period (s), phase (0 … 1) }). seed: where in the loop they are (0 … 1), so a crowd isn't in step.
 */
export function playMove(mv, p, t, seed = 0) {
  const L = mv.loop || 2, at = t + seed * L, time = ((at % L) + L) % L;
  let tr = tracks.get(mv);
  if (!tr) {
    tr = {};
    const keys = [...(mv.keys || [])].sort((a, b) => a.at - b.at);
    for (const name of Object.keys(CHANNELS)) { const ks = keys.filter((k) => k[name] !== undefined); if (ks.length) tr[name] = ks; }
    tracks.set(mv, tr);
  }
  for (const [name, ks] of Object.entries(tr)) {
    let i = ks.findIndex((k) => k.at > time);              // the next key (wrapping round the loop)
    if (i < 0) i = 0;
    const b = ks[i], a = ks[(i - 1 + ks.length) % ks.length];
    const span = ((b.at - a.at + L) % L) || L, f = ks.length < 2 ? 0 : (EASE[a.ease] || smooth)((((time - a.at) % L) + L) % L / span);
    const va = a[name], vb = b[name], add = CHANNELS[name].add;
    const v = Array.isArray(va) ? va.map((x, j) => x + (vb[j] - x) * f) : va + (vb - va) * f;
    p[name] = add ? p[name] + v : v;
  }
  for (const w of mv.waves || []) {
    if (!CHANNELS[w.joint] || !w.period) continue;
    const s = Math.sin(2 * PI * (at / w.period + (w.phase || 0)));
    const v = p[w.joint];
    if (Array.isArray(v)) p[w.joint] = v.map((x, j) => x + [].concat(w.amp)[Array.isArray(w.amp) ? j : 0] * s);
    else p[w.joint] = v + (Array.isArray(w.amp) ? w.amp[0] : w.amp) * s;
  }
  return p;
}
/** Blend pose `cur` towards `target` (k = 0..1). */
export function blendPose(cur, target, k) {
  for (const [name, v] of Object.entries(target)) {
    if (Array.isArray(v)) { cur[name] ??= [...v]; for (const j of [0, 1]) cur[name][j] += (v[j] - cur[name][j]) * k; }
    else cur[name] = (cur[name] ?? v) + (v - (cur[name] ?? v)) * k;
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
}
