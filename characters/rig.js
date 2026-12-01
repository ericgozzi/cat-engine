// Rigging on top of the pose (roadmap phase 10). A character is rigid parts on bones that channels turn
// (characters/character.js: applyPose); this runs after that, each frame, and bends what the pose made:
// - springs: tails, ears, ties, scarves, balloons swing and settle (they follow the pose, late, and overshoot);
// - look-at: the head (and the eyes) follow a point, a thing, someone or the camera, with a weight;
// - two-bone IK, solved directly: a hand reaches a point (reach / hold), feet stand on the steps under them.
// Moves and poses keep working: with nothing to do here, the character is exactly as the pose put it.
import * as THREE from "three";
import { CHANNELS, SKELETONS } from "../registry.js";

const PI = Math.PI, D2R = PI / 180;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qw = new THREE.Quaternion();

// ── Springs ─────────────────────────────────────────────────────────────────────────────────────────────────────
// A spring part: its own pivot (o, posed as it always was) and, inside it, a "swing" that holds everything it carried.
// Each frame the point at its tip is pulled towards where the pose puts it (stiffness), slowed (drag), pulled down
// (weight; − floats up: a balloon), kept at its length; the swing turns the part to point there.
// Friendly numbers, 0 … 1: stiffness (0 floppy … 1 stiff), drag (0 swings long … 1 settles at once); weight −1 … 1.
export const SPRING_DEFAULT = { stiffness: 0.5, drag: 0.3, weight: 0 };
const springK = (s) => 6 + 400 * s * s;     // pull, per second²
const springD = (d) => 1 + 22 * d;          // drag, per second
/** Mark a part as a spring (a wardrobe item's kit.spring): { stiffness, drag, weight, tip: [x, y, z] (its end, in o) }. */
export function markSpring(o, settings = {}) {
  o.userData.spring = { ...SPRING_DEFAULT, ...settings };
  return o;
}
// what each spring needs, found on a character once it's built (its pivots marked userData.spring)
export function springsOf(root) {
  const out = [];
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    const set = o.userData.spring;
    if (!set || o.userData.swing) return;
    // its tip: as said, else the middle of what it carries
    let tip = set.tip ? new THREE.Vector3(...set.tip) : null;
    if (!tip) {
      const box = new THREE.Box3();
      for (const k of o.children) box.expandByObject(k);
      if (box.isEmpty()) return;
      tip = o.worldToLocal(box.getCenter(new THREE.Vector3()));
    }
    if (tip.length() < 0.05) return;   // (too short to show a swing: a cotton puff)
    const sw = new THREE.Group();
    sw.name = "swing";
    for (const k of [...o.children]) sw.add(k);
    o.add(sw);
    o.userData.swing = sw;
    out.push({ o, sw, tip, set, p: null, v: new THREE.Vector3() });
  });
  return out;
}
const GRAVITY = new THREE.Vector3(0, -9.8, 0);
/** One frame of the springs. */
export function stepSprings(springs, dt) {
  if (!springs?.length || !(dt > 0)) return;
  dt = Math.min(dt, 1 / 20);
  const n = Math.ceil(dt / (1 / 120)), h = dt / n;
  for (const sp of springs) {
    const { o, sw, tip, set } = sp;
    sw.quaternion.identity();
    o.updateWorldMatrix(true, false);
    const origin = _a.setFromMatrixPosition(o.matrixWorld), goal = _b.copy(tip).applyMatrix4(o.matrixWorld);
    const len = goal.distanceTo(origin);
    if (!(len > 1e-5)) continue;
    if (!sp.p || sp.p.distanceTo(goal) > Math.max(0.5, len * 4)) { sp.p = goal.clone(); sp.v.set(0, 0, 0); }   // (first frame, or a jump: no whip)
    const k = springK(set.stiffness ?? 0.5), d = springD(set.drag ?? 0.3), w = set.weight ?? 0;
    for (let i = 0; i < n; i++) {
      _c.subVectors(goal, sp.p).multiplyScalar(k).addScaledVector(sp.v, -d).addScaledVector(GRAVITY, w);
      sp.v.addScaledVector(_c, h);
      sp.p.addScaledVector(sp.v, h);
      _d.subVectors(sp.p, origin).setLength(len);
      sp.p.copy(origin).add(_d);
    }
    // the swing: from where the pose points it to where its tip is now (at most 75° off)
    _c.subVectors(goal, origin).normalize();
    _d.subVectors(sp.p, origin).normalize();
    _q.setFromUnitVectors(_c, _d);
    const ang = 2 * Math.acos(clamp(_q.w, -1, 1)), most = 75 * D2R;
    if (ang > most) _q.slerp(_q2.identity(), 1 - most / ang);
    o.getWorldQuaternion(_qw);
    sw.quaternion.copy(_qw).invert().multiply(_q).multiply(_qw);
  }
}

// ── Two-bone IK, solved directly ────────────────────────────────────────────────────────────────────────────────
// upper (shoulder / hip) → mid (elbow / knee: a hinge round its own x) → end (wrist / ankle). Puts the end's point
// `tipLocal` (in the end bone) at target (world), the mid bending as its channel allows, the middle joint towards
// pole (a world direction). w: 0 … 1, how much (0: as posed). The mid's other turns (a forearm's twist) stay.
const _B = new THREE.Vector3(), _W = new THREE.Vector3(), _C = new THREE.Vector3(), X_AXIS = new THREE.Vector3(1, 0, 0);
export function twoBone(upper, mid, end, tipLocal, target, pole, w, bend) {
  if (!(w > 0)) return false;
  upper.updateWorldMatrix(true, true);
  // in the upper's own frame: the mid at B, the tip from the mid at w (without its bend)
  _B.copy(mid.position);
  const bx = mid.rotation.x;
  mid.rotation.x = 0;
  mid.updateMatrix();
  _W.copy(tipLocal).applyMatrix4(end.matrix).applyMatrix4(mid.matrix).sub(_B);   // (mid.matrix: at B, so take it off)
  mid.rotation.x = bx;
  mid.updateMatrix();
  const A = _a.setFromMatrixPosition(upper.matrixWorld);
  const scale = _t.setFromMatrixScale(upper.matrixWorld).x || 1;
  const lat = target.distanceTo(A) / scale;
  // the bend: |B + Rx(θ) W| = lat  →  P cos θ + Q sin θ = m
  const K = _B.x * _W.x, P = _B.y * _W.y + _B.z * _W.z, Q = -_B.y * _W.z + _B.z * _W.y;
  const m = (lat * lat - _B.lengthSq() - _W.lengthSq()) / 2 - K, Rr = Math.hypot(P, Q) || 1e-6, phi = Math.atan2(Q, P);
  const acos = Math.acos(clamp(m / Rr, -1, 1));
  const lo = bend.min * D2R * bend.k, hi = bend.max * D2R * bend.k, [bmin, bmax] = lo < hi ? [lo, hi] : [hi, lo];
  const fit = (x) => { x = Math.atan2(Math.sin(x), Math.cos(x)); return { x, off: x < bmin ? bmin - x : x > bmax ? x - bmax : 0 }; };
  const c1 = fit(phi + acos), c2 = fit(phi - acos);
  const theta = clamp((c1.off <= c2.off ? c1 : c2).x, bmin, bmax);
  // the upper: turned so the tip points at the target, the mid towards the pole
  // (the mid turns in the order XYZ: its bend outermost, so the tip from the mid is Rx(θ) W, W with its other turns)
  _C.copy(_W).applyAxisAngle(X_AXIS, theta).add(_B);   // the tip in the upper's frame, bent
  upper.getWorldQuaternion(_qw);
  const cw = _c.copy(_C).applyQuaternion(_qw).normalize();
  const tw = _d.subVectors(target, A).normalize();
  const q1 = new THREE.Quaternion().setFromUnitVectors(cw, tw);
  // round the line to the target, the mid towards the pole
  const bw = _b.copy(_B).applyQuaternion(_qw).applyQuaternion(q1);
  const pp = _t.copy(pole).addScaledVector(tw, -pole.dot(tw)), bp = bw.addScaledVector(tw, -bw.dot(tw));
  if (pp.lengthSq() > 1e-8 && bp.lengthSq() > 1e-8) {
    pp.normalize(); bp.normalize();
    const ang = Math.atan2(_c.crossVectors(bp, pp).dot(tw), bp.dot(pp));
    q1.premultiply(_q2.setFromAxisAngle(tw, ang));
  }
  const want = q1.multiply(_qw);   // the upper's new world turn
  upper.parent.getWorldQuaternion(_qp);
  want.premultiply(_qp.invert());
  upper.quaternion.slerp(want, w);
  mid.rotation.x += (theta - mid.rotation.x) * w;
  return true;
}

// ── The ground under a foot ─────────────────────────────────────────────────────────────────────────────────────
/**
 * Where the floor is under a point, in what's under root (floors, steps, rugs; not people, nor what's hidden):
 * probe(x, y, z) → its height (world), or null. The meshes and their boxes are gathered once a second.
 */
export function groundProbe(root, { every = 1 } = {}) {
  let list = [], age = Infinity;
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), hits = [];
  const shown = (o) => { for (let x = o; x; x = x.parent) { if (!x.visible || x.userData.character !== undefined || x.userData.held) return false; if (x === root) return true; } return true; };
  function gather() {
    list = [];
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      if (!o.isMesh || o.isSprite || !o.layers.isEnabled(0) || !shown(o)) return;
      if (o.material?.opacity === 0 || o.material?.visible === false) return;
      list.push({ o, box: new THREE.Box3().setFromObject(o) });
    });
    age = 0;
  }
  return {
    tick(dt) { age += dt; },
    /** the floor's height under x, z (world), from y down (up to `below` metres) */
    at(x, y, z, below = 1) {
      if (age > every) gather();
      ray.set(_t.set(x, y, z), down);
      ray.far = below;
      let best = null;
      for (const { o, box } of list) {
        if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z || box.min.y > y || box.max.y < y - below) continue;
        hits.length = 0;
        o.raycast(ray, hits);
        for (const h of hits) {
          if (!h.face) continue;
          const ny = _d.copy(h.face.normal).transformDirection(o.matrixWorld).y;
          if (ny > 0.6 && (best == null || h.point.y > best)) best = h.point.y;
        }
      }
      return best;
    },
  };
}

// ── Targets ──
/**
 * Where a target is now (world) → out, or null. A target: a THREE.Vector3 (world), an Object3D (its middle; someone:
 * their face; a camera: where it is) or a function giving one (world.targetOf makes them from names).
 */
export function targetPoint(tg, out = new THREE.Vector3()) {
  if (!tg) return null;
  if (typeof tg === "function") return targetPoint(tg(), out);
  if (tg.isVector3) return out.copy(tg);
  if (tg.isObject3D) {
    const c = tg.userData.person?.three, head = c?.head;
    if (head) {
      head.updateWorldMatrix(true, false);
      return c.model ? head.getWorldPosition(out) : out.set(0, 0.15, 0.05).applyMatrix4(head.matrixWorld);
    }
    if (tg.isCamera) return tg.getWorldPosition(out);
    const box = new THREE.Box3().setFromObject(tg);
    return box.isEmpty() ? tg.getWorldPosition(out) : box.getCenter(out);
  }
  if ("x" in tg) return out.set(tg.x, tg.y ?? 0, tg.z);
  return null;
}

// ── The rig ─────────────────────────────────────────────────────────────────────────────────────────────────────
// The bones' turns that no channel sets (an ankle's y…): the IK may leave them turned, so they go back to 0 first.
const freeOf = new WeakMap();
function freeTurns(sk) {
  let out = freeOf.get(sk);
  if (!out) {
    out = {};
    for (const b of sk.bones) {
      const set = new Set(Object.values(b.axes || {}).map((a) => a.turn).filter(Boolean));
      out[b.id] = ["x", "y", "z"].filter((a) => !set.has(a));
    }
    freeOf.set(sk, out);
  }
  return out;
}
const HAND_TIP = new THREE.Vector3(0, -0.05, 0.01);   // the middle of the paw, in the wrist
const FOOT_TIP = new THREE.Vector3(0, 0, 0);          // the ankle (the foot's own turn stays as posed)

/**
 * A rig for character c (buildCharacter's): makeRig(c) → rig; rig.update(dt) after applyPose, every frame.
 * rig.look(target, { weight }), rig.reach(j, target, { weight }), rig.feet = probe (groundProbe(…), or null).
 * A target is a THREE.Vector3 (world), an Object3D (its middle; someone: their head), or a function giving one.
 */
export function makeRig(c, { feet = null } = {}) {
  const sk = SKELETONS.body;
  const free = sk ? freeTurns(sk) : {};
  const springs = c.springs || (c.springs = springsOf(c.root));
  const eyesAt = (c.eyes || []).map((e) => e.position.clone());
  const look = { target: null, weight: 1, w: 0 };
  const arms = [0, 1].map(() => ({ target: null, w: 0 }));
  const legs = [0, 1].map(() => ({ d: 0 }));
  let drop = 0;
  const rig = {
    springs,
    feet,
    /** The head and eyes follow target (null: back to the pose). weight 0 … 1: how much. */
    look(target, { weight = 1 } = {}) { look.target = target; look.weight = clamp(weight, 0, 1); },
    get looking() { return look.target; },
    /** Hand j (0: their right, 1: their left) to target, weight 0 (as posed) … 1 (there); null: as posed. */
    reach(j, target, { weight = 1 } = {}) { arms[j].target = target; arms[j].w = target ? clamp(weight, 0, 1) : 0; },
    /** How far hand j is on its way: 0 (posed) … 1 (there), and to what */
    reached: (j) => arms[j].w,
    reaching: (j) => arms[j].target,
    /** Where hand j is (world). */
    handAt(j, out = new THREE.Vector3()) { const h = c.bones.wrist[j]; h.updateWorldMatrix(true, false); return out.copy(HAND_TIP).applyMatrix4(h.matrixWorld); },
    update(dt, { standing = true } = {}) {
      // (the turns no channel sets, back to none)
      for (const [id, axes] of Object.entries(free)) {
        if (!axes.length) continue;
        for (const o of [].concat(c.bones[id])) for (const a of axes) o.rotation[a] = 0;
      }
      if (feet && standing) plantFeet(dt);
      else { drop *= Math.max(0, 1 - dt * 8); legs.forEach((l) => { l.d *= Math.max(0, 1 - dt * 8); }); c.body.position.y += drop; }
      reachHands(dt);
      lookAt(dt);
      if (c.root.visible) stepSprings(springs, dt);
    },
  };

  // ── look-at: the head turns (as far as its channels go), the eyes glance the rest of the way ──
  const _lt = new THREE.Vector3(), _from = new THREE.Vector3();
  function lookAt(dt) {
    const p = targetPoint(look.target, _lt);
    const turnCh = CHANNELS["head.turn"], nodCh = CHANNELS["head.nod"];
    let want = 0, yaw = 0, pitch = 0;
    if (p && turnCh && nodCh) {
      const head = c.bones.head, neck = c.bones.neck;
      neck.updateWorldMatrix(true, false);
      head.updateWorldMatrix(false, false);
      _from.set(0, 0.15, 0).applyMatrix4(head.matrixWorld);
      neck.getWorldQuaternion(_qw);
      const d = _d.subVectors(p, _from).applyQuaternion(_qw.invert());
      yaw = Math.atan2(d.x, d.z);
      pitch = Math.atan2(-d.y, Math.hypot(d.x, d.z));
      // behind them: they don't (from 120° round, fading out by 150°)
      want = look.weight * clamp((150 - Math.abs(yaw) / D2R) / 30, 0, 1);
    }
    look.w += (want - look.w) * Math.min(1, dt * 5);
    if (look.w < 0.002) { c.eyes?.forEach((e, i) => e.position.copy(eyesAt[i])); return; }
    if (!p) return;
    const head = c.bones.head;
    // (as far as the channel goes, a little less: a turn to the very end looks strained)
    const range = (ch, f) => { const a = ch.min * ch.k * D2R * f, b = ch.max * ch.k * D2R * f; return [Math.min(a, b), Math.max(a, b)]; };
    const y = clamp(yaw, ...range(turnCh, 0.85)), x = clamp(pitch, ...range(nodCh, 0.8));
    head.rotation.y += (y - head.rotation.y) * look.w;
    head.rotation.x += (x - head.rotation.x) * look.w;
    // the eyes: what's left of the way, a little glance
    const gx = clamp((yaw - y) / (40 * D2R), -1, 1), gy = clamp((pitch - x) / (30 * D2R), -1, 1);
    c.eyes?.forEach((e, i) => { e.position.x = eyesAt[i].x + gx * 0.012 * look.w; e.position.y = eyesAt[i].y - gy * 0.01 * look.w; });
  }

  // ── reach: a hand to a point, the elbow down and back ──
  const _ht = new THREE.Vector3(), _pole = new THREE.Vector3();
  function reachHands(dt) {
    const bend = CHANNELS["elbow.bend"];
    if (!bend) return;
    arms.forEach((a, j) => {
      if (!(a.w > 0) || !a.target) return;
      const p = targetPoint(a.target, _ht);
      if (!p) return;
      const s = j ? 1 : -1;
      c.body.getWorldQuaternion(_qw);
      _pole.set(s * 0.6, -0.5, -1).normalize().applyQuaternion(_qw);
      twoBone(c.bones.shoulder[j], c.bones.elbow[j], c.bones.wrist[j], HAND_TIP, p, _pole, a.w, bend);
    });
  }

  // ── feet: each on the floor under it (steps, a slope); the hips go down for the lower one ──
  const _ft = [new THREE.Vector3(), new THREE.Vector3()];
  function plantFeet(dt) {
    const bend = CHANNELS["knee.bend"];
    if (!bend) return;
    c.root.updateWorldMatrix(true, true);
    const base = c.root.getWorldPosition(_c).y, k = Math.min(1, dt * 14);
    legs.forEach((l, j) => {
      const ankle = c.bones.ankle[j], at = _ft[j].setFromMatrixPosition(ankle.matrixWorld);
      const g = feet.at(at.x, base + 0.45, at.z, 0.9);
      const d = g == null ? 0 : clamp(g - base, -0.35, 0.35);
      l.d += (d - l.d) * k;
      at.y += l.d;
    });
    const want = Math.min(0, legs[0].d, legs[1].d);
    drop += (want - drop) * k;
    c.body.position.y += drop;
    c.body.updateWorldMatrix(true, true);
    c.body.getWorldQuaternion(_qw);
    _pole.set(0, 0, 1).applyQuaternion(_qw);
    legs.forEach((l, j) => {
      if (Math.abs(l.d - drop) < 0.004) return;   // (on the floor as posed)
      const ankle = c.bones.ankle[j];
      ankle.getWorldQuaternion(_q2);   // (the foot keeps its turn in the world: flat on the step)
      const keep = _q2.clone();
      twoBone(c.bones.hip[j], c.bones.knee[j], ankle, FOOT_TIP, _ft[j], _pole, 1, bend);
      ankle.parent.updateWorldMatrix(true, false);
      ankle.parent.getWorldQuaternion(_qp);
      ankle.quaternion.copy(_qp.invert().multiply(keep));
    });
  }
  c.root.userData.rig = rig;
  rig.head = c.bones.head;
  return rig;
}
