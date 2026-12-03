// 🏗 Structure and outdoors (scene-format: columns, beams, terraces, pools, beds): columns up to the floor above, beams
// between two points under it, raised terraces (any outline, steps down from one side, a railing round the rest), pools
// (water in a stone edge, a ladder) and raised garden beds (a wooden frame, soil, plants). Each one's group says what it
// is (userData.arch: { kind, i }: the editor picks it by it) and its floor (userData.level).
// groundOf(json): the scene's ground, flattened under its building and what's built on it (unless ground.flatten: false).
import * as THREE from "three";
import { mat } from "../core/kit.js";
import { levelY, floorHeight, roomPoints, insidePolygon } from "./data.js";
import { groundHeight } from "./ground.js";
import { offsetPolygon } from "./roofs.js";
import { railingAlong } from "../core/kit.js";

/** An outline lying flat at height y, thick, its top at y (its uvs: metres). */
function flatSolid(pts, y, thick, holes = []) {
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
  return new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y - thick, 0);
}
const hashOf = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** What's on the ground floor and flat: rooms, landings, terraces, pools, beds; each outline with how high the ground is there. */
function footprints(json) {
  const out = [], ground = (x) => x.level == null || levelY(json, x.level) === 0;
  for (const r of Object.values(json.rooms || {})) if (ground(r)) out.push({ pts: roomPoints(r), y: 0 });
  for (const s of json.slabs || []) if (ground(s)) { const [x, z, w, d] = s.rect; out.push({ pts: [[x, z], [x + w, z], [x + w, z + d], [x, z + d]], y: 0 }); }
  for (const k of ["terraces", "pools", "beds"]) for (const t of json[k] || []) if (ground(t) && t.points?.length >= 3) out.push({ pts: t.points, y: t.y ?? 0 });
  return out;
}
/**
 * 🌄 The scene's ground, flattened where something's built on it: within 40 cm of a room, a landing, a terrace, a pool or
 * a bed on the ground floor it's as high as that floor, and it eases back into the hills over 1.5 m round it.
 * (ground.flatten: false: as drawn.)
 */
const flattened = new WeakMap();   // (a scene → its ground, worked out once)
export function groundOf(json) {
  const g = json?.ground;
  if (!g || g.flatten === false || !g.relief?.h || !Object.keys(g.relief.h).length) return g;
  if (flattened.has(json)) return flattened.get(json);
  const flats = footprints(json).map((f) => ({ pts: offsetPolygon(f.pts, 0.4), y: f.y }));
  const out = flats.length ? { ...g, flats } : g;
  flattened.set(json, out);
  return out;
}
/** How far x, z is from an outline (0 inside it). */
export function distanceTo(pts, x, z) {
  if (insidePolygon(pts, x, z)) return 0;
  let best = Infinity;
  for (let k = 0; k < pts.length; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % pts.length], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}

/** Build them all in root. */
export function buildOutdoor(root, json) {
  const G = groundOf(json);
  const baseAt = (x, z, level) => (level != null ? levelY(json, level) : json.ground ? groundHeight(G, x, z) : 0);
  const holder = (kind, i, level) => {
    const g = new THREE.Group();
    g.name = `${kind}${i}`;
    g.userData.arch = { kind, i };
    if (level != null) g.userData.level = level;
    root.add(g);
    return g;
  };
  const shaded = (m) => { m.castShadow = m.receiveShadow = true; return m; };

  // 🏛 columns: round or square, up to the floor above (or their own height)
  (json.columns || []).forEach((c, i) => {
    const g = holder("column", i, c.level), [x, z] = c.at, y0 = levelY(json, c.level), h = c.h ?? floorHeight(json, c.level), s = c.size ?? 0.3;
    const geo = c.shape === "square" ? new THREE.BoxGeometry(s, h, s) : new THREE.CylinderGeometry(s / 2, s / 2, h, 24);
    const m = shaded(new THREE.Mesh(geo, mat(c.color || "#ECE7DE")));
    m.position.set(x, y0 + h / 2, z);
    g.add(m);
  });
  // ➖ beams: from a to b, just under the floor above (or at their own height)
  (json.beams || []).forEach((b, i) => {
    const g = holder("beam", i, b.level), [w, d] = b.size || [0.2, 0.25], y0 = levelY(json, b.level);
    const top = b.y != null ? y0 + b.y : y0 + floorHeight(json, b.level), len = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);
    const m = shaded(new THREE.Mesh(new THREE.BoxGeometry(w, d, len), mat(b.color || "#8A6A4A")));
    m.position.set((b.a[0] + b.b[0]) / 2, top - d / 2, (b.a[1] + b.b[1]) / 2);
    m.rotation.y = Math.atan2(b.b[0] - b.a[0], b.b[1] - b.a[1]);
    g.add(m);
  });
  // 🪵 terraces: a raised floor of any outline; steps down from one of its sides (steps: its index), a railing round the rest
  (json.terraces || []).forEach((t, i) => {
    if ((t.points || []).length < 3) return;
    const g = holder("terrace", i, t.level), pts = t.points, h = t.height ?? 0.6;
    const y0 = t.level != null ? levelY(json, t.level) : Math.min(...pts.map(([x, z]) => baseAt(x, z)));
    g.add(shaded(new THREE.Mesh(flatSolid(pts, y0 + h, h + 0.3), mat(t.color || "#B98A5E"))));
    const n = pts.length, k = Number.isInteger(t.steps) ? ((t.steps % n) + n) % n : null, W = 1.1;
    let stepAt = null;
    if (k != null) {   // (the steps: from the middle of side k, straight down and out)
      const a = pts[k], b = pts[(k + 1) % n], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      let nx = b[1] - a[1], nz = -(b[0] - a[0]);
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      if (insidePolygon(pts, mx + nx * 0.05, mz + nz * 0.05)) { nx = -nx; nz = -nz; }   // (pointing out)
      const steps = Math.max(1, Math.ceil(h / 0.18)), sg = new THREE.Group();
      sg.position.set(mx, y0, mz);
      sg.rotation.y = Math.atan2(nx, nz);
      g.add(sg);
      for (let q = 0; q < steps - 1; q++) {
        const top = (h * (steps - 1 - q)) / steps, m = shaded(new THREE.Mesh(new THREE.BoxGeometry(W, top, 0.28), mat(t.color || "#B98A5E")));
        m.position.set(0, top / 2, 0.14 + q * 0.28);
        sg.add(m);
      }
      stepAt = { k, mx, mz };
    }
    if (t.railing !== false) {   // (round its outline, a gap where the steps are)
      const ring = [...pts, pts[0]].map(([x, z]) => new THREE.Vector3(x, y0 + h, z));
      if (!stepAt) railingAlong(g, ring, { height: 0.9, color: t.railingColor || "#5C5F66" });
      else {
        const a = ring[stepAt.k], b = ring[stepAt.k + 1], len = a.distanceTo(b), cut = Math.min(0.49, (W / 2 + 0.05) / (len || 1));
        const pre = a.clone().lerp(b, 0.5 - cut), post = a.clone().lerp(b, 0.5 + cut);
        // (from the far side of the gap all the way round to its near side)
        railingAlong(g, [post, ...ring.slice(stepAt.k + 1), ...ring.slice(1, stepAt.k + 1), pre], { height: 0.9, color: t.railingColor || "#5C5F66" });
      }
    }
  });
  // 🏊 pools: water in a stone edge (the ground flat round it), a ladder at its first side
  (json.pools || []).forEach((p, i) => {
    if ((p.points || []).length < 3) return;
    const g = holder("pool", i, p.level), pts = p.points, y0 = p.level != null ? levelY(json, p.level) : baseAt(...pts[0]);
    g.add(shaded(new THREE.Mesh(flatSolid(offsetPolygon(pts, 0.3), y0 + 0.12, 0.2, [pts]), mat(p.edge || "#D9D2C5"))));
    const water = new THREE.Mesh(flatSolid(pts, y0 + 0.07, 0.02), new THREE.MeshStandardMaterial({ color: p.color || "#3FA7D6", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.85 }));
    water.receiveShadow = true;
    g.add(water);
    if (p.ladder !== false) {
      const [a, b] = [pts[0], pts[1]], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, steel = mat("#C9CDD3");
      const ux = (b[0] - a[0]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1), uz = (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
      for (const s of [-0.25, 0.25]) {
        const rail = shaded(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 16, Math.PI), steel));
        rail.position.set(mx + ux * s, y0 + 0.12, mz + uz * s);
        rail.rotation.y = Math.atan2(ux, uz) + Math.PI / 2;
        g.add(rail);
      }
    }
  });
  // 🌷 garden beds: a wooden frame round its outline, soil in it, plants (plants: false: just soil)
  (json.beds || []).forEach((b, i) => {
    if ((b.points || []).length < 3) return;
    const g = holder("bed", i, b.level), pts = b.points, h = b.height ?? 0.4;
    const y0 = b.level != null ? levelY(json, b.level) : Math.min(...pts.map(([x, z]) => baseAt(x, z)));
    const inner = offsetPolygon(pts, -0.06);
    g.add(shaded(new THREE.Mesh(flatSolid(pts, y0 + h, h, [inner]), mat(b.color || "#8A6A4A"))));
    g.add(shaded(new THREE.Mesh(flatSolid(inner, y0 + h - 0.06, h - 0.06), mat("#5B4232"))));
    if (b.plants === false) return;
    const xs = inner.map((p) => p[0]), zs = inner.map((p) => p[1]), greens = ["#4E8A3E", "#5F9E4A", "#3F7A36"], blooms = ["#E8587A", "#F2C14E", "#B07CD8", "#F4F1EA"];
    for (let x = Math.min(...xs) + 0.18; x < Math.max(...xs); x += 0.32) for (let z = Math.min(...zs) + 0.18; z < Math.max(...zs); z += 0.32) {
      const jx = x + (hashOf(x, z) - 0.5) * 0.12, jz = z + (hashOf(z, x) - 0.5) * 0.12;
      if (!insidePolygon(inner, jx, jz) || distanceTo(offsetPolygon(inner, -0.1), jx, jz) > 0) continue;
      const r = 0.1 + hashOf(jx, jz) * 0.07, leaf = shaded(new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat(greens[Math.floor(hashOf(jz, jx) * 3)])));
      leaf.position.set(jx, y0 + h - 0.06 + r * 0.8, jz);
      g.add(leaf);
      if (hashOf(jx * 3, jz) > 0.5) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), mat(blooms[Math.floor(hashOf(jx, jz * 3) * 4)]));
        fl.position.set(jx, y0 + h - 0.06 + r * 1.7, jz);
        g.add(fl);
      }
    }
  });
}
