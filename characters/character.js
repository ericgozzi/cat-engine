// The characters: big heads on thin necks, after the drawings. Everyone is the same body (torso, neck, arms, legs,
// shoes); what makes them an animal and what they wear comes from the wardrobe (engine/registry.js; the starter pack's
// items are one file each in engine/content/wardrobe/, guide: its README.md). And how they move: poses, animations
// (as data: the animation workshop's key poses; or as code: codePose), blending, breathing, blinking.
//
import * as THREE from "three";
import { box, cyl, sphere, rod, group, mat } from "../core/kit.js";
import { KIT, headTools, topTools, hatTools, PI, INK, THIGH, SHIN, capsule, ball, shade, lum } from "./wardrobe-kit.js";
import { normalizeLook, lookKey, animalOf, TOPS, PANTS, HATS, ACCS } from "../looks.js";
import { MOVES, CAST } from "../registry.js";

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
  const body = group(root, 0, HIP, 0);
  const torso = group(body, 0, 0, 0);

  // ── top (wardrobe/tops): the body, the hem and the collar, then what makes each one (its build) ──
  box(torso, 0.36, 0.46, 0.22, L.topColor, 0, -0.04, 0, { r: 0.09 });
  if (top.hem !== false) box(torso, 0.37, 0.05, 0.23, trim, 0, -0.06, 0, { r: 0.02 });
  const [cr, ct] = top.collar || [0.06, 0.018];
  const collar = new THREE.Mesh(new THREE.TorusGeometry(cr, ct, 8, 20), mat(trim));
  collar.rotation.x = PI / 2;
  collar.position.y = 0.42;
  torso.add(collar);
  let skirt = top.build?.({ torso, body, L, trim }, { ...KIT, ...topTools(torso) }) || null;
  const seen = new Set();
  tagParts(root, `top:${L.top}`, seen);

  // ── neck + head (wardrobe/animals: ears, nose, everything that makes the animal) ──
  cyl(torso, 0.035, 0.04, 0.12, fur, 0, 0.4, 0, { seg: 10 });
  const head = group(torso, 0, 0.5, 0);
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
  const arms = [-1, 1].map((s) => {
    const shoulder = group(torso, s * 0.2, 0.34, 0);
    const long = sleeves === "long";
    if (sleeves === "short") {
      capsule(shoulder, 0.064, 0.05, L.topColor, 0, -0.05, 0);   // short sleeve
      capsule(shoulder, 0.045, 0.17, paw, 0, -0.13, 0);
    } else if (sleeves === "none") {
      ball(shoulder, 0.05, paw, 0, -0.01, 0);
      capsule(shoulder, 0.045, 0.17, paw, 0, -0.12, 0);
    } else capsule(shoulder, 0.055, 0.17, L.topColor, 0, -0.12, 0);
    const elbow = group(shoulder, 0, -0.25, 0);
    capsule(elbow, long ? 0.05 : 0.042, 0.14, long ? L.topColor : paw, 0, -0.09, 0);
    if (long) cyl(elbow, 0.056, 0.056, 0.05, trim, 0, -0.21, 0, { seg: 12 });
    top.sleeve?.({ shoulder, elbow, L }, KIT);
    const hand = group(elbow, 0, -0.27, 0);
    sphere(hand, 0.05, paw, 0, -0.04, 0, { seg: 12 });
    return { shoulder, elbow, hand, s };
  });
  tagParts(root, `arms:${L.top}`, seen);

  // ── legs: hip → knee → shoe (wardrobe/trousers: leg() below the knee, hips() for skirts and bibs) ──
  const legs = [-1, 1].map((s) => {
    const hip = group(body, s * 0.09, 0, 0);
    capsule(hip, trousers.thin ? 0.072 : 0.085, 0.2, trousers.bareThighs ? paw : L.pantsColor, 0, -0.15, 0);
    const knee = group(hip, 0, -THIGH, 0);
    const bare = (from = 0.04) => cyl(knee, 0.05, 0.06, SHIN - from, paw, 0, -SHIN + from, 0, { seg: 12 });
    trousers.leg({ knee, L, paw, bare }, KIT);
    const shoe = group(knee, 0, 0, 0);
    box(shoe, 0.13, 0.08, 0.24, "#F4F1E8", 0, -SHIN, 0.04, { r: 0.04 });
    box(shoe, 0.135, 0.02, 0.245, "#B8B2A8", 0, -SHIN, 0.04, { r: 0.008 });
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

  const c = { kind, look: L, key: lookKey(L), root, body, torso, head, eyes, ears, earMotion: face.earMotion, tail, arms, legs, props, skirt, hatY: face.hatY, eyeAt: face.eyes };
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
/** Take a character out of the scene and free its geometry (materials are shared, see kit.js mat()). */
export function disposeCharacter(c) {
  c.root.parent?.remove(c.root);
  c.root.traverse((o) => o.geometry?.dispose());
}

// ── Poses: joint angles (radians). sh / shz / el = shoulders (forward / outward) + elbows, hip / hz / knee = legs,
// each [their right, their left]; waist, headX (nod), headY (turn); y = hip height, lie = 1 lying on the back. ──
/** Standing, or sitting on a chair / sofa, or lying in bed, doing nothing. */
export function basePose(pose) {
  const p = { y: HIP, lie: 0, waist: 0, headX: 0, headY: 0, sh: [0, 0], shz: [0.06, 0.06], el: [-0.12, -0.12], hip: [0, 0], knee: [0, 0], hz: [0, 0] };
  if (pose === "chair" || pose === "sofa") {
    p.y = pose === "sofa" ? 0.62 : 0.57;
    p.hip = [-PI / 2, -PI / 2];
    p.knee = [PI / 2 - 0.1, PI / 2 - 0.1];
  }
  if (pose === "bed") Object.assign(p, { y: 0.68, lie: 1, sh: [0, 0], el: [0, 0] });
  return p;
}
/** The pose for an activity at time t: its animation file (engine/content/moves/) if it has one, else its code below. */
export function poseFor(act, pose, t, seed) {
  const mv = MOVES[act];
  return mv ? playMove(mv, basePose(pose), t, seed) : codePose(act, pose, t, seed);
}

// ── Animations as data (engine/content/moves/, the animation workshop): key poses in friendly numbers, blended in a loop ──
// Each joint ("channel") in degrees, + = raise / bend; pairs are [their right, their left]. up: metres, lie: -1 … 1.
const D2R = PI / 180;
export const CHANNELS = {
  arm: { key: "sh", k: -D2R, pair: true, label: "Arm forward / up", min: -90, max: 200 },
  armOut: { key: "shz", k: D2R, pair: true, label: "Arm out to the side", min: -30, max: 160 },
  elbow: { key: "el", k: -D2R, pair: true, label: "Elbow bend", min: -10, max: 160 },
  leg: { key: "hip", k: -D2R, pair: true, label: "Leg forward", min: -70, max: 140 },
  legOut: { key: "hz", k: D2R, pair: true, label: "Leg out to the side", min: -20, max: 90 },
  knee: { key: "knee", k: D2R, pair: true, label: "Knee bend", min: -5, max: 160 },
  waist: { key: "waist", k: D2R, label: "Lean forward", min: -45, max: 100 },
  nod: { key: "headX", k: D2R, label: "Head: look down", min: -50, max: 50 },
  turn: { key: "headY", k: D2R, label: "Head: turn (+ = to their left)", min: -90, max: 90 },
  up: { key: "y", label: "Up / down (m)", min: -0.6, max: 0.5, step: 0.01, add: true },
  lie: { key: "lie", k: 1, label: "Lying (1 = on the back, -1 = face down)", min: -1, max: 1, step: 0.05 },
};
/** A pose's value of a channel, in the channel's numbers (base: the pose it starts from, for up). */
export function channelOf(p, name, base) {
  const ch = CHANNELS[name];
  if (ch.add) return p.y - base.y;
  const one = (v) => v / ch.k;
  return ch.pair ? p[ch.key].map(one) : one(p[ch.key]);
}
function setChannel(p, name, v) {
  const ch = CHANNELS[name];
  if (ch.add) p.y += v;
  else p[ch.key] = ch.pair ? v.map((x) => x * ch.k) : v * ch.k;
}
const smooth = (f) => f * f * (3 - 2 * f);
const tracks = new WeakMap();   // move → { channel: its keys, by time }
/** Pose p (from basePose) at time t of animation mv: each channel blended between the keys that set it. */
export function playMove(mv, p, t, seed = 0) {
  const L = mv.loop || 2, time = (((t + seed * L) % L) + L) % L;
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
    const span = ((b.at - a.at + L) % L) || L, f = ks.length < 2 ? 0 : smooth((((time - a.at) % L) + L) % L / span);
    const va = a[name], vb = b[name];
    setChannel(p, name, Array.isArray(va) ? va.map((x, j) => x + (vb[j] - x) * f) : va + (vb - va) * f);
  }
  return p;
}
/** The activities that are still code (codePose), for the workshop's "make it editable". */
export const CODE_ACTS = ["eat", "dine", "type", "read", "movie", "stir", "chop", "sleep", "yoga", "swim", "bike", "run", "walk", "curl", "bikeStop", "punch", "throw", "play", "climb", "kick", "dance", "wave", "present", "pour", "stretch", "swing", "sip", "toast", "lounge", "idle"];

// The activities written as code: joint angles at time t (on top of basePose).
export function codePose(act, pose, t, seed) {
  const p = basePose(pose);
  const cyc = (speed) => (t * speed + seed) % 1;
  switch (act) {
    case "eat": case "dine": {
      p.sh = [-0.55, -0.55]; p.el = [-1.0, -1.0]; p.headX = 0.15;
      const k = cyc(act === "dine" ? 0.12 : 0.22);
      if (k < 0.22) { const a = Math.sin((k / 0.22) * PI); p.sh[1] = -0.55 - a * 0.7; p.el[1] = -1.0 - a * 1.1; p.headX = 0.15 - a * 0.25; }
      if (act === "dine" && k > 0.6 && k < 0.72) { p.sh[1] = -1.4; p.el[1] = -0.4; } // a little toast
      break;
    }
    case "type": {
      p.sh = [-0.6, -0.6]; p.el = [-0.85, -0.85]; p.headX = 0.3;
      p.el[0] += Math.sin(t * 15 + seed * 9) * 0.06;
      p.el[1] += Math.sin(t * 13 + 1.3 + seed * 9) * 0.06;
      if (cyc(0.05) < 0.08) { p.sh = [-2.6, -2.6]; p.el = [-0.3, -0.3]; p.headX = -0.2; } // a stretch now and then
      break;
    }
    case "read": {
      p.sh = [-0.75, -0.75]; p.shz = [0.25, 0.25]; p.el = [-1.25, -1.25]; p.headX = 0.35;
      p.headY = Math.sin(t * 0.4 + seed) * 0.12;
      if (pose === "sofa") p.waist = -0.12;
      break;
    }
    case "movie": {
      p.waist = -0.22; p.sh = [-0.2, -0.2]; p.el = [-1.2, -1.2]; p.headX = -0.05;
      const k = cyc(0.18);
      if (k < 0.2) { const a = Math.sin((k / 0.2) * PI); p.sh[1] = -0.2 - a * 0.9; p.el[1] = -1.2 - a * 0.9; } // popcorn
      break;
    }
    case "stir": {
      p.sh = [-0.25, -0.85 + Math.sin(t * 4) * 0.1]; p.shz = [0.08, 0.06 + Math.cos(t * 4) * 0.12]; p.el = [-0.3, -0.7]; p.headX = 0.45;
      break;
    }
    case "chop": {
      p.sh = [-0.6, -0.7]; p.el = [-0.9, -1.2 + Math.max(0, Math.sin(t * 9)) * 0.45]; p.headX = 0.5;
      break;
    }
    case "sleep":
      p.headY = Math.sin(t * 0.13 + seed) * 0.25;
      break;
    case "yoga": { // a slow flow: arms up → tree → warrior → forward fold
      const step = Math.floor(cyc(0.06) * 4);
      if (step === 0) Object.assign(p, { sh: [-2.9, -2.9], shz: [0.18, 0.18], el: [0, 0], headX: -0.2 });
      if (step === 1) Object.assign(p, { sh: [-2.95, -2.95], shz: [-0.05, -0.05], el: [-0.2, -0.2], hip: [0, -0.55], knee: [0, 2.1], hz: [0, 0.95] });
      if (step === 2) Object.assign(p, { y: HIP - 0.1, sh: [-1.5, 1.5], shz: [0.05, 0.05], el: [0, 0], hip: [-0.75, 0.5], knee: [0.8, 0.02] });
      if (step === 3) Object.assign(p, { waist: 1.35, headX: 0.35, sh: [-0.35, -0.35], el: [0, 0], knee: [0.1, 0.1] });
      break;
    }
    // ── out and about (outings.js) ──
    case "swim": { // face down, crawl
      const a = t * 4 + seed * 6;
      Object.assign(p, { y: 0.08, lie: -1, headX: -0.35, sh: [-1.6 + Math.sin(a) * 1.5, -1.6 - Math.sin(a) * 1.5], shz: [0.15, 0.15], el: [-0.2, -0.2] });
      p.hip = [Math.sin(t * 11) * 0.25, -Math.sin(t * 11) * 0.25];
      break;
    }
    case "bike": { // on the saddle, pedalling
      const a = t * 7;
      Object.assign(p, { y: 0.8, waist: 0.45, headX: -0.4, sh: [-1.15, -1.15], shz: [0.1, 0.1], el: [-0.25, -0.25] });
      p.hip = [-1.2 + Math.sin(a) * 0.35, -1.2 - Math.sin(a) * 0.35];
      p.knee = [1.3 + Math.cos(a) * 0.4, 1.3 - Math.cos(a) * 0.4];
      break;
    }
    case "run": {
      const w = walkPose(t * 11 + seed * 5);
      Object.assign(p, w, { y: HIP + Math.abs(Math.cos(t * 11)) * 0.06, waist: 0.2, sh: w.sh.map((v) => v * 1.6), el: [-1.4, -1.4], hip: w.hip.map((v) => v * 1.6), knee: w.knee.map((v) => v * 1.6) });
      break;
    }
    case "walk": Object.assign(p, walkPose(t * 7 + seed * 5)); break;
    case "curl": { // dumbbells, one arm after the other
      p.sh = [-0.15, -0.15];
      p.el = [-0.3 - (Math.sin(t * 2.5) + 1) * 0.95, -0.3 - (Math.sin(t * 2.5 + PI) + 1) * 0.95];
      break;
    }
    case "bikeStop": // stopped, one foot on the ground
      Object.assign(p, { y: 0.8, waist: 0.1, sh: [-0.35, -1.15], shz: [0.1, 0.1], el: [-0.3, -0.25], hip: [0, -1.2], knee: [0, 1.3], headY: Math.sin(t * 0.6 + seed) * 0.5 });
      break;
    case "punch": { // boxing the bag: jab, guard, jab
      const k = Math.sin(t * 8 + seed * 4);
      Object.assign(p, { y: HIP - 0.04, waist: 0.12, knee: [0.15, 0.15], headX: 0.1 });
      p.sh = [k > 0.3 ? -1.55 : -0.9, k < -0.3 ? -1.55 : -0.9];
      p.el = [k > 0.3 ? -0.1 : -1.7, k < -0.3 ? -0.1 : -1.7];
      break;
    }
    case "throw": { // darts / bread for the ducks / a ball for the dog
      const k = cyc(0.7);
      if (k < 0.4) { p.sh[1] = -2.6; p.el[1] = -1.6; p.headX = -0.1; }
      else if (k < 0.55) { p.sh[1] = -1.3; p.el[1] = -0.1; }
      else { p.sh[1] = -0.3; p.el[1] = -0.4; }
      p.sh[0] = -0.3; p.el[0] = -0.5;
      break;
    }
    case "play": { // game night: elbows on the table, now and then a move on the board
      p.sh = [-0.65, -0.65]; p.el = [-0.85, -0.85]; p.headX = 0.3;
      const k = cyc(0.09);
      if (k < 0.18) { const a = Math.sin((k / 0.18) * PI); p.sh[1] = -0.65 - a * 0.55; p.el[1] = -0.85 + a * 0.6; p.headX = 0.3 + a * 0.15; }
      else if (k > 0.55 && k < 0.62) { p.sh = [-2.4, -2.4]; p.el = [-0.3, -0.3]; p.headX = -0.2; } // "Yes!"
      break;
    }
    case "climb": { // on the climbing wall: one hand up, then the other, knees high
      const k = Math.sin(t * 3 + seed * 5);
      Object.assign(p, { headX: -0.35, waist: 0.05 });
      p.sh = [-2.5 + k * 0.45, -2.5 - k * 0.45]; p.shz = [0.3, 0.3]; p.el = [-0.55, -0.55];
      p.hip = [-0.55 - Math.max(0, k) * 0.6, -0.55 - Math.max(0, -k) * 0.6]; p.hz = [0.35, 0.35];
      p.knee = [0.9 + Math.max(0, k) * 0.6, 0.9 + Math.max(0, -k) * 0.6];
      break;
    }
    case "kick": { // football: wind up, kick, follow through
      const k = Math.sin(t * 4 + seed * 3);
      Object.assign(p, { waist: 0.12, headX: 0.25 });
      p.hip = [0.1, k > 0 ? -k * 1.3 : -k * 0.5]; p.knee = [0.15, k > 0 ? 0.2 : 0.2 - k * 0.9];
      p.sh = [k * 0.5, -k * 0.5]; p.shz = [0.35, 0.35]; p.el = [-0.4, -0.4];
      break;
    }
    case "dance": { // arms up, bouncing (parties)
      const a = t * 5 + seed * 7, k = Math.sin(a);
      Object.assign(p, { y: HIP - 0.03 + Math.abs(k) * 0.05, waist: Math.sin(a * 0.5) * 0.1, headX: -0.1, headY: Math.sin(a * 0.5) * 0.4 });
      p.sh = [-2.3 + k * 0.5, -2.3 - k * 0.5]; p.shz = [0.35, 0.35]; p.el = [-0.5, -0.5];
      p.knee = [0.15 + Math.max(0, k) * 0.35, 0.15 + Math.max(0, -k) * 0.35];
      p.hip = [-p.knee[0] * 0.5, -p.knee[1] * 0.5];
      break;
    }
    case "wave": // at the summit
      Object.assign(p, { headX: -0.25, headY: Math.sin(t * 0.5 + seed) * 0.6 });
      p.sh = [-0.1, -2.8]; p.shz = [0.08, 0.4 + Math.sin(t * 8) * 0.25]; p.el = [-0.1, -0.4];
      break;
    case "present": // pointing at the whiteboard
      Object.assign(p, { headY: 0.35 + Math.sin(t * 0.7 + seed) * 0.2 });
      p.sh = [-1.6 + Math.sin(t * 1.5) * 0.15, -0.4]; p.el = [-0.1, -1.2];
      break;
    case "pour": // watering the plants
      Object.assign(p, { waist: 0.15, headX: 0.45, sh: [-0.2, -1.1 + Math.sin(t * 1.2) * 0.1], el: [-0.3, -0.25] });
      break;
    case "stretch": { // a lunge, one leg then the other
      const L = Math.floor(cyc(0.15) * 2);
      Object.assign(p, { y: HIP - 0.2, waist: 0.15, sh: [-0.4, -0.4], el: [-0.9, -0.9] });
      p.hip = L ? [0.5, -0.95] : [-0.95, 0.5];
      p.knee = L ? [0.05, 1.1] : [1.1, 0.05];
      break;
    }
    case "swing": { // on the garden swing
      const k = Math.sin(t * 1.8 + seed);
      Object.assign(p, { y: 0.57, waist: -0.1 - k * 0.15, sh: [-2.7, -2.7], shz: [0.15, 0.15], el: [-0.15, -0.15] });
      p.hip = [-1.3 + k * 0.35, -1.3 + k * 0.35];
      p.knee = [1.3 - k * 0.6, 1.3 - k * 0.6];
      break;
    }
    case "sip":
    case "toast": { // standing with a drink, a sip now and then
      Object.assign(p, { sh: [-0.1, -0.55], el: [-0.2, -1.3], headY: Math.sin(t * 0.5 + seed) * 0.35 });
      const k = cyc(0.15);
      if (k < 0.25) { const a = Math.sin((k / 0.25) * PI); p.sh[1] = -0.55 - a * 0.7; p.el[1] = -1.3 - a * 0.7; p.headX = -a * 0.25; }
      break;
    }
    case "lounge": // on a sun lounger, hands behind the head
      Object.assign(p, { y: 0.45, lie: 0.55, sh: [-2.7, -2.7], shz: [0.55, 0.55], el: [-2.1, -2.1], hip: [-0.72, -0.72], knee: [0.15, 0.15], headX: 0.3 });
      break;
    default: // standing about: a little sway
      p.sh = [Math.sin(t * 0.9 + seed) * 0.05, -Math.sin(t * 0.9 + seed) * 0.05];
      p.headY = Math.sin(t * 0.3 + seed * 3) * 0.3;
  }
  return p;
}
export function walkPose(phase) {
  const s = Math.sin(phase), c = Math.cos(phase);
  return {
    y: HIP + Math.abs(c) * 0.025, lie: 0, waist: 0.05, headX: 0, headY: 0, hz: [0, 0],
    sh: [s * 0.45, -s * 0.45], shz: [0.08, 0.08], el: [-0.25 - Math.max(0, s) * 0.3, -0.25 - Math.max(0, -s) * 0.3],
    hip: [-s * 0.5, s * 0.5], knee: [Math.max(0, -c) * 0.7 + 0.05, Math.max(0, c) * 0.7 + 0.05],
  };
}
/** Blend pose `cur` towards `target` (k = 0..1). */
export function blendPose(cur, target, k) {
  for (const key of ["y", "lie", "waist", "headX", "headY"]) cur[key] += (target[key] - cur[key]) * k;
  for (const key of ["sh", "shz", "el", "hip", "knee", "hz"]) for (const j of [0, 1]) cur[key][j] += (target[key][j] - cur[key][j]) * k;
}
/** Put pose `cur` on character `c`, plus breathing, blinking and ears. s = { seed, blink, twitch, phase } (mutated). */
export function applyPose(c, cur, s, t, dt, { asleep = false, walking = false } = {}) {
  c.body.position.y = cur.y;
  c.body.rotation.x = -cur.lie * PI / 2;
  c.torso.rotation.x = cur.waist;
  c.torso.scale.z = 1 + Math.sin(t * (asleep ? 1.2 : 2.2) + s.seed * 7) * 0.025; // breathing
  c.head.rotation.x = cur.headX;
  c.head.rotation.y = cur.headY;
  c.arms.forEach((a, j) => {
    a.shoulder.rotation.x = cur.sh[j];
    a.shoulder.rotation.z = a.s * cur.shz[j];
    a.elbow.rotation.x = cur.el[j];
  });
  c.legs.forEach((l, j) => { l.hip.rotation.x = cur.hip[j]; l.hip.rotation.z = l.s * cur.hz[j]; l.knee.rotation.x = cur.knee[j]; });
  if (c.skirt) { // sitting: tipped forward and flattened over the lap (walking: the legs swing under it)
    const fold = Math.min(0, (cur.hip[0] + cur.hip[1]) / 2);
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
