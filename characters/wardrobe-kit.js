// The toolkit every wardrobe item gets as `kit` (engine/content/wardrobe/README.md lists it all). Shapes from
// engine/core/kit.js plus the characters' own: balls placed by their centre, chains of balls, things that sit
// on the skull or hug the torso, colour helpers. Item files never import this: engine/characters/character.js
// passes it in, so engine/looks.js can list the items without loading 3D (the app opens before three.js does).
import * as THREE from "three";
import { box, cyl, sphere, rod, group, mat, sharedGeometry } from "../core/kit.js";
import { buildParts, wearGroup, lookColors } from "../core/parts.js";
import { markSpring } from "./rig.js";

export const PI = Math.PI;
export const INK = "#2A2622";   // the drawings' black (eyes, noses, outlines)
export const CREAM = "#F6EEDF"; // muzzles, bellies
export const THIGH = 0.34, SHIN = 0.48; // leg lengths (m): hip → knee → floor

// Colours: shade(c, 0.8) = darker, mix(a, b, 0.3) = a with 30 % of b, lum(c) = how light (0 … 1).
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
export const shade = (h, k) => hex(rgb(h).map((v) => v * k));
export const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
export const lum = (h) => { const [r, g, b] = rgb(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

export function capsule(parent, r, len, color, x, y, z, m) {
  const mesh = new THREE.Mesh(sharedGeometry(`capsule ${r} ${len}`, () => new THREE.CapsuleGeometry(r, len, 4, 12)), m || mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
// A sphere placed by its CENTRE (kit's sphere takes the bottom), squashed by sx, sy, sz.
export function ball(parent, r, color, cx, cy, cz, sx = 1, sy = 1, sz = 1, o = {}) {
  const b = sphere(parent, r, color, cx, cy - r, cz, { seg: 14, ...o });
  b.scale.set(sx, sy, sz);
  return b;
}
// A chain of balls along a curve (tails, trunks), filled in so it reads as one tube. pts: [x, y, z, r, color?]
export function chain(parent, pts, color) {
  pts.forEach((a, i) => {
    const b = pts[i + 1];
    ball(parent, a[3], a[4] || color, a[0], a[1], a[2]);
    if (!b) return;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.ceil(d / (Math.min(a[3], b[3]) * 0.6));
    for (let k = 1; k < n; k++) {
      const f = k / n, L = (j) => a[j] + (b[j] - a[j]) * f;
      ball(parent, L(3), a[4] || color, L(0), L(1), L(2), 1, 1, 1, { seg: 10 });
    }
  });
}
// Something flat lying on the skull (stripes, patches): az = around (0 = front), el = up, scale [w, h] of a disc of radius r.
const SKULL_UP = new THREE.Vector3(0, 0, 1);
export function onSkull(head, az, el, r, color, w, h, tilt = 0) {
  const n = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const m = new THREE.Mesh(sharedGeometry(`sphere ${r} 12 8`, () => new THREE.SphereGeometry(r, 12, 8)), mat(color));
  m.position.set(n.x * 0.17, 0.15 + n.y * 0.17, n.z * 0.153);
  m.quaternion.setFromUnitVectors(SKULL_UP, n.normalize());
  m.rotateZ(tilt);
  m.scale.set(w, h, 0.22);
  head.add(m);
  return m;
}

// A flat ring hugging the torso (stripes, waistbands): the torso's rounded-box outline, h tall, its bottom at y.
export const TORSO = { w: 0.36, d: 0.22, r: 0.09 };
export function torsoRing(parent, h, color, y, grow = 0.006) {
  const w = TORSO.w / 2 + grow, d = TORSO.d / 2 + grow, r = TORSO.r + grow;
  const sh = new THREE.Shape();
  sh.moveTo(-w + r, -d); sh.lineTo(w - r, -d); sh.quadraticCurveTo(w, -d, w, -d + r); sh.lineTo(w, d - r);
  sh.quadraticCurveTo(w, d, w - r, d); sh.lineTo(-w + r, d); sh.quadraticCurveTo(-w, d, -w, d - r); sh.lineTo(-w, -d + r);
  sh.quadraticCurveTo(-w, -d, -w + r, -d);
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 6 }), mat(color));
  m.rotation.x = -PI / 2; // the shape's y becomes -z (front stays front: the outline is symmetric)
  m.position.y = y;
  m.castShadow = true;
  parent.add(m);
  return m;
}
// How far forward the torso's surface is at x (its front is flat only in the middle).
export const torsoFront = (x) => { const a = Math.abs(x), f = TORSO.w / 2 - TORSO.r; return a <= f ? TORSO.d / 2 : TORSO.d / 2 - TORSO.r + Math.sqrt(Math.max(0, TORSO.r ** 2 - (a - f) ** 2)); };
// A strap at x: up the front from yFront, over the shoulder (hugging the torso's rounded top) and down the back to yBack.
export function strap(torso, x, yFront, yBack, color, r = 0.012) {
  const f = torsoFront(x) + r * 0.6;
  const pts = [[x, yFront, f], [x, 0.33, f], [x, 0.4, f - 0.02], [x, 0.445, 0], [x, 0.4, 0.02 - f], [x, 0.33, -f], [x, yBack, -f]];
  pts.forEach((a, i) => {
    if (i) ball(torso, r, color, ...pts[i - 1], 1, 1, 1, { shadow: false });
    if (pts[i + 1]) rod(torso, a, pts[i + 1], r, color);
  });
}

// Stripes that show on this colour: navy on light tops, cream on dark ones.
export const stripeColor = (c) => (lum(c) > 0.7 ? "#2F4B7A" : "#F4F1E8");

// The tip of the snout (head coordinates): the most forward point of the face below the eyes, found by
// shooting rays at the head, so a moustache or a clown nose sits right on every animal (even the crocodile).
const _ray = new THREE.Raycaster();
export function snoutTip(head, ey) {
  head.updateWorldMatrix(true, true);
  let best = null;
  for (let y = ey - 0.14; y <= ey - 0.02; y += 0.01) {
    const from = head.localToWorld(new THREE.Vector3(0, y, 1)), to = head.localToWorld(new THREE.Vector3(0, y, 0));
    _ray.set(from, to.sub(from).normalize());
    const hit = _ray.intersectObjects(head.children, true)[0];
    if (!hit) continue;
    const p = head.worldToLocal(hit.point.clone());
    if (!best || p.z > best.z + 0.004) best = p;
  }
  return best || new THREE.Vector3(0, ey - 0.07, 0.17);
}
// Something round lying around the neck, drooping in front: n beads of radius r.
export function necklace(torso, n, r, colors, { m, droop = 0.06, rx = 0.1, rz = 0.095, y = 0.43 } = {}) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * PI * 2, front = Math.max(0, Math.cos(a));
    ball(torso, r, m ? null : colors[k % colors.length], Math.sin(a) * rx, y - front * front * droop, Math.cos(a) * rz + front * 0.03, 1, 1, 1, m ? { m, shadow: false } : { shadow: false });
  }
}
// Gold for medals, chains and the monocle (shared, like every mat()).
export const gold = mat("#E8B931", { roughness: 0.3, metalness: 0.65 });

// ── Tools tied to one character (made fresh for each build) ──
// For an animal's head(): nose, muzzle, ears and whiskers, already on this head, in this fur.
export function headTools(head, fur, eyeMat, out) {
  const muzzleC = mix(fur, CREAM, 0.65);
  const nose = (y, z, r = 0.024, color = null) => { const n = ball(head, r, color, 0, y, z, 1.3, 0.8, 0.5, color ? { shadow: false } : { m: eyeMat, shadow: false }); return n; };
  const muzzle = (y = 0.075, z = 0.11, r = 0.07, c = muzzleC, s = [1.2, 0.8, 0.8]) => ball(head, r, c, 0, y, z, ...s);
  const roundEars = (x, y, r, color, inner) => {
    out.ears = [-1, 1].map((s) => {
      const p = group(head, s * x, y, -0.01);
      ball(p, r, color, 0, 0.03, 0, 1, 1, 0.55);
      if (inner) ball(p, r * 0.58, inner, 0, 0.026, r * 0.32, 1, 1, 0.3, { shadow: false });
      return p;
    });
  };
  const whiskers = (y, z, color) => {
    for (const s of [-1, 1]) for (const dy of [-0.018, 0.012]) {
      rod(head, [s * 0.05, y, z], [s * 0.17, y + dy * 1.6, z - 0.03], 0.0035, color);
    }
  };
  const sideEars = (y, color, inner) => { // cow / giraffe / sheep: little ears sticking out sideways
    out.ears = [-1, 1].map((s) => {
      const p = group(head, s * 0.15, y, 0);
      const e = capsule(p, 0.035, 0.07, color, s * 0.06, 0, 0);
      e.rotation.z = PI / 2 - s * 0.25; e.scale.z = 0.55;
      if (inner) { const i = capsule(p, 0.02, 0.05, inner, s * 0.065, 0, 0.012); i.rotation.z = PI / 2 - s * 0.25; i.scale.z = 0.3; }
      return p;
    });
  };
  return { nose, muzzle, muzzleC, roundEars, whiskers, sideEars };
}
// For a top's build(): things placed on the front of this torso.
export function topTools(torso) {
  const onFront = (x, y, r, color, sz = 0.35) => ball(torso, r, color, x, y, torsoFront(x) + r * sz * 0.3, 1, 1, sz, { shadow: false });
  const collarPoints = (col) => {
    for (const s of [-1, 1]) {
      const p = box(torso, 0.075, 0.05, 0.016, col, s * 0.042, 0.355, 0.108, { r: 0.006 });
      p.rotation.set(-0.2, 0, s * 0.6);
    }
  };
  const buttons = (n, col, y0, step) => { for (let k = 0; k < n; k++) onFront(0, y0 + k * step, 0.011, col, 0.5); };
  return { onFront, collarPoints, buttons };
}
// For a hat's build(): dome(r, color, y) = half a sphere on this hat's group (a beanie, a cap…).
export function hatTools(g) {
  const dome = (r, color, cy = 0, m0 = null) => { // a beanie / cap crown: half a sphere
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12, 0, PI * 2, 0, PI / 2), m0 || mat(color));
    m.position.y = cy; m.scale.set(1, 0.9, 0.95); m.castShadow = true;
    g.add(m);
    return m;
  };
  return { dome };
}

// Everything that doesn't depend on the character.
export const KIT = {
  THREE, PI, INK, CREAM, THIGH, SHIN, TORSO, box, cyl, sphere, rod, group, mat, capsule, ball, chain, onSkull,
  torsoRing, torsoFront, strap, necklace, snoutTip, shade, mix, lum, stripeColor, gold,
  parts: buildParts, wearGroup, lookColors,
  spring: markSpring,   // spring(group, { stiffness, drag, weight, tip }): what's in the group swings (phase 10)
};
