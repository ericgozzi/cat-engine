// An interior from a scene file: the slab under it (it follows the rooms: a plan needn't be a rectangle), a floor per
// room (wood, or tiles), the walls with their doors and windows, cut like an architectural section, and a soft shadow
// under it all. Exterior walls ("ext") are full height and fold down when they face the camera (faceCamera);
// interior walls ("int") are cut low. Exterior walls go round the plan clockwise seen from above, so their outside is
// on the left of a → b.
import * as THREE from "three";
import { box, floorTexture } from "../core/kit.js";

export const WALL_STYLE = { color: "#F3EEE6", cap: "#4A4440", extH: 2.6, intH: 1.15, rimH: 0.28, doorH: 2.1, slab: "#D2C6B6" };

/** Build the interior in root (scene metres). rooms: resolveScene's. → { floors: { id: { mat, glow } }, catcher, glass, faceCamera(dir, dt) } */
export function buildRooms(root, json, rooms, center) {
  const S = { ...WALL_STYLE, ...json.wallStyle };

  const catcher = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.ShadowMaterial({ opacity: 0.12 }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.set(center.x, -0.31, center.z);
  catcher.receiveShadow = true;
  root.add(catcher);
  const slabs = [...Object.values(rooms), ...(json.slabs || []).map((s) => ({ x: s.rect[0], z: s.rect[1], w: s.rect[2], d: s.rect[3], color: s.color }))];
  for (const r of slabs) box(root, r.w + 0.3, 0.3, r.d + 0.3, r.color || S.slab, r.x + r.w / 2, -0.32, r.z + r.d / 2, { r: 0.02 });

  const floors = {};
  for (const [id, r] of Object.entries(rooms)) {
    if (!r.floor) continue;
    const tex = floorTexture(r.floor, r.tiles);
    tex.repeat.set(r.tiles ? r.w * 1.6 : r.w, r.tiles ? r.d * 1.6 : r.d);
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: "#FFD9A0", emissiveIntensity: 0 });
    const f = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.04, r.d), m);
    f.position.set(r.x + r.w / 2, -0.02, r.z + r.d / 2);
    f.receiveShadow = true;
    f.name = `floor:${id}`;
    f.userData.room = id;   // (which room: the editor picks rooms by it)
    root.add(f);
    floors[id] = { mat: m, glow: 0 };
  }

  const glass = new THREE.MeshStandardMaterial({ color: "#BFE3F2", transparent: true, opacity: 0.32, roughness: 0.05, emissive: "#FFC877", emissiveIntensity: 0 });
  const extWalls = [];
  (json.walls || []).forEach((w, index) => {
    const a = new THREE.Vector2(...w.a), b = new THREE.Vector2(...w.b);
    const len = a.distanceTo(b), dir = b.clone().sub(a).normalize();
    const ext = w.kind === "ext", t = ext ? 0.2 : 0.12;
    const g = new THREE.Group();
    g.position.set(a.x, 0, a.y);
    g.rotation.y = -Math.atan2(dir.y, dir.x);
    g.userData.wall = index;   // (which wall: the editor picks walls by it)
    root.add(g);
    const piece = (parent, s, e, y0, y1, color = S.color, thick = t) =>
      e - s > 0.001 && y1 - y0 > 0.001 && box(parent, e - s, y1 - y0, thick, color, (s + e) / 2, y0, 0, { r: 0 });

    const start = ext ? -t / 2 : 0, end = ext ? len + t / 2 : len;
    const ops = [...(w.openings || [])].sort((p, q) => p.from - q.from);

    if (!ext) {
      let cur = start;
      for (const o of ops) { piece(g, cur, o.from, 0, S.intH); piece(g, cur, o.from, S.intH, S.intH + 0.02, S.cap); cur = o.to; }
      piece(g, cur, end, 0, S.intH); piece(g, cur, end, S.intH, S.intH + 0.02, S.cap);
      return;
    }
    // a low rim: always there (with the door gaps), capped like a section
    let cur = start;
    for (const o of ops.filter((o) => o.type === "door").concat([{ from: end, to: end }])) {
      piece(g, cur, o.from, 0, S.rimH, S.color, t + 0.012);
      piece(g, cur, o.from, S.rimH, S.rimH + 0.02, S.cap, t + 0.012);
      cur = o.to;
    }
    // the full-height wall with its windows: folds down when it would block the view
    const full = new THREE.Group();
    g.add(full);
    cur = start;
    for (const o of ops) {
      piece(full, cur, o.from, 0, S.extH);
      if (o.type === "door") piece(full, o.from, o.to, S.doorH, S.extH);
      else {
        const sill = o.sill ?? 0.9, top = o.top ?? 2.15;
        piece(full, o.from, o.to, 0, sill);
        piece(full, o.from, o.to, top, S.extH);
        box(full, o.to - o.from, 0.04, t + 0.08, "#FFFFFF", (o.from + o.to) / 2, sill, 0, { r: 0.01 });
        const gl = new THREE.Mesh(new THREE.BoxGeometry(o.to - o.from, top - sill, 0.02), glass);
        gl.position.set((o.from + o.to) / 2, (sill + top) / 2, 0);
        full.add(gl);
      }
      cur = o.to;
    }
    piece(full, cur, end, 0, S.extH);
    extWalls.push({ full, normal: new THREE.Vector2(dir.y, -dir.x), s: 1 }); // outward
  });

  /** The exterior walls that face the camera (dir: its world direction) fold down; call every frame. */
  function faceCamera(dir, dt) {
    for (const w of extWalls) {
      const facing = -(w.normal.x * dir.x + w.normal.y * dir.z);
      w.s += ((facing > 0.2 ? 0 : 1) - w.s) * Math.min(1, dt * 8);
      w.full.scale.y = Math.max(0.001, w.s);
      w.full.visible = w.s > 0.01;
    }
  }
  return { floors, catcher, glass, faceCamera };
}
