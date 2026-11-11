// An interior from a scene file: the slab under it (it follows the rooms: a plan needn't be a rectangle), a floor per
// room (wood, or tiles), the walls with their doors and windows, cut like an architectural section, and a soft shadow
// under it all. Exterior walls ("ext") are full height and fold down when they face the camera (faceCamera);
// interior walls ("int") are cut low. Exterior walls go round the plan clockwise seen from above, so their outside is
// on the left of a → b. A room's floor and the walls can be made of a material (a room's material: "@oak", its floor
// colour tints it; wallStyle.material: the walls'), from the scene's own materials or the library's. Roofs (gable, hip,
// flat: on the outside walls' tops; showRoofs(false) to look in) and straight stairs, solid steps from the floor up.
import * as THREE from "three";
import { box, floorTexture } from "../core/kit.js";
import { findMaterial, standardMaterial, hasPattern, metreUVs } from "../core/materials.js";
import { levelOf, levelsOf } from "./data.js";

export const WALL_STYLE = { color: "#F3EEE6", cap: "#4A4440", extH: 2.6, intH: 1.15, rimH: 0.28, doorH: 2.1, slab: "#D2C6B6" };

/** Build the interior in root (scene metres). rooms: resolveScene's. → { floors: { id: { mat, glow } }, catcher, glass, faceCamera(dir, dt) } */
export function buildRooms(root, json, rooms, center) {
  const S = { ...WALL_STYLE, ...json.wallStyle };
  const materialOf = (v) => (typeof v === "string" && v ? findMaterial(v.replace(/^@/, ""), json.materials) : null);
  // the walls' material (in their colour, unless they have none of their own); the caps stay plain
  const wallMat = materialOf(S.material), wallM = wallMat && standardMaterial(wallMat, { tint: json.wallStyle?.color || wallMat.color });

  // the floors (levels): each thing at its floor's height, its walls as high as that floor says; tagged with it (the
  // editor shows a floor and what's below it)
  const lv = (id) => { const l = levelOf(json, id); return { y: id == null ? 0 : l.y ?? 0, extH: l.h ?? S.extH, intH: Math.min(l.h ?? S.intH, S.intH) }; };
  const tag = (o, id) => { o.userData.level = id ?? null; return o; };
  const catcher = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.ShadowMaterial({ opacity: 0.12 }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.set(center.x, Math.min(0, levelsOf(json)[0].y ?? 0) - 0.31, center.z);
  catcher.receiveShadow = true;
  root.add(catcher);
  const slabs = [...Object.values(rooms), ...(json.slabs || []).map((s) => ({ x: s.rect[0], z: s.rect[1], w: s.rect[2], d: s.rect[3], color: s.color, level: s.level }))];
  for (const r of slabs) tag(box(root, r.w + 0.3, 0.3, r.d + 0.3, r.color || S.slab, r.x + r.w / 2, lv(r.level).y - 0.32, r.z + r.d / 2, { r: 0.02 }), r.level);

  const floors = {};
  for (const [id, r] of Object.entries(rooms)) {
    const fm = materialOf(r.material);
    if (!r.floor && !fm) continue;
    let m;
    if (fm) m = standardMaterial(fm, { tint: r.floor, emissive: "#FFD9A0", emissiveIntensity: 0 });
    else {
      const tex = floorTexture(r.floor, r.tiles);
      tex.repeat.set(r.tiles ? r.w * 1.6 : r.w, r.tiles ? r.d * 1.6 : r.d);
      m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: "#FFD9A0", emissiveIntensity: 0 });
    }
    const f = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.04, r.d), m), fy = lv(r.level).y - 0.02;
    if (fm && hasPattern(fm)) metreUVs(f.geometry, [1, 1, 1], [r.x + r.w / 2, fy, r.z + r.d / 2]);
    f.position.set(r.x + r.w / 2, fy, r.z + r.d / 2);
    tag(f, r.level);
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
    const ext = w.kind === "ext", t = ext ? 0.2 : 0.12, L = lv(w.level), H = { extH: L.extH, intH: L.intH };
    const g = tag(new THREE.Group(), w.level);
    g.position.set(a.x, L.y, a.y);
    g.rotation.y = -Math.atan2(dir.y, dir.x);
    g.userData.wall = index;   // (which wall: the editor picks walls by it)
    root.add(g);
    const piece = (parent, s, e, y0, y1, color = S.color, thick = t) => {
      if (!(e - s > 0.001 && y1 - y0 > 0.001)) return false;
      const own = wallM && color === S.color;
      const mesh = box(parent, e - s, y1 - y0, thick, color, (s + e) / 2, y0, 0, { r: 0, m: own ? wallM : undefined });
      if (own && hasPattern(wallMat)) mesh.geometry = metreUVs(mesh.geometry, [1, 1, 1], mesh.position.toArray());   // (along the wall: bricks line up)
      return mesh;
    };

    const start = ext ? -t / 2 : 0, end = ext ? len + t / 2 : len;
    const ops = [...(w.openings || [])].sort((p, q) => p.from - q.from);

    if (!ext) {
      let cur = start;
      for (const o of ops) { piece(g, cur, o.from, 0, H.intH); piece(g, cur, o.from, H.intH, H.intH + 0.02, S.cap); cur = o.to; }
      piece(g, cur, end, 0, H.intH); piece(g, cur, end, H.intH, H.intH + 0.02, S.cap);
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
      piece(full, cur, o.from, 0, H.extH);
      if (o.type === "door") piece(full, o.from, o.to, Math.min(S.doorH, H.extH - 0.1), H.extH);
      else {
        const sill = o.sill ?? 0.9, top = o.top ?? 2.15;
        piece(full, o.from, o.to, 0, sill);
        piece(full, o.from, o.to, top, H.extH);
        box(full, o.to - o.from, 0.04, t + 0.08, "#FFFFFF", (o.from + o.to) / 2, sill, 0, { r: 0.01 });
        const gl = new THREE.Mesh(new THREE.BoxGeometry(o.to - o.from, top - sill, 0.02), glass);
        gl.position.set((o.from + o.to) / 2, (sill + top) / 2, 0);
        full.add(gl);
      }
      cur = o.to;
    }
    piece(full, cur, end, 0, H.extH);
    extWalls.push({ full, normal: new THREE.Vector2(dir.y, -dir.x), s: 1 }); // outward
  });

  // the roofs (a gable, a hip or a flat one over a rectangle, on top of the outside walls) and the stairs
  const roofs = new THREE.Group();
  roofs.name = "roofs";
  root.add(roofs);
  (json.roofs || []).forEach((r, index) => {
    const m = materialOf(r.material) ? standardMaterial(materialOf(r.material), { tint: r.color }) : new THREE.MeshStandardMaterial({ color: r.color || ROOF_COLOR, roughness: 0.85 });
    m.side = THREE.DoubleSide;
    const L = lv(r.level), mesh = tag(new THREE.Mesh(roofGeometry(r, L.y + L.extH), m), r.level);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.roof = index;   // (the editor picks it by it)
    roofs.add(mesh);
  });
  (json.stairs || []).forEach((st, index) => {
    const g = tag(new THREE.Group(), st.level);
    g.position.set(st.at[0], lv(st.level).y, st.at[1]);
    g.rotation.y = st.turn || 0;
    g.userData.stairs = index;
    root.add(g);
    const n = Math.max(1, Math.round(st.steps || 13)), W = st.width || 0.9, L = st.length || 3, H = st.rise ?? lv(st.level).extH;
    const sm = materialOf(st.material) && standardMaterial(materialOf(st.material), { tint: st.color });
    // (each step a block from the floor up: a solid flight, going up along its own z from its foot)
    for (let k = 0; k < n; k++) box(g, W, (H * (k + 1)) / n, L / n, st.color || STAIRS_COLOR, 0, 0, (L * (k + 0.5)) / n, { r: 0.008, m: sm || undefined });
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
  /** The roofs shown or not (looking in from above: not). */
  const showRoofs = (on) => { roofs.visible = !!on; };
  return { floors, catcher, glass, faceCamera, showRoofs };
}

const ROOF_COLOR = "#A9483B", STAIRS_COLOR = "#C9A27A";
/**
 * A roof over rect [x, z, w, d] from height base: style "gable" (two slopes, a gable at each end), "hip" (four
 * slopes) or "flat"; h: how high its ridge is (default: a third of its width), over: how far it overhangs the walls,
 * ridge: "x" | "z" (default: along the longer side).
 */
export function roofGeometry(r, base) {
  const [x, z, w, d] = r.rect, o = r.over ?? 0.3, alongX = (r.ridge || (w >= d ? "x" : "z")) === "x";
  const g = new THREE.BufferGeometry();
  if (r.style === "flat") return new THREE.BoxGeometry(w + 2 * o, 0.16, d + 2 * o).translate(x + w / 2, base + 0.08, z + d / 2);
  // worked out with the ridge along x (L long, D deep), then turned if it goes along z
  const L = (alongX ? w : d) + 2 * o, D = (alongX ? d : w) + 2 * o, h = r.h ?? (alongX ? d : w) * 0.33;
  const hx = r.style === "hip" ? Math.min(D / 2, L / 2) : 0;   // (a hip: the ridge stops short, a slope at each end)
  const p = (u, y, v) => [u - L / 2, y, v - D / 2];
  const e0 = p(0, 0, 0), e1 = p(L, 0, 0), e2 = p(L, 0, D), e3 = p(0, 0, D), r0 = p(hx, h, D / 2), r1 = p(L - hx, h, D / 2);
  const tris = [e0, r0, r1, e0, r1, e1, e2, r1, r0, e2, r0, e3, e1, r1, e2, e3, r0, e0];   // (front, back, the two ends)
  g.setAttribute("position", new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  if (!alongX) g.rotateY(Math.PI / 2);
  return g.translate(x + w / 2, base, z + d / 2);
}
