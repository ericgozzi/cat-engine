// 🏠 Roofs (scene-format: roofs): over a rectangle (rect), any outline (points), or the top floor's outside walls (auto).
// Flat and single-slope ("shed") roofs go over any outline; hip and gable over a right-angled one (an L, a T, a U…),
// made of the rectangles that cover it, each roofed at the same pitch: where they meet, the valleys come out right.
// On them: roof windows, dormers, chimneys, at the roof's height where they stand.
import * as THREE from "three";
import { box, mat } from "../core/kit.js";
import { levelsOf, levelOf, levelY, floorHeight, roomPoints, outsideOutline, insidePolygon } from "./data.js";

const ROOF_COLOR = "#A9483B";

/** The floor a roof sits on: its own, else (auto) the highest with walls, else the ground floor. */
export function roofLevel(json, r) {
  if (r.level != null || !r.auto) return r.level ?? null;
  const ground = levelOf(json, null).id;
  const top = levelsOf(json).filter((l) => (json.walls || []).some((w) => (w.level ?? ground) === l.id)).at(-1);
  return top && top.id !== ground ? top.id : null;
}
/** A roof's outline (its walls' line, before the overhang): its points, its rect's corners, or (auto) its floor's. */
export function roofOutline(json, r) {
  if (Array.isArray(r.points) && r.points.length >= 3) return r.points;
  if (Array.isArray(r.rect)) { const [x, z, w, d] = r.rect; return [[x, z], [x + w, z], [x + w, z + d], [x, z + d]]; }
  if (r.auto) {
    const level = roofLevel(json, r), out = outsideOutline(json, level);
    if (out) return out;
    // (no outside walls all round: the box round its rooms)
    const pts = Object.values(json.rooms || {}).filter((x) => (x.level ?? null) === level).flatMap((x) => roomPoints(x));
    if (pts.length) { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); return [[Math.min(...xs), Math.min(...zs)], [Math.max(...xs), Math.min(...zs)], [Math.max(...xs), Math.max(...zs)], [Math.min(...xs), Math.max(...zs)]]; }
  }
  return null;
}
/** An outline pushed out (or in, o < 0) by o, its corners mitred. */
export function offsetPolygon(pts, o) {
  if (!o) return pts.map((p) => [...p]);
  const n = pts.length;
  const normalOf = (p, q) => {   // (the edge's normal, pointing out)
    const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, nn = [dz / l, -dx / l], m = [(p[0] + q[0]) / 2 + nn[0] * 1e-3, (p[1] + q[1]) / 2 + nn[1] * 1e-3];
    return insidePolygon(pts, m[0], m[1]) ? [-nn[0], -nn[1]] : nn;
  };
  return pts.map((p, k) => {
    const a = pts[(k - 1 + n) % n], b = pts[(k + 1) % n], n1 = normalOf(a, p), n2 = normalOf(p, b);
    const bis = [n1[0] + n2[0], n1[1] + n2[1]], bl = Math.hypot(bis[0], bis[1]);
    if (bl < 1e-6) return [p[0] + n1[0] * o, p[1] + n1[1] * o];
    const cos = (bis[0] * n1[0] + bis[1] * n1[1]) / bl, k2 = o / Math.max(0.2, cos);
    return [p[0] + (bis[0] / bl) * k2, p[1] + (bis[1] / bl) * k2];
  });
}
/** Is every side of the outline along x or along z? */
export const rightAngled = (pts) => pts.every((p, k) => { const q = pts[(k + 1) % pts.length]; return Math.abs(p[0] - q[0]) < 1e-3 || Math.abs(p[1] - q[1]) < 1e-3; });
/** The biggest rectangles that fit in a right-angled outline, together covering it: [[x, z, w, d]]. */
export function rectCover(pts) {
  const xs = [...new Set(pts.map((p) => Math.round(p[0] * 1000) / 1000))].sort((a, b) => a - b);
  const zs = [...new Set(pts.map((p) => Math.round(p[1] * 1000) / 1000))].sort((a, b) => a - b);
  const inside = (x, z) => insidePolygon(pts, x, z);
  // which cells of the grid the outline's corners make are inside it
  const cell = xs.slice(0, -1).map((x, i) => zs.slice(0, -1).map((z, j) => inside((x + xs[i + 1]) / 2, (z + zs[j + 1]) / 2)));
  const all = (i0, i1, j0, j1) => { for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (!cell[i][j]) return false; return true; };
  const found = [];
  // (each cell, grown along x as far as it goes, then along z; and the other way round)
  for (let i = 0; i < cell.length; i++) for (let j = 0; j < (cell[0] || []).length; j++) {
    if (!cell[i][j]) continue;
    for (const first of ["x", "z"]) {
      let i0 = i, i1 = i, j0 = j, j1 = j;
      const growX = () => { while (i0 > 0 && all(i0 - 1, i0 - 1, j0, j1)) i0--; while (i1 < cell.length - 1 && all(i1 + 1, i1 + 1, j0, j1)) i1++; };
      const growZ = () => { while (j0 > 0 && all(i0, i1, j0 - 1, j0 - 1)) j0--; while (j1 < cell[0].length - 1 && all(i0, i1, j1 + 1, j1 + 1)) j1++; };
      if (first === "x") { growX(); growZ(); } else { growZ(); growX(); }
      found.push([i0, i1, j0, j1]);
    }
  }
  const key = (r) => r.join(","), uniq = [...new Map(found.map((r) => [key(r), r])).values()];
  const within = (a, b) => a[0] >= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] <= b[3] && key(a) !== key(b);
  return uniq.filter((r) => !uniq.some((o) => within(r, o))).map(([i0, i1, j0, j1]) => [xs[i0], zs[j0], xs[i1 + 1] - xs[i0], zs[j1 + 1] - zs[j0]]);
}

/** How a roof is made: { base (y of its eaves), style, outline (with its overhang), parts: [{ rect, h, ridge }] (hip,
 *  gable), slope (rise a metre), dir (a shed's: [x, z], the way it goes up) }. */
export function roofPlan(json, r) {
  const outline = roofOutline(json, r);
  if (!outline) return null;
  const level = roofLevel(json, r), base = levelY(json, level) + floorHeight(json, level), o = r.over ?? 0.3;
  let style = ["gable", "hip", "flat", "shed"].includes(r.style) ? r.style : r.auto ? "hip" : "gable";
  const shaped = Array.isArray(r.points) || r.auto;
  if ((style === "hip" || style === "gable") && shaped && !rightAngled(outline)) style = "flat";   // (any shape: flat)
  const slope = Math.tan((((r.pitch ?? 30) * Math.PI) / 180));
  const plan = { base, style, level, outline: offsetPolygon(outline, o), over: o, parts: [], slope, dir: null };
  if (style === "hip" || style === "gable") {
    if (!shaped) {   // (a rect roof: as it always was; its height says its slope)
      const [, , w, d] = r.rect, alongX = (r.ridge || (w >= d ? "x" : "z")) === "x", D = (alongX ? d : w) + 2 * o, h = r.h ?? (alongX ? d : w) * 0.33;
      plan.parts.push({ rect: r.rect, h, ridge: alongX ? "x" : "z", slope: h / (D / 2) });
    } else for (const rc of rectCover(outline)) {
      const alongX = rc[2] >= rc[3], D = Math.min(rc[2], rc[3]) + 2 * o;
      plan.parts.push({ rect: rc, h: (slope * D) / 2, ridge: alongX ? "x" : "z", slope });
    }
  }
  if (style === "shed") { const a = (((r.dir ?? 0) * Math.PI) / 180); plan.dir = [Math.sin(a), Math.cos(a)]; }
  return plan;
}
/** How high a roof is over x, z (above its eaves): 0 off it. */
export function roofHeightAt(plan, x, z) {
  if (!plan || !insidePolygon(plan.outline, x, z)) return 0;
  if (plan.style === "flat") return 0.16;
  if (plan.style === "shed") {
    const along = plan.outline.map((p) => p[0] * plan.dir[0] + p[1] * plan.dir[1]), lo = Math.min(...along);
    return plan.slope * (x * plan.dir[0] + z * plan.dir[1] - lo);
  }
  let best = 0;
  for (const p of plan.parts) {
    const [rx, rz, w, d] = p.rect, o = plan.over, x0 = rx - o, x1 = rx + w + o, z0 = rz - o, z1 = rz + d + o;
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    const across = p.ridge === "x" ? Math.min(z - z0, z1 - z) : Math.min(x - x0, x1 - x);
    const ends = p.ridge === "x" ? Math.min(x - x0, x1 - x) : Math.min(z - z0, z1 - z);
    best = Math.max(best, p.slope * (plan.style === "hip" ? Math.min(across, ends) : across));
  }
  return best;
}

/**
 * A roof over rect [x, z, w, d] from height base: "gable" (two slopes, a gable at each end), "hip" (four slopes) or
 * "flat"; h: how high its ridge is, over: how far it overhangs the walls, ridge: "x" | "z" (default: the longer side).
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

/** Build one roof (a group) and what's on it. */
export function buildRoof(json, r, materialOf, standardMaterial) {
  const plan = roofPlan(json, r), g = new THREE.Group();
  if (!plan) return g;
  const m = materialOf(r.material) ? standardMaterial(materialOf(r.material), { tint: r.color }) : new THREE.MeshStandardMaterial({ color: r.color || ROOF_COLOR, roughness: 0.85 });
  m.side = THREE.DoubleSide;
  const add = (geo, mm = m) => { const mesh = new THREE.Mesh(geo, mm); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); return mesh; };
  const shapeOf = (pts) => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  if (plan.style === "flat") {
    if (Array.isArray(r.rect) && !r.points && !r.auto) add(roofGeometry({ ...r, style: "flat" }, plan.base));
    else add(new THREE.ExtrudeGeometry(shapeOf(plan.outline), { depth: 0.16, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, plan.base, 0));
  } else if (plan.style === "shed") {
    // (its top: the outline, each point as high as it is along the way it goes up; its sides down to the eaves)
    const top = new THREE.ShapeGeometry(shapeOf(plan.outline)).rotateX(-Math.PI / 2), pos = top.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const along = plan.outline.map((p) => p[0] * plan.dir[0] + p[1] * plan.dir[1]), lo = Math.min(...along);
      pos.setY(k, plan.base + plan.slope * (pos.getX(k) * plan.dir[0] + pos.getZ(k) * plan.dir[1] - lo));
    }
    top.computeVertexNormals();
    add(top);
    const sides = [], along = plan.outline.map((p) => p[0] * plan.dir[0] + p[1] * plan.dir[1]), lo = Math.min(...along);
    const yAt = ([x, z]) => plan.base + plan.slope * (x * plan.dir[0] + z * plan.dir[1] - lo);
    plan.outline.forEach((p, k) => { const q = plan.outline[(k + 1) % plan.outline.length]; sides.push(p[0], plan.base, p[1], q[0], plan.base, q[1], q[0], yAt(q), q[1], p[0], plan.base, p[1], q[0], yAt(q), q[1], p[0], yAt(p), p[1]); });
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(sides, 3));
    sg.computeVertexNormals();
    add(sg, mat("#E9E2D6")).material.side = THREE.DoubleSide;
  } else {
    for (const p of plan.parts) add(roofGeometry({ rect: p.rect, style: plan.style, h: p.h, ridge: p.ridge, over: plan.over }, plan.base));
  }
  // what's on it: each at the roof's height where it stands, facing down the slope there
  const H = (x, z) => roofHeightAt(plan, x, z);
  const downhill = (x, z) => {
    const e = 0.15, gx = H(x + e, z) - H(x - e, z), gz = H(x, z + e) - H(x, z - e), l = Math.hypot(gx, gz);
    return l < 1e-4 ? [0, 1] : [-gx / l, -gz / l];
  };
  for (const win of r.windows || []) {   // (a roof window: glass in a frame, lying on the slope)
    const [x, z] = win.at, w = win.w ?? 0.8, d = win.d ?? 1, [dx, dz] = downhill(x, z), y = plan.base + H(x, z);
    const up = new THREE.Vector3(-dx * plan.slope, 1, -dz * plan.slope).normalize();
    const holder = new THREE.Group();
    holder.position.set(x, y + 0.03, z);
    holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    holder.rotateY(Math.atan2(dx, dz));
    box(holder, w, 0.06, d, "#E9E6DF", 0, 0, 0, { r: 0.01 });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.02, d - 0.1), new THREE.MeshStandardMaterial({ color: "#A8D4EA", roughness: 0.05, metalness: 0.3 }));
    glass.position.y = 0.06;
    holder.add(glass);
    g.add(holder);
  }
  for (const dm of r.dormers || []) {   // (a dormer: a box out of the slope, a window at its front, a little gable on top)
    const [x, z] = dm.at, w = dm.w ?? 1.2, hh = dm.h ?? 1.1, depth = dm.d ?? 1.4, [dx, dz] = downhill(x, z), y = plan.base + H(x, z);
    const holder = new THREE.Group();
    holder.position.set(x, y - 0.1, z);
    holder.rotation.y = Math.atan2(dx, dz) + Math.PI;   // (its local +z: up the slope)
    g.add(holder);
    box(holder, w, hh, depth, r.dormerColor || "#EFE9DE", 0, 0, depth / 2, { r: 0.01 });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.35, hh - 0.4, 0.03), new THREE.MeshStandardMaterial({ color: "#A8D4EA", roughness: 0.05 }));
    glass.position.set(0, hh / 2 + 0.05, -0.01);
    holder.add(glass);
    const cap = new THREE.Mesh(roofGeometry({ rect: [-(w + 0.2) / 2, -0.1, w + 0.2, depth + 0.1], style: "gable", h: w * 0.35, ridge: "z", over: 0.05 }, hh), m);
    cap.castShadow = true;
    holder.add(cap);
  }
  for (const ch of r.chimneys || []) {   // (a chimney: from inside the roof to above it)
    const [x, z] = ch.at, w = ch.w ?? 0.5, d = ch.d ?? 0.5, y = plan.base + H(x, z), top = y + (ch.h ?? 0.9);
    box(g, w, top - (plan.base - 0.2), d, ch.color || "#9A5B45", x, plan.base - 0.2, z, { r: 0.01 });
    box(g, w + 0.08, 0.08, d + 0.08, "#5E5A55", x, top, z, { r: 0.01 });
  }
  return g;
}
