// A thing in the world: a piece of the layout (world.thing("sofa")), a part of one ("tv/screen"), or one added
// (world.add("lamp", …)). It moves, turns, changes colour, pops in and out, plays its animations, and can be tapped.
// Constraints (phase 10): it can be attached to someone's bone (a hat on the head, a lantern in the hand), aim at
// something (a sunflower at the sun, a camera on a tripod at someone), keep its distance (a pet, a balloon, a drone).
import * as THREE from "three";
import { targetPoint } from "../characters/rig.js";
import { playAnimation, animationsOf } from "../scene/animations.js";
import { notFound } from "./names.js";
import { pop } from "./clock.js";

const D2R = Math.PI / 180;

export function makeThing(world, name, o, asset = null) {
  const clock = world.clock, key = (what) => `thing("${name}").${what} #${o.id}`;
  const size = o.scale.clone();
  let shown = o.visible, wanted = shown;   // (shown: there now; wanted: popping in, or there)
  let home = o.parent, aiming = null, keeping = null;   // (home: where it belongs when it's not attached; the constraints' stops)
  const _p = new THREE.Vector3(), _o = new THREE.Vector3();
  // where a target is, in the thing's parent's own frame (null: nowhere)
  const near = (tg) => { const p = targetPoint(tg, _p); return p && o.parent ? o.parent.worldToLocal(p) : null; };
  const turnTo = (from, to, k) => from + ((((to - from) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) * k;

  // a colour change needs the thing's own materials (the library's are shared by everything made of them)
  function ownMaterials(part) {
    const roots = [];
    if (part) o.traverse((m) => { if (m.name === part) roots.push(m); });
    else roots.push(o);
    if (!roots.length) throw notFound(`part of ${name}`, part, names(o));
    const out = new Set();
    for (const root of roots) root.traverse((m) => {
      if (!m.isMesh || !m.material?.color || m.material.opacity === 0) return;
      if (m.material.userData.shared) { m.material = m.material.clone(); m.material.userData = {}; }
      out.add(m.material);
    });
    return [...out];
  }

  const thing = {
    name,
    get position() { return { x: o.position.x, y: o.position.y, z: o.position.z }; },
    get turn() { return o.rotation.y / D2R; },
    /** Shown (or popping in)? thing.visible = false pops it out, true pops it in. */
    get visible() { return wanted; },
    set visible(on) { if (!!on !== wanted) (on ? thing.show() : thing.hide()); },
    /** Slide it to a spot, place, thing, or [x, z] / [x, z, y]: { over: seconds }. → true when it's there */
    moveTo(target, { over = 1 } = {}) {
      const p = world.pointOf(target), from = o.position.clone(), to = new THREE.Vector3(p.x, p.y ?? from.y, p.z);
      return clock.change(key("move"), over, (k) => o.position.lerpVectors(from, to, k));
    },
    /** Turn it to face this way, in degrees (0: as built; 90: a quarter turn left): { over } */
    turnTo(degrees, { over = 0.6 } = {}) {
      const from = o.rotation.y, to = degrees * D2R;
      return clock.change(key("turn"), over, (k) => { o.rotation.y = from + (to - from) * k; });
    },
    /** Bigger or smaller (1: as built): { over } */
    scaleTo(s, { over = 0.6 } = {}) {
      const from = o.scale.clone(), to = size.clone().multiplyScalar(s);
      return clock.change(key("scale"), over, (k) => o.scale.lerpVectors(from, to, k));
    },
    /** Paint it (or its parts of that name: { part: "shade" }): { over } */
    color(c, { part, over = 0.6 } = {}) {
      const mats = ownMaterials(part), from = mats.map((m) => m.color.clone()), to = new THREE.Color(c);
      return clock.change(key(`color:${part || ""}`), over, (k) => mats.forEach((m, i) => m.color.lerpColors(from[i], to, k)));
    },
    /** Pop in (it grows from nothing, a little too big and back) */
    show({ over = 0.45 } = {}) {
      wanted = true;
      if (!shown) o.scale.copy(size).multiplyScalar(0.001);
      shown = o.visible = true;
      const from = o.scale.clone();
      return clock.change(key("scale"), over, (k) => o.scale.lerpVectors(from, size, k), pop);
    },
    /** Pop out */
    hide({ over = 0.3 } = {}) {
      wanted = false;
      const from = o.scale.clone(), tiny = size.clone().multiplyScalar(0.001);
      return clock.change(key("scale"), over, (k) => {
        o.scale.lerpVectors(from, tiny, k);
        if (k >= 1) { o.visible = shown = false; o.scale.copy(size); }   // (gone: back to its size, for next time)
      });
    },
    /** Play one of its animations (a door opening, the fan spinning…), or "still" */
    play(animation) {
      if (asset && animation !== "still" && !animationsOf(asset)[animation]) throw notFound(`animation of ${name}`, animation, Object.keys(animationsOf(asset)));
      if (!playAnimation(o, animation)) throw new Error(`${name} has no animations`);
      return thing;
    },
    /** thing.on("tap", fn) → off() */
    on(event, fn) { return world.listen(event, fn, (e) => e.thing === thing || inside(e.object, o)); },

    // ── constraints (phase 10) ──
    /** Attach it to someone (a bone: { bone: "hand" | "left hand" | "head" | "back"…, see person.bone) or to another
     *  thing: it goes where they go. Where it is now, unless { at: [x, y, z] } (from the bone). → the thing */
    attachTo(target, { bone, at } = {}) {
      const who = typeof target === "string" ? world.characters.find((p) => p.name === target) : target?.bone ? target : null;
      const host = who ? who.bone(bone ?? "hips") : typeof target === "string" ? world.thing(target).three : target?.three?.isObject3D ? target.three : target?.isObject3D ? target : null;
      if (!host) throw new Error(`${name}.attachTo: someone or a thing, not ${JSON.stringify(target)}`);
      if (!o.userData.attached) home = o.parent;
      o.userData.attached = true;
      if (at) { host.add(o); o.position.set(...at); } else host.attach(o);
      return thing;
    },
    /** Off whoever it was attached to: it stays where it is now, in the scene. → the thing */
    detach() {
      if (o.userData.attached) { delete o.userData.attached; (home || world.root).attach(o); }
      return thing;
    },
    /** Keep turning to face someone, a thing, "camera", a spot ({ tilt: true }: up and down too; { speed }: how fast,
     *  turns a second). null: stop. → the thing */
    aimAt(target, { tilt = false, speed = 4 } = {}) {
      aiming?.();
      aiming = null;
      const tg = world.targetOf(target);
      if (!tg) return thing;
      aiming = clock.every((dt) => {
        const p = near(tg);
        if (!p) return;
        const dx = p.x - o.position.x, dy = p.y - o.position.y, dz = p.z - o.position.z, k = Math.min(1, dt * speed);
        if (dx || dz) o.rotation.y = turnTo(o.rotation.y, Math.atan2(dx, dz), k);
        if (tilt) o.rotation.x += (-Math.atan2(dy, Math.hypot(dx, dz)) - o.rotation.x) * k;
      });
      return thing;
    },
    /** Keep near someone or something: no farther than max (m), no nearer than min, moving over the floor at speed
     *  (m/s), facing the way it goes ({ face: false }: not). null: stop. → the thing */
    keepNear(target, { min = 0.8, max = 1.5, speed = 1.2, face = true } = {}) {
      keeping?.();
      keeping = null;
      const tg = world.targetOf(target);
      if (!tg) return thing;
      keeping = clock.every((dt) => {
        const p = near(tg);
        if (!p) return;
        const d = _o.set(p.x - o.position.x, 0, p.z - o.position.z), len = d.length();
        const want = len > max ? len - max : len < min ? len - min : 0;
        if (!want || !len) return;
        const step = Math.sign(want) * Math.min(Math.abs(want), speed * dt);
        o.position.addScaledVector(d.normalize(), step);
        if (face) o.rotation.y = turnTo(o.rotation.y, Math.atan2(d.x, d.z) + (step < 0 ? Math.PI : 0), Math.min(1, dt * 6));
      });
      return thing;
    },
    remove() { aiming?.(); keeping?.(); world.forget(thing); o.parent?.remove(o); },
    three: o,
  };
  return thing;
}

const inside = (x, o) => { for (; x; x = x.parent) if (x === o) return true; return false; };
const names = (o) => { const out = []; o.traverse((m) => { if (m !== o && m.name) out.push(m.name); }); return out; };
