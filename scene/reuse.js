// What a scene built again takes from the one before it. The editor builds a scene again after an edit, and three.js's
// WebGPURenderer keys every shader by some objects themselves, not by what they are: the lights (a shader is made for the
// lights it has) and each ClippingGroup (each wall's own cut, scene/rooms.js). New ones, every shader made again: more
// than a second for a house, at every edit. The same objects, set afresh, keep them. loadScene's reuse.
import * as THREE from "three";

/** The kind an object is taken as (null: not kept): a light by its type and whether it casts shadows (both in the key). */
export function reuseKind(o) {
  if (o.isClippingGroup) return "ClippingGroup";
  if (o.parent?.isRectAreaLight || o.userData.areaShadow) return null;   // (an area light's shadow spot: its own)
  if (o.isPointLight || o.isSpotLight) return `${o.type}|${!!o.castShadow}`;
  return null;
}

/**
 * The objects of root (a scene's, built before; out of the view now) to use again → { take(kind, make) }: one of that
 * kind (reuseKind's) as if just made (at 0, no name, its own userData, no children), else make()'s. What was in a taken one
 * stays in root (so disposing root disposes it).
 */
export function reusePool(root) {
  const free = new Map();
  root?.traverse((o) => {
    const k = reuseKind(o);
    if (!k) return;
    if (!free.has(k)) free.set(k, []);
    free.get(k).push(o);
  });
  const left = new THREE.Group();
  left.name = "(left from the objects used again)";
  root?.add(left);
  return {
    take(kind, make) {
      const o = free.get(kind)?.shift();
      if (!o) return make();
      o.parent?.remove(o);
      for (const c of [...o.children]) left.add(c);
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
      o.visible = true; o.layers.set(0); o.name = ""; o.userData = {}; o.renderOrder = 0;
      if (o.isClippingGroup) Object.assign(o, { clippingPlanes: [], enabled: true, clipIntersection: false, clipShadows: false });
      if (o.target) { o.target.parent?.remove(o.target); o.target.position.set(0, 0, 0); }
      return o;
    },
  };
}
