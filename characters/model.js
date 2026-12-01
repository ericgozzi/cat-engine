// A character that isn't one of ours (roadmap phase 10): a glTF model (.glb, from Blender, Mixamo…) with its skin and
// its animations, in a scene like anyone else. world.character("robot", { model: "content/models/robot.glb" }) (or a
// cast member whose `model` says so): it walks the paths, does moves, says things, looks at things. Its moves are its
// own animations, found by name: "walk" plays the clip called Walk (or walking, Walk_Cycle…), "dance" its Dance; one
// of its own clips by its exact name too. It wears what it came in (no wardrobe), and its arms don't reach (no IK yet).
// three's GLTFLoader and SkeletonUtils load only when a scene has such a character (rule 5).
import * as THREE from "three";
import { textureURL } from "../core/materials.js";
import { targetPoint } from "./rig.js";

const PI = Math.PI, D2R = PI / 180;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const loaded = new Map();   // src → a promise of { scene, animations }
let tools = null;           // the addons, once
const addons = () => (tools ||= Promise.all([import("three/addons/loaders/GLTFLoader.js"), import("three/addons/utils/SkeletonUtils.js")])
  .then(([g, s]) => ({ GLTFLoader: g.GLTFLoader, clone: s.clone })));

/** A model's file, loaded once: src a path ("content/models/robot.glb", from the project) or a URL. */
export function loadModel(src) {
  if (!loaded.has(src)) loaded.set(src, addons().then(({ GLTFLoader }) => new GLTFLoader().loadAsync(textureURL(src))));
  return loaded.get(src);
}

// the moves a model's clips may stand for (ours → words its clips may have)
const ALIKE = {
  idle: ["idle", "stand", "breath", "rest"], walk: ["walk"], run: ["run", "jog", "sprint"], dance: ["dance"], wave: ["wave", "hello"],
  sleep: ["sleep", "lie", "lying"], sit: ["sit"], jump: ["jump"], cheer: ["cheer", "victory", "yes"], punch: ["punch"], kick: ["kick"],
};
/** The clip of `clips` that plays move `name`: its own name, else one that has it in its name, else a likely one. */
export function clipFor(clips, name) {
  if (!clips.length) return null;
  const low = String(name).toLowerCase(), named = (c) => c.name.toLowerCase();
  return clips.find((c) => named(c) === low)
    || clips.find((c) => named(c).split(/[^a-z0-9]+/).includes(low))
    || clips.find((c) => named(c).includes(low))
    || clips.find((c) => (ALIKE[low] || []).some((w) => named(c).includes(w)))
    || null;
}

/**
 * Build a model character under parent → c: { kind, model: true, root, head, clips, ready (a promise), play(move),
 * has(move), update(dt) }. model: a path or URL, or a loaded glTF ({ scene, animations }). height: as tall (m; none:
 * as made).
 */
export function buildModelCharacter(parent, kind, model, { height } = {}) {
  const root = new THREE.Group();
  root.name = kind;
  root.userData.character = kind;
  parent.add(root);
  let mixer = null, now = null, want = "idle";
  const c = {
    kind, model: true, root, head: null, clips: [], bones: {}, springs: [], eyes: [], props: {},
    /** play move (or one of its clips by name), cross-fading from what it played */
    play(move, fade = 0.3) {
      want = move;
      if (!mixer) return;
      const clip = clipFor(c.clips, move) || clipFor(c.clips, "idle") || c.clips[0];
      if (!clip || clip === now?.getClip()) return;
      const next = mixer.clipAction(clip);
      next.reset().setEffectiveWeight(1).play();
      if (now) now.crossFadeTo(next, fade, false);
      now = next;
    },
    /** does it have a clip for this move? */
    has: (move) => !!clipFor(c.clips, move),
    clipFor: (move) => clipFor(c.clips, move),
    update(dt) { mixer?.update(dt); },
  };
  const take = async (gltf) => {
    const { clone } = await addons();
    // (the file's geometries, materials and pictures are shared by everyone made from it: never taken off the GPU)
    gltf.scene.traverse((o) => {
      if (o.geometry) o.geometry.userData.shared = true;
      for (const m of [].concat(o.material || [])) {
        m.userData.shared = true;
        for (const v of Object.values(m)) if (v?.isTexture) v.userData.shared = true;
      }
    });
    const body = clone(gltf.scene);
    body.traverse((o) => {
      o.userData.character = kind;
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    if (height > 0) {
      const box = new THREE.Box3().setFromObject(body), h = box.max.y - box.min.y;
      if (h > 0) body.scale.multiplyScalar(height / h);
    }
    root.add(body);
    c.clips = gltf.animations || [];
    c.head = headBone(body);
    mixer = new THREE.AnimationMixer(body);
    c.play(want, 0);
    return c;
  };
  c.ready = (typeof model === "string" ? loadModel(model).then(take) : take(model)).catch((e) => {
    console.warn(`${kind}: the model ${typeof model === "string" ? model : ""} couldn't be loaded (${e.message})`);
    return c;
  });
  return c;
}
// its head: the bone called Head (mixamorigHead: GLTFLoader takes the ":" out; head, Head_01…), not the end of one (HeadTop_End)
function headBone(body) {
  let best = null;
  body.traverse((o) => {
    if (!best && /head(_?\d+)?$/.test(o.name.toLowerCase())) best = o;
  });
  return best;
}

/**
 * Its rig: the head looks at a point, as ours does (yaw ±70°, up and down ±40°), turned in the world whatever way its
 * bones go. → { look(target, { weight }), reach(), update(dt) }, as makeRig's (reach: not yet, it does nothing).
 */
export function makeModelRig(c) {
  const look = { target: null, weight: 1, w: 0 };
  const _p = new THREE.Vector3(), _h = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _e = new THREE.Euler();
  const rig = {
    springs: [], head: c.head,
    look(target, { weight = 1 } = {}) { look.target = target; look.weight = clamp(weight, 0, 1); },
    get looking() { return look.target; },
    reach() {}, reached: () => 0, reaching: () => null,
    update(dt) {
      rig.head = c.head;
      const head = c.head, p = head ? targetPoint(look.target, _p) : null;
      let want = 0, yaw = 0, pitch = 0;
      if (p) {
        head.updateWorldMatrix(true, false);
        head.getWorldPosition(_h);
        c.root.getWorldQuaternion(_r);
        const d = _p.sub(_h).applyQuaternion(_q.copy(_r).invert());
        yaw = Math.atan2(d.x, d.z);
        pitch = Math.atan2(-d.y, Math.hypot(d.x, d.z));
        want = look.weight * clamp((150 - Math.abs(yaw) / D2R) / 30, 0, 1);
      }
      look.w += (want - look.w) * Math.min(1, dt * 5);
      if (!p || look.w < 0.002) return;
      // the turn in the character's frame, put into the world, on top of what the clip did to the head
      const turn = _q.setFromEuler(_e.set(clamp(pitch, -40 * D2R, 40 * D2R), clamp(yaw, -70 * D2R, 70 * D2R), 0, "YXZ"));
      const world = _r.clone().multiply(turn).multiply(_r.clone().invert());
      const hw = head.getWorldQuaternion(new THREE.Quaternion());
      const target = world.multiply(hw);
      const parentQ = head.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      head.quaternion.slerp(parentQ.multiply(target), look.w);
    },
  };
  c.root.userData.rig = rig;
  return rig;
}
