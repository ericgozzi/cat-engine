// The camera, the easy way: look at a room, a thing, someone; back to seeing it all; go round; zoom. Shots too: the
// scene's own cameras (made in the editor: cut to one, glide to it), shots of someone (a close-up, a portrait…), going
// along with someone who walks, and pictures of someone (world.snapshot: a profile picture).
// For any camera and OrbitControls (open() gives the stage's; an app with its own: createWorld(json, { camera,
// controls }), and it draws through world.camera.view).
//
// The view people turn and zoom is the camera they gave (flat, in the stage: a diorama). A shot is seen through a
// second camera, in perspective: on the way to a shot it starts as the flat view's double (far away, nearly flat, the
// same size), so the glide doesn't jump; on the way back it ends there, and the flat one takes over again.
import * as THREE from "three";
import { camerasOf, cameraPose, CAMERA_FOV, filtersAt } from "../scene/lighting.js";
import { filtersOf } from "../scene/filters.js";
import { notFound } from "./names.js";
import { quietly, Interrupted } from "./clock.js";

const D2R = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
/** A camera move: gently in at the end, and off at `speed` (0: from standing; the rest of the move's length per
 *  `over`, up to 3: it stays one curve from 0 to 1). A move that takes over from another one goes on at the speed that
 *  one had, instead of stopping dead and starting again. */
const eased = (speed = 0) => (x) => speed * (x * x * x - 2 * x * x + x) + 3 * x * x - 2 * x * x * x;
const wrap = (a) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
const KEY = "world.camera";

/** How far the flat view's double stands, in perspective (far: so nearly flat that taking over from it doesn't show) */
const FAR = 400;
/** How far a shot's camera moves before what's in its way is looked for again (m): a look through the house is slow,
 *  every frame of a glide would stutter on a phone */
const CUT_EVERY = 0.15;
/** A shot's lens (degrees, from top to bottom of the view) */
export const SHOT_FOV = 30;
/** The shots of someone: y: the middle of the view (m), on: what's in the middle ("face", or "body": between their
 *  feet and their face, so someone lying down is in it too), frame: how much is seen (the view's height, m), tilt: how
 *  far the camera looks down at them (degrees). From their body: feet, height (feet to the top of the head), the
 *  head's middle and size. */
export const SHOTS = {
  closeup: (b) => ({ y: b.face.y - b.headSize * 0.1, on: "face", frame: b.headSize * 2.3, tilt: 5 }),
  portrait: (b) => ({ y: b.face.y - b.headSize * 0.35, on: "face", frame: b.headSize * 2.6, tilt: 9 }),
  full: (b) => ({ y: b.feet + b.height * 0.5, on: "body", frame: b.height * 1.3, tilt: 14 }),
  wide: (b) => ({ y: b.feet + b.height * 0.45, on: "body", frame: Math.max(3, b.height * 3.5), tilt: 26 }),
};
/** Where from, round someone: degrees from their front (+: their left) */
const SIDES = { front: 0, left: 90, right: -90, back: 180 };

// ── A pose of the shot camera: look (where it looks, world), dir (from there to the camera), dist, frame (how much it
// sees there, top to bottom); its lens follows from them.
function applyPose(cam, p) {
  cam.position.copy(p.look).addScaledVector(p.dir, p.dist);
  cam.up.copy(UP);
  cam.lookAt(p.look);
  cam.fov = (2 * Math.atan(p.frame / 2 / p.dist)) / D2R;
  cam.near = THREE.MathUtils.clamp(p.dist * 0.02, 0.02, 2);
  cam.far = p.dist + 200;
  cam.updateProjectionMatrix();
}
// (fixed: a camera put there by hand, the scene's or a view's: it shows what it sees, as in the editor; nothing's taken out of its way)
const clonePose = (p) => ({ look: p.look.clone(), dir: p.dir.clone(), dist: p.dist, frame: p.frame, fixed: p.fixed });
const geo = (a, b, k) => a * Math.pow(b / a, k);

/** On the way between two poses. Closing in, it gets over there before it's close (what it goes to stays in the view);
 *  going out, the same way backwards. */
function lerpPose(a, b, k) {
  if (b.frame > a.frame * 1.0001) return lerpPose(b, a, 1 - k);
  const frame = geo(a.frame, b.frame, k), far = a.look.distanceTo(b.look);
  // (the look goes ahead of k as far as it takes: the larger of the two, without a corner where they cross)
  const need = far > 1e-6 ? 1 - (0.3 * frame) / far : 0, soft = (k + need + Math.sqrt((k - need) ** 2 + 0.02)) / 2;
  const kLook = k + (Math.min(1, soft) - k) * Math.sin(Math.PI * k) * (1 - b.frame / a.frame);   // (just as much as it's closing in: from one shot to the next it's even)
  const q = new THREE.Quaternion().setFromUnitVectors(a.dir, b.dir);
  return {
    look: a.look.clone().lerp(b.look, kLook),
    dir: a.dir.clone().applyQuaternion(new THREE.Quaternion().slerp(q, k)).normalize(),
    dist: geo(a.dist, b.dist, k), frame, fixed: b.fixed,
  };
}

/** What stands between a shot's camera and who it looks at (a cooker hood, the wall cabinets, a fridge) is out of the
 *  picture while it does, as the diorama's walls fold down when they face the view. Never anyone, and not what's right
 *  by them (the pot on the hob). hidden: a Set of what's out now (what isn't in the way any more comes back). */
const ray = new THREE.Raycaster();
function cutAway(root, cam, p, hidden) {
  for (const o of hidden) o.visible = true;
  hidden.clear();
  if (p.fixed || !(p.dist < 8)) return;   // (put there by hand; or from afar, as the diorama: nothing in the way)
  cam.updateMatrixWorld();
  const up = UP.clone().addScaledVector(p.dir, -p.dir.y).normalize(), side = new THREE.Vector3().crossVectors(up, p.dir).normalize();
  const f = p.frame;
  const aims = [[0, 0], [0, 0.22], [0, -0.22], [0.2, 0], [-0.2, 0], [0, 0.4]].map(([x, y]) => p.look.clone().addScaledVector(side, x * f).addScaledVector(up, y * f));
  const from = cam.position;
  ray.camera = cam;   // (sprites ask for it)
  for (const aim of aims) {
    const d = aim.distanceTo(from);
    ray.set(from, aim.clone().sub(from).normalize());
    ray.far = d - Math.max(0.35, d * 0.12);
    for (const h of ray.intersectObject(root, true)) {
      const o = h.object;
      if (!o.visible || o.isSprite || !o.isMesh || hidden.has(o)) continue;
      let person = false;
      for (let x = o; x && x !== root; x = x.parent) if (x.userData.person) { person = true; break; }
      if (person) continue;
      o.visible = false;
      hidden.add(o);
    }
  }
}

/** A camera's pose as the shot camera's (a flat one: its double, far away). */
function poseOf(camera, target) {
  const off = camera.position.clone().sub(target), dir = off.clone().normalize();
  if (camera.isOrthographicCamera) return { look: target.clone(), dir, dist: FAR, frame: (camera.top - camera.bottom) / camera.zoom };
  const dist = off.length();
  return { look: target.clone(), dir, dist, frame: (2 * dist * Math.tan((camera.fov * D2R) / 2)) / (camera.zoom || 1) };
}

/** Someone's (or something's) body, in the world: { at (their feet), feet, height, face, headSize, facing, person } */
function bodyOf(world, target) {
  const person = typeof target === "string" ? world.characters.find((p) => p.name === target) : target?.three?.head ? target : null;
  if (person) {
    person.update?.(world.clock.now, 0);   // (where they are now: just told to be somewhere else, they're not drawn there yet)
    const c = person.three;
    c.root.updateWorldMatrix(true, true);
    const at = c.root.getWorldPosition(new THREE.Vector3());
    const face = c.head.localToWorld(new THREE.Vector3(0, 0.15, 0)), headSize = 0.34 * c.head.getWorldScale(new THREE.Vector3()).y;
    const fwd = c.root.getWorldDirection(new THREE.Vector3());
    return { person, at, feet: at.y, height: face.y + headSize / 2 - at.y, face, headSize, facing: Math.atan2(fwd.x, fwd.z) };
  }
  // a thing, a spot, a place, a room, a point: as tall as the thing (else as someone is)
  const p = world.pointOf(target), root = world.root;
  root.updateWorldMatrix(true, false);
  const at = root.localToWorld(new THREE.Vector3(p.x, p.y ?? 0, p.z));
  let height = 1;
  if (p.thing) {
    const box = new THREE.Box3().setFromObject(world.thing(target).three);
    if (!box.isEmpty()) { at.y = box.min.y; height = Math.max(0.1, box.max.y - box.min.y); }
  }
  const headSize = Math.min(0.45, height * 0.4);
  const turn = p.rot != null ? p.rot + new THREE.Euler().setFromQuaternion(root.getWorldQuaternion(new THREE.Quaternion()), "YXZ").y : null;
  return { person: null, at, feet: at.y, height, face: new THREE.Vector3(at.x, at.y + height - headSize / 2, at.z), headSize, facing: turn };
}

/** A shot of someone (or something) → a pose. viewDir: where the view is seen from now (for from: "view"); keep: the
 *  pose of this shot a moment ago (following them: from the same side, the same way, just where they are now). */
export function shotPose(world, target, { shot = "portrait", from, zoom = 1, raise = 0 } = {}, viewDir, keep) {
  const S = SHOTS[shot];
  if (!S) throw notFound("shot", shot, Object.keys(SHOTS));
  const b = bodyOf(world, target), s = S(b);
  const side = from ?? (b.facing != null ? "front" : "view");
  if (typeof side === "string" && side !== "view" && !(side in SIDES)) throw notFound("side", side, [...Object.keys(SIDES), "view"]);
  const fromView = viewDir ? Math.atan2(viewDir.x, viewDir.z) : Math.PI / 4;
  const round = typeof side === "number" ? side * D2R : side === "view" ? 0 : SIDES[side] * D2R;
  // (round from their front; from the view's side when it's said, or when there's no front to go by)
  const az = side === "view" || b.facing == null ? fromView + (typeof side === "number" ? round : 0) : b.facing + round;
  const tilt = s.tilt * D2R, dir = keep?.dir.clone() ?? new THREE.Vector3(Math.sin(az) * Math.cos(tilt), Math.sin(tilt), Math.cos(az) * Math.cos(tilt));
  const frame = keep?.frame ?? s.frame / zoom, dist = keep?.dist ?? frame / 2 / Math.tan((SHOT_FOV * D2R) / 2);
  const mid = s.on === "face" ? b.face : b.at.clone().lerp(b.face, 0.5), look = new THREE.Vector3(mid.x, s.y, mid.z);
  if (raise) look.addScaledVector(UP.clone().addScaledVector(dir, -dir.y).normalize(), -frame * raise);
  return { look, dir, dist, frame };
}

/** A camera of the scene (its name), or { at, look, fov } in the scene file's metres → a pose */
function scenePose(world, json, where) {
  let cam = where;
  if (typeof where === "string") {
    const c = camerasOf(json).find((x) => x.name === where);
    if (!c) throw notFound("camera", where, camerasOf(json).map((x) => x.name));
    cam = cameraPose(json, c, 0);
  }
  if (!cam?.at || !cam?.look) throw new Error("world.camera.moveTo: a camera's name, or { at: [x, y, z], look: [x, y, z], fov }");
  const root = world.root;
  root.updateWorldMatrix(true, false);
  const at = root.localToWorld(new THREE.Vector3(...cam.at)), look = root.localToWorld(new THREE.Vector3(...cam.look));
  const off = at.clone().sub(look), dist = Math.max(1e-3, off.length());
  return { look, dir: off.normalize(), dist, frame: (2 * dist * Math.tan(((cam.fov ?? CAMERA_FOV) * D2R) / 2)) / (cam.zoom ?? 1), fixed: true };
}

/** → world.camera. Where the camera looks when it's made is "home". high: how high it looks at a place (m). */
export function makeCamera(world, camera, controls, { high = 0.6, json = {} } = {}) {
  const home = { target: controls.target.clone(), zoom: camera.zoom };
  const azimuth = () => { const o = camera.position.clone().sub(controls.target); return Math.atan2(o.x, o.z); };
  const homeAz = azimuth();
  const shot = new THREE.PerspectiveCamera(SHOT_FOV, 1, 0.05, 400);
  shot.name = "shot";
  let view = camera, cur = null, userControls = controls.enabled, follow = null;
  let shotOf = null, ownFilters = null;   // (the scene's camera the shot is from; filters set by the page)
  const hidden = new Set();   // (what's out of the shot: in the way)

  const aspect = () => (camera.isOrthographicCamera ? (camera.right - camera.left) / (camera.top - camera.bottom) : camera.aspect);
  // how it's moving now, in views per second, for the move that takes over (see eased)
  const moving = { pose: null, at: -1, look: new THREE.Vector3(), zoom: 0, when: -1 };
  function track(p) {
    const now = world.clock.now, dt = now - moving.at;
    if (moving.pose && dt > 0 && dt < 0.2) {
      moving.look.copy(p.look).sub(moving.pose.look).divideScalar(dt * p.frame);
      moving.zoom = Math.log(p.frame / moving.pose.frame) / dt;
      moving.when = now;
    }
    moving.pose = clonePose(p);
    moving.at = now;
  }
  /** The speed a move from a to b sets off at, to go on from how it's moving now (not when it's going the other way). */
  function speedInto(a, b, over) {
    if (!(over > 0) || world.clock.now - moving.when > 0.1) return 0;
    const path = b.look.clone().sub(a.look).divideScalar(a.frame), zoom = Math.log(b.frame / a.frame), len = path.lengthSq() + zoom * zoom;
    if (len < 1e-6) return 0;
    return THREE.MathUtils.clamp(((moving.look.dot(path) + moving.zoom * zoom) / len) * over, 0, 3);
  }
  let cutAt = null;   // (where the camera was when what's in the way was looked for)
  const set = (p, last = false) => {
    cur = p;
    track(p);
    shot.aspect = aspect();
    applyPose(shot, p);
    if (last || !cutAt || shot.position.distanceTo(cutAt) > CUT_EVERY) {
      cutAway(world.root, shot, p, hidden);
      (cutAt ??= new THREE.Vector3()).copy(shot.position);
    }
  };
  const viewDir = () => (view === shot ? cur.dir : camera.position.clone().sub(controls.target).normalize());
  function into() { if (view !== shot) { userControls = controls.enabled; controls.enabled = false; view = shot; } }
  function leave() {
    if (view !== shot) return;
    view = camera; controls.enabled = userControls;
    for (const o of hidden) o.visible = true;
    hidden.clear();
  }

  /** Glide the shot camera to a pose (or to () => a pose, when it moves) */
  function glide(to, over, then) {
    shotOf = null;   // (moveTo says which of the scene's cameras it goes to: its filters)
    const from = view === shot ? clonePose(cur) : poseOf(camera, controls.target), want = typeof to === "function" ? to : () => to;
    const curve = eased(speedInto(from, want(), over));
    into();
    const done = world.clock.change(KEY, over, (k) => { set(k >= 1 ? clonePose(want()) : lerpPose(from, want(), k), k >= 1); if (k >= 1) then?.(); }, curve);
    if (!(over > 0)) { moving.pose = null; moving.when = -1; }   // (a cut isn't moving fast: the next move sets off from standing)
    return done;
  }
  /** From a shot back to the flat view (as it is then: it may move on the way) */
  const back = (over) => glide(() => poseOf(camera, controls.target), over, leave);

  /** The flat view, moved: k 0 → 1 */
  function flat(target, zoom, turn, tilt = null) {
    const fromT = controls.target.clone(), fromZ = camera.zoom, off = camera.position.clone().sub(controls.target);
    const toT = target ?? fromT, toZ = zoom ?? fromZ;
    const round = new THREE.Spherical().setFromVector3(off), fromTilt = round.phi;
    return (k) => {
      controls.target.lerpVectors(fromT, toT, k);
      camera.zoom = fromZ * Math.pow(toZ / fromZ, k);   // (a zoom looks even when it goes by the same ratio each moment)
      // (tilt: how far from straight down it looks; said by a camera view)
      if (tilt != null) off.setFromSphericalCoords(round.radius, fromTilt + (tilt - fromTilt) * k, round.theta);
      camera.position.copy(controls.target).add(off.clone().applyAxisAngle(UP, turn * k));
      camera.updateProjectionMatrix();
      track(poseOf(camera, controls.target));
    };
  }
  function move(target, zoom, turn, over, tilt = null) {
    stopFollowing();
    if (tilt != null) {   // (a view may look from further round than people can turn it themselves)
      controls.minPolarAngle = Math.min(controls.minPolarAngle ?? tilt, tilt);
      controls.maxPolarAngle = Math.max(controls.maxPolarAngle ?? tilt, tilt);
    }
    if (view === shot) { flat(target, zoom, turn, tilt)(1); return back(over); }   // (the flat view, there at once; and back to it)
    const from = poseOf(camera, controls.target), to = { look: target ?? from.look, frame: (from.frame * camera.zoom) / (zoom ?? camera.zoom) };
    return world.clock.change(KEY, over, flat(target, zoom, turn, tilt), eased(speedInto(from, to, over)));
  }
  function stopFollowing() {
    if (!follow) return;
    const f = follow;
    follow = null;
    f.stop();
    f.reject(new Interrupted(`${KEY}: follow`));
  }
  /** Where someone (or something) is now, at their feet (world) */
  const feetOf = (target) => bodyOf(world, target).at;   // (the flat view's following)

  let spots = {};   // the world's camera views, by name (setSpots)
  const cam = {
    /** The camera views of a world (its file's cameraSpots). Each one says all about itself:
     *  { name, projection: "iso", look: [x, y, z], zoom, turn, tilt }: the flat view, that people can still turn and zoom
     *  (turn: degrees round from the usual corner, tilt: degrees from straight down: 0 is a plan), or
     *  { name, projection: "perspective", at: [x, y, z], look: [x, y, z], fov, zoom }: a fixed view (fov: the lens, in degrees). */
    setSpots(list = []) { spots = Object.fromEntries(list.map((s) => [s.name, s])); return cam; },
    /** The names of the camera views: the world's, and each loaded scene's own ("gym:front") */
    get spots() { return [...Object.keys(spots), ...world.names().scenes.flatMap((n) => world.scene(n).cameras.map((c) => `${n}:${c.name}`))]; },
    /** Go to a camera view, by its name: { over: seconds } */
    goTo(name, { over, view: given } = {}) {
      const cut = given ? -1 : name.indexOf(":");
      const s = given || spots[name] || (cut > 0 ? world.scene(name.slice(0, cut))?.cameras.find((c) => c.name === name.slice(cut + 1)) : null);
      if (!s) throw notFound("camera view", name, cam.spots);
      if (s.at && s.projection === "iso") {   // (a scene's camera, iso: the flat view, looking the way it looks)
        const d = new THREE.Vector3(...s.at).sub(new THREE.Vector3(...s.look));
        return cam.goTo(undefined, { over, view: { look: s.look, zoom: s.zoom, turn: (Math.atan2(d.x, d.z) - homeAz) / D2R, tilt: Math.acos(d.y / d.length()) / D2R } });
      }
      if (s.at) {   // (a zoom on a fixed view: a longer lens, from the same place)
        const half = Math.tan((((s.fov ?? CAMERA_FOV) * D2R) / 2)) / (s.zoom ?? 1);
        return cam.moveTo({ at: s.at, look: s.look, fov: (2 * Math.atan(half)) / D2R }, { over: over ?? 1.8 });
      }
      const p = world.root.position, to = new THREE.Vector3(s.look[0] + p.x, s.look[1] + p.y, s.look[2] + p.z);
      return move(to, s.zoom ?? 1, wrap(homeAz + (s.turn ?? 0) * D2R - azimuth()), over ?? 1.6, s.tilt == null ? null : Math.max(0.001, s.tilt * D2R));
    },
    /** Which way round a flat view { turn, tilt } stands from what it looks at: a unit [x, y, z] (for drawing it) */
    directionOf({ turn = 0, tilt = 55 } = {}) {
      const az = homeAz + turn * D2R, t = tilt * D2R;
      return [Math.sin(t) * Math.sin(az), Math.cos(t), Math.sin(t) * Math.cos(az)];
    },
    /** Where the flat view is now, as a camera view: { look, zoom, turn } */
    here() {
      const q = world.root.worldToLocal(controls.target.clone());
      const tilt = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)).phi;
      return { projection: "iso", look: [q.x, q.y, q.z], zoom: camera.zoom, turn: wrap(azimuth() - homeAz) / D2R, tilt: tilt / D2R };
    },
    /** Look at a room, thing, spot, someone, or [x, z]: { zoom (1: as at home), from: degrees round from home's side
     *  (180: from the other side), raise: how far up the view it sits (0.2: a fifth higher, for a card over the
     *  bottom), high: how high to look (m), over: seconds }.
     *  A shot of them ({ shot: "closeup" | "portrait" | "full" | "wide" }): in perspective, from: "front" | "left" |
     *  "right" | "back" | "view" (from where the view is) | degrees round from their front; zoom: closer (2: twice). */
    focus(target, { zoom, from, raise = 0, high: h = high, over, shot: s } = {}) {
      if (s) { stopFollowing(); return glide(shotPose(world, target, { shot: s, from, zoom, raise }, viewDir()), over ?? 1.8); }
      const p = world.pointOf(target), to = new THREE.Vector3(p.x, h, p.z).add(world.root.position), z = zoom ?? 1.8;
      if (raise && camera.isOrthographicCamera) {
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
        to.addScaledVector(up, -((camera.top - camera.bottom) / z) * raise);
      }
      return move(to, z, from == null ? 0 : wrap(homeAz + from * D2R - azimuth()), over ?? 1.1);
    },
    /** Glide to one of the scene's cameras (made in the editor), by its name, or to { at, look, fov } (the scene
     *  file's metres): { over: seconds } */
    moveTo(where, { over = 1.8 } = {}) {
      const p = scenePose(world, json, where);
      stopFollowing();
      const done = glide(p, over);
      if (typeof where === "string") shotOf = where;
      return done;
    },
    /** The filters the view is drawn through (engine/scene/filters.js; WebGPU only): the page's own if it set some
     *  (world.camera.filters = [{ kind: "bloom", power: 1 }]; null: the scene's again), else, in a shot from one of the
     *  scene's cameras (moveTo, cut), that camera's, keys and all. The flat view has none of its own. */
    get filters() {
      if (ownFilters) return filtersOf({ filters: ownFilters });
      const c = view === shot && shotOf ? camerasOf(json).find((x) => x.name === shotOf) : null;
      return c?.filters ? filtersAt(json, c, world.timeline?.sceneTime ?? world.clock.now) : [];
    },
    set filters(list) { ownFilters = Array.isArray(list) ? list.map((f) => ({ ...f })) : null; },
    /** Be seen through one of the scene's cameras at once (a cut) */
    cut(where) { return cam.moveTo(where, { over: 0 }); },
    /** Go along with someone (or something that moves) until the camera's told something else: the view keeps them in
     *  the middle. { shot, from, zoom, raise }: a shot of them that goes with them (as focus says; it stays on the side
     *  it starts on); without: the flat view (zoom, raise, high as focus). → done once they're in the view */
    follow(target, { shot: s, from, zoom, raise = 0, high: h = high, over = 1.2 } = {}) {
      stopFollowing();
      const [p, resolve, reject] = quietly();
      let stop;
      if (s) {
        const opts = { shot: s, from, zoom, raise }, p0 = shotPose(world, target, opts, viewDir());
        const want = () => shotPose(world, target, opts, null, p0);   // (from the side it started on, where they are now)
        let there = false;
        glide(want, over, () => { there = true; resolve(true); });   // (there: from then on, it goes along with them)
        stop = world.clock.every((dt) => {
          if (!there || view !== shot) return;
          const w = want();
          cur.look.lerp(w.look, 1 - Math.exp(-dt * 6));
          set(cur);
        });
      } else {
        if (view === shot) back(over);
        const z = zoom;
        let there = false;
        stop = world.clock.every((dt) => {
          const to = feetOf(target).setY(h), k = 1 - Math.exp(-dt * 3);
          if (raise && camera.isOrthographicCamera) {
            const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
            to.addScaledVector(up, -((camera.top - camera.bottom) / camera.zoom) * raise);
          }
          const d = to.sub(controls.target).multiplyScalar(k);
          controls.target.add(d);
          camera.position.add(d);
          if (z != null) { camera.zoom += (z - camera.zoom) * k; camera.updateProjectionMatrix(); }
          if (!there && view === camera && d.length() / k < 0.05 && (z == null || Math.abs(z - camera.zoom) < 0.02)) { there = true; resolve(true); }
        });
      }
      follow = { stop, reject: (e) => reject(e) };
      return p;
    },
    /** Stay where it is now (stop following, stop gliding) */
    stop() { stopFollowing(); world.clock.cancel(KEY); return cam; },
    /** Back to seeing it all */
    home({ over = 1.1 } = {}) { return move(home.target.clone(), home.zoom, 0, over); },
    /** Go round it, in degrees (+: to the left). In a shot: round what it looks at. */
    turn(degrees, { over = 1 } = {}) {
      if (view !== shot) return move(null, null, degrees * D2R, over);
      stopFollowing();
      const p = clonePose(cur);
      p.dir.applyAxisAngle(UP, degrees * D2R);
      return glide(p, over);
    },
    /** The flat view: how close (1: as at home). In a shot: z times closer than now. */
    zoom(z, { over = 0.8 } = {}) {
      if (view !== shot) return move(null, z, 0, over);
      stopFollowing();
      return glide({ ...clonePose(cur), dist: cur.dist / z, frame: cur.frame / z }, over);
    },
    /** The camera to draw through now: the flat view, or a shot's (open() does it; an app that draws the scene
     *  itself: renderer.render(scene, world.camera.view)) */
    get view() {
      if (view === shot) { shot.aspect = aspect(); shot.updateProjectionMatrix(); }
      return view;
    },
    /** In a shot (the scene's camera, someone's close-up…) rather than the flat view */
    get inShot() { return view === shot; },
    /** Let people turn and zoom it with the mouse / fingers (default: yes; not while in a shot) */
    set controls(on) { userControls = !!on; if (view !== shot) controls.enabled = !!on; },
    get controls() { return userControls; },
    /** The scene's cameras' names */
    get names() { return camerasOf(json).map((c) => c.name); },
  };
  return cam;
}

/**
 * A picture of someone (or something), from a camera of its own: the view doesn't move. → a promise of a data URL
 * (as: "blob" a Blob, "canvas" the canvas). { shot: "portrait" (as focus), from: "front", zoom, raise, size: 256 (px,
 * square), alone: true (no one and nothing else in it), background: a CSS colour (else see-through), type: "image/png" }
 */
export async function snapshot(world, renderer, target, { shot = "portrait", from = "front", zoom = 1, raise = 0, size = 256, alone = false, background = null, as = "dataURL", type = "image/png" } = {}) {
  if (!renderer) throw new Error("world.snapshot needs a screen: open(…), or createWorld(json, { renderer })");
  await renderer.ready;   // (the engine's renderer: drawn and read in one go, once it can draw)
  if (renderer.isNoRenderer) throw new Error("world.snapshot: this browser can't draw 3D");
  const person = typeof target === "string" ? world.characters.find((p) => p.name === target) : target?.three?.head ? target : null;
  const seen = world.camera?.view, dir = seen ? seen.getWorldDirection(new THREE.Vector3()).negate() : null;
  const pose = shotPose(world, target, { shot, from, zoom, raise }, dir);
  let scene = world.root;
  while (scene.parent) scene = scene.parent;

  // their name tag and bubble out of it; alone: everything else too
  const hidden = [];
  const hide = (o) => { if (o.visible) { o.visible = false; hidden.push(o); } };
  if (person) for (const o of person.three.root.children) if (o.isSprite) hide(o);
  if (alone) {
    let keep = person?.three.root ?? null;
    if (!keep) try { keep = world.thing(target).three; } catch { /* (a spot, a place: nothing of its own to keep) */ }
    while (keep && keep.parent && keep.parent !== world.root) keep = keep.parent;
    for (const o of world.root.children) if (o !== keep && !o.isLight) hide(o);
  }

  const cam = new THREE.PerspectiveCamera(SHOT_FOV, 1, 0.05, 400);
  applyPose(cam, pose);
  const inWay = new Set();
  if (!alone) cutAway(world.root, cam, pose, inWay);
  const buf = renderer.getDrawingBufferSize(new THREE.Vector2()), px = Math.max(1, Math.floor(Math.min(size, buf.x, buf.y)));
  const pr = renderer.getPixelRatio(), vp = renderer.getViewport(new THREE.Vector4()), sc = renderer.getScissor(new THREE.Vector4()), scOn = renderer.getScissorTest();
  const outC = document.createElement("canvas");
  outC.width = outC.height = size;
  try {
    // drawn in a corner of the screen's canvas, copied out, and the view drawn again before anyone sees it
    renderer.setViewport(0, 0, px / pr, px / pr);
    renderer.setScissor(0, 0, px / pr, px / pr);
    renderer.setScissorTest(true);
    scene.updateMatrixWorld(true);
    renderer.render(scene, cam);
    const g = outC.getContext("2d");
    if (background) { g.fillStyle = background; g.fillRect(0, 0, size, size); }
    g.drawImage(renderer.domElement, 0, renderer.isWebGPU ? 0 : buf.y - px, px, px, 0, 0, size, size);   // (WebGPU's viewport is counted from the top)
  } finally {
    for (const o of hidden) o.visible = true;
    for (const o of inWay) o.visible = true;
    renderer.setViewport(vp);
    renderer.setScissor(sc);
    renderer.setScissorTest(scOn);
    if (world.camera) renderer.render(scene, world.camera.view);
  }
  if (as === "canvas") return outC;
  if (as === "blob") return new Promise((resolve) => outC.toBlob(resolve, type));
  return outC.toDataURL(type);
}
