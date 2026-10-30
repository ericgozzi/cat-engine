// A thing in the world: a piece of the layout (world.thing("sofa")), a part of one ("tv/screen"), or one added
// (world.add("lamp", …)). It moves, turns, changes colour, pops in and out, plays its animations, and can be tapped.
import * as THREE from "three";
import { playAnimation, animationsOf } from "../scene/animations.js";
import { notFound } from "./names.js";
import { pop } from "./clock.js";

const D2R = Math.PI / 180;

export function makeThing(world, name, o, asset = null) {
  const clock = world.clock, key = (what) => `thing("${name}").${what} #${o.id}`;
  const size = o.scale.clone();
  let shown = o.visible, wanted = shown;   // (shown: there now; wanted: popping in, or there)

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
    remove() { world.forget(thing); o.parent?.remove(o); },
    three: o,
  };
  return thing;
}

const inside = (x, o) => { for (; x; x = x.parent) if (x === o) return true; return false; };
const names = (o) => { const out = []; o.traverse((m) => { if (m !== o && m.name) out.push(m.name); }); return out; };
