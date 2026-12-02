// Probes the core and its plugins share (from the rig, roadmap phase 10; here since phase 18: the world uses them with
// or without characters). groundProbe: the floor under a point; targetPoint: where a target is now.
import * as THREE from "three";

const _t = new THREE.Vector3(), _d = new THREE.Vector3();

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
