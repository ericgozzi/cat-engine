// A scene's ground, made to measure (engine/docs/scene-format.md, "ground"): any size, a shape or an outline you drew,
// painted areas (sand, a path, a pond…) and heights (hills and dips). The plain presets without any of that are still
// built by kit.js's base(), as they always were; this is everything else.
//   ground: { shape: "disc" | "hex" | "blob" | "square" | "long" | "outline", size: [w, d], outline: [[x, z], …],
//             color, material: "@grass", tiles, planks, under: "rock" (an island's rocky underside, the default) | "flat",
//             paint: [{ points: [[x, z], …], material: "@sand", color }],
//             relief: { step: 0.25, h: { "i,j": metres } } }   (the height at x = i·step, z = j·step; between: blended)
import * as THREE from "three";
import { mat, floorTexture } from "../core/kit.js";
import { findMaterial, standardMaterial } from "../core/materials.js";

const ROCK = "#A07A55", THICK = 0.25;
/** How big each preset is when it has no size (what base() builds). */
export const PRESET_SIZE = { disc: [3.8, 3.8], hex: [4, 4], blob: [3.5, 3.3], square: [3.4, 3.4], long: [3.4, 3.4] };
const BLOB = [[-0.3, -0.2, 1.4], [0.7, 0.5, 1.0], [-1.0, 0.7, 0.8], [0.6, -1.0, 0.8]];

/** The ground's outline, seen from above: [[x, z], …] (counter-clockwise doesn't matter). */
export function outlineOf(ground) {
  const shape = ground.shape || "disc";
  if (shape === "outline" && ground.outline?.length >= 3) return ground.outline.map(([x, z]) => [x, z]);
  const [w, d] = ground.size || PRESET_SIZE[shape] || PRESET_SIZE.square;
  const ring = (n, f) => Array.from({ length: n }, (_, k) => f((k / n) * Math.PI * 2));
  if (shape === "disc") return ring(64, (a) => [Math.cos(a) * w / 2, Math.sin(a) * d / 2]);
  if (shape === "hex") return ring(6, (a) => [Math.cos(a) * w / 2, Math.sin(a) * d / 2]);
  if (shape === "blob") {   // (the four circles base() builds it from, stretched to the size: where a ray from the middle leaves them)
    const sx = w / PRESET_SIZE.blob[0], sz = d / PRESET_SIZE.blob[1];
    return ring(96, (a) => {
      const dx = Math.cos(a), dz = Math.sin(a);
      let far = 0;
      for (const [cx, cz, r] of BLOB) {
        const b = cx * dx + cz * dz, c = cx * cx + cz * cz - r * r, disc = b * b - c;
        if (disc >= 0) far = Math.max(far, b + Math.sqrt(disc));
      }
      return [dx * far * sx, dz * far * sz];
    });
  }
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
}

/** The heights, as a function (x, z) → metres, or null (it's flat). */
export function heightsOf(ground) {
  const r = ground?.relief, h = r?.h;
  if (!h || !Object.keys(h).length) return null;
  const step = r.step || 0.25, at = (i, j) => h[`${i},${j}`] || 0;
  const drawn = (x, z) => {
    const fx = x / step, fz = z / step, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
  // (flats: where something's built, flat at its height, easing back into the hills over 1.5 m round it: scene/outdoor.js)
  const flats = ground.flats || [];
  if (!flats.length) return drawn;
  const B = 1.5, ease = (t) => t * t * (3 - 2 * t);
  return (x, z) => {
    let y = drawn(x, z), best = 0, to = 0;
    for (const f of flats) {
      const d = distanceOut(f.pts, x, z);
      if (d >= B) continue;
      const w = 1 - ease(d / B);
      if (w > best) { best = w; to = f.y; }
    }
    return y * (1 - best) + to * best;
  };
}
// how far x, z is outside an outline (0 inside it)
function distanceOut(pts, x, z) {
  if (inside(pts, x, z)) return 0;
  let best = Infinity;
  for (let k = 0; k < pts.length; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % pts.length], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}
/** The ground's height there (0: flat ground, or outside it). */
export const groundHeight = (ground, x, z) => heightsOf(ground)?.(x, z) || 0;

// ── 2D helpers ──
function inside(poly, x, z) {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) on = !on;
  }
  return on;
}
function nearestOn(poly, x, z) {
  let best = null, bd = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
    const dx = bx - ax, dz = bz - az, len = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len));
    const px = ax + dx * t, pz = az + dz * t, dd = (px - x) ** 2 + (pz - z) ** 2;
    if (dd < bd) { bd = dd; best = [px, pz]; }
  }
  return best;
}
const boundsOf = (poly) => poly.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);

/**
 * The top of an area (polys: it's inside all of them) as a grid of cells, step apart, following the heights: a cell
 * with a corner inside is in, and its corners outside are pulled onto the edge. → { geo, edges: the outline's
 * segments [[a, b], …] as vertex indices } (lift: raised that much, so a painted area lies on the ground).
 */
function surface(polys, height, step, lift = 0, uvOf = null) {
  const [x0, z0, x1, z1] = boundsOf(polys[0]);
  const i0 = Math.floor(x0 / step) - 1, j0 = Math.floor(z0 / step) - 1, i1 = Math.ceil(x1 / step) + 1, j1 = Math.ceil(z1 / step) + 1;
  const cols = i1 - i0 + 1, isIn = (x, z) => polys.every((p) => inside(p, x, z));
  const inNode = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) inNode.push(isIn(i * step, j * step));
  const node = (i, j) => (j - j0) * cols + (i - i0);
  const verts = new Map(), pos = [], uv = [], idx = [];
  const vert = (i, j) => {
    const k = node(i, j);
    if (verts.has(k)) return verts.get(k);
    let x = i * step, z = j * step;
    if (!inNode[k]) for (const p of polys) if (!inside(p, x, z)) [x, z] = nearestOn(p, x, z);
    pos.push(x, (height ? height(x, z) : 0) + lift, z);
    uv.push(...(uvOf ? uvOf(x, z) : [x, z]));
    verts.set(k, pos.length / 3 - 1);
    return pos.length / 3 - 1;
  };
  const count = new Map(), edge = (a, b) => { const key = a < b ? `${a} ${b}` : `${b} ${a}`; count.set(key, count.has(key) ? null : [a, b]); };
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const corners = [node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)];
    // (only cells with their middle in: the edge stays close to the outline, without slivers)
    if (!corners.some((k) => inNode[k]) || !isIn((i + 0.5) * step, (j + 0.5) * step) && corners.filter((k) => inNode[k]).length < 2) continue;
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
    idx.push(a, d, b, b, d, c);   // (facing up)
    edge(a, d); edge(d, b); edge(b, a); edge(b, d); edge(d, c); edge(c, b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return { geo, edges: [...count.values()].filter(Boolean), pos };
}

const mesh = (parent, geo, material, shadow = true) => {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = shadow; m.receiveShadow = true;
  parent.add(m);
  return m;
};

/** The ground (anything base() doesn't build): its top, its sides, its bottom (rock, or flat), its painted areas. */
export function buildTerrain(g, ground, materials) {
  const poly = outlineOf(ground), height = heightsOf(ground);
  const [x0, z0, x1, z1] = boundsOf(poly), w = x1 - x0, d = z1 - z0;
  const step = Math.max(ground.relief?.step || 0.25, Math.max(w, d) / 120);
  const material = typeof ground.material === "string" ? findMaterial(ground.material.replace(/^@/, ""), materials) : null;
  const color = ground.color || material?.color || "#8FBF6A";
  // (a material's pattern: in metres; tiles or planks: across the whole ground, as base() lays them)
  const tex = !material && (ground.tiles || ground.planks);
  const m = material ? standardMaterial(material, { tint: color }) : tex ? (() => {
    const t = floorTexture(color, ground.tiles);
    t.repeat.set(w * (ground.tiles ? 1.4 : 0.8), d * (ground.tiles ? 1.4 : 0.8));
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
  })() : mat(color);
  const uvOf = tex ? (x, z) => [(x - x0) / w, (z - z0) / d] : null;

  const top = surface([poly], height, step, 0, uvOf);
  const ground3 = mesh(g, top.geo, m);
  ground3.userData.groundTop = true;
  // the sides: from the top's edge down to the bottom (under the lowest point, if it dips)
  let low = 0;
  for (let k = 1; k < top.pos.length; k += 3) low = Math.min(low, top.pos[k]);
  const bottom = low - THICK, side = [], sideUv = [];
  for (const [a, b] of top.edges) {
    const A = top.pos.slice(a * 3, a * 3 + 3), B = top.pos.slice(b * 3, b * 3 + 3);
    side.push(...A, A[0], bottom, A[2], ...B, ...B, A[0], bottom, A[2], B[0], bottom, B[2]);
    const ua = Math.hypot(A[0], A[2]), ub = ua + Math.hypot(B[0] - A[0], B[2] - A[2]);
    sideUv.push(ua, A[1], ua, bottom, ub, B[1], ub, B[1], ua, bottom, ub, bottom);
  }
  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute("position", new THREE.Float32BufferAttribute(side, 3));
  sideGeo.setAttribute("uv", new THREE.Float32BufferAttribute(sideUv, 2));
  sideGeo.computeVertexNormals();
  mesh(g, sideGeo, material ? standardMaterial(material, { tint: color, side: THREE.DoubleSide }) : own(color));
  // the bottom: flat, and (an island) the rock hanging under it
  const under = new THREE.ShapeGeometry(new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, z))));
  under.rotateX(Math.PI / 2);   // (the shape's y is z: lying flat, facing down)
  under.translate(0, bottom, 0);
  mesh(g, under, mat(ground.under === "flat" ? color : ROCK), false);
  if (ground.under !== "flat") rock(g, poly, bottom);
  // the painted areas, on top (each a little higher than the one before it)
  (ground.paint || []).forEach((p, k) => {
    if (!(p.points?.length >= 3)) return;
    const pm = typeof p.material === "string" ? findMaterial(p.material.replace(/^@/, ""), materials) : null;
    const area = surface([p.points, poly], height, Math.min(step, 0.2), 0.004 * (k + 1));
    if (!area.pos.length) return;
    const look = pm ? standardMaterial(pm, { tint: p.color || pm.color, polygonOffset: true, polygonOffsetFactor: -1 - k })
      : new THREE.MeshStandardMaterial({ color: p.color || "#E3D2A8", roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1 - k });
    const painted = mesh(g, area.geo, look, false);
    painted.userData.paint = k;
  });
}
// (both sides shown: the sides and the rock are drawn without minding which way round; not shared, so that's theirs)
const own = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });

// An island's rock: a chunky cone hanging under the outline (a few of its points, drawn in), to a point below its middle.
function rock(g, poly, bottom) {
  const n = Math.min(14, poly.length), ring = Array.from({ length: n }, (_, k) => poly[Math.floor((k * poly.length) / n)]);
  const [x0, z0, x1, z1] = boundsOf(poly), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, depth = 0.6 + Math.max(x1 - x0, z1 - z0) * 0.3;
  const pos = [];
  for (let k = 0; k < n; k++) {
    const [ax, az] = ring[k], [bx, bz] = ring[(k + 1) % n];
    const A = [cx + (ax - cx) * 0.96, bottom + 0.001, cz + (az - cz) * 0.96], B = [cx + (bx - cx) * 0.96, bottom + 0.001, cz + (bz - cz) * 0.96];
    pos.push(...A, ...B, cx + (ax - cx) * 0.12, bottom - depth, cz + (az - cz) * 0.12);
    pos.push(...B, cx + (bx - cx) * 0.12, bottom - depth, cz + (bz - cz) * 0.12, cx + (ax - cx) * 0.12, bottom - depth, cz + (az - cz) * 0.12);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  mesh(g, geo, own(ROCK));
}
