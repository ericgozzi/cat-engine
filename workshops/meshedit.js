// The mesh editor's tools (asset workshop, engine/workshops/assets.js): a poly mesh as points and faces, and what you can do to it.
// While editing, a mesh is { v: [[x, y, z], …], f: [[i, j, k, l], …] } (each face's points counter-clockwise, seen
// from outside); in the asset's file it's { kind: "poly", verts: [x, y, z, …], faces } (engine/core/mesh.js).
// Everything here is plain functions on that: they return a new mesh (and what's selected afterwards).
import * as THREE from "three";
import { rawGeometry, fitOf } from "../core/mesh.js";

const r3 = (x) => Math.round(x * 1000) / 1000 || 0;
const key = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);

// ── In and out of the file ──
export const fromData = (m) => ({ v: [...Array((m.verts?.length || 0) / 3).keys()].map((i) => m.verts.slice(i * 3, i * 3 + 3)), f: (m.faces || []).map((f) => [...f]) });
export function toData(P, old = {}) {
  const C = compact(P);
  const out = { kind: "poly", verts: C.v.flat().map(r3), faces: C.f };
  for (const k of ["flat", "double"]) if (old[k]) out[k] = old[k];
  return out;
}
const clone = (P) => ({ v: P.v.map((p) => [...p]), f: P.f.map((f) => [...f]) });

/** Points no face uses are dropped (and faces renumbered); faces that lost their shape too. */
export function compact(P) {
  const f = P.f.map(cleanFace).filter((x) => x.length >= 3);
  const used = new Map();   // (in their old order: what's selected stays the same points)
  [...new Set(f.flat())].sort((a, b) => a - b).forEach((i, j) => used.set(i, j));
  const v = [];
  for (const [i, j] of used) v[j] = [...P.v[i]];
  return { v, f: f.map((x) => x.map((i) => used.get(i))), map: used };
}
// a face whose point repeats (after a merge): the repeat taken out
function cleanFace(f) {
  const out = f.filter((i, k) => i !== f[(k + 1) % f.length]);
  return new Set(out).size === out.length ? out : [...new Set(out)];
}

/** Any three.js geometry → a poly mesh: the same points joined, triangles that lie flat together become quads. */
export function fromGeometry(g, { quads = true } = {}) {
  const pos = g.attributes.position, idx = g.index;
  const v = [], at = new Map(), map = [];
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)], k = p.map((x) => Math.round(x * 1e4)).join(",");
    if (!at.has(k)) { at.set(k, v.length); v.push(p); }
    map[i] = at.get(k);
  }
  const n = idx ? idx.count : pos.count, tris = [];
  for (let t = 0; t + 2 < n; t += 3) {
    const tri = [0, 1, 2].map((c) => map[idx ? idx.getX(t + c) : t + c]);
    if (new Set(tri).size === 3) tris.push(tri);
  }
  return { v, f: quads ? quadify(v, tris) : tris };
}
// two triangles side by side, flat together, making a convex quad → one quad
function quadify(v, tris) {
  const V = v.map((p) => new THREE.Vector3(...p));
  const normal = (t) => new THREE.Vector3().subVectors(V[t[1]], V[t[0]]).cross(new THREE.Vector3().subVectors(V[t[2]], V[t[0]])).normalize();
  const N = tris.map(normal), byEdge = new Map(), done = new Set(), out = [];
  tris.forEach((t, i) => t.forEach((a, k) => byEdge.set(`${a}>${t[(k + 1) % 3]}`, i)));
  const convex = (q) => {
    const n = new THREE.Vector3();
    for (let k = 0; k < 4; k++) {
      const a = V[q[k]], b = V[q[(k + 1) % 4]], c = V[q[(k + 2) % 4]];
      const c2 = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, b)).normalize();
      if (k === 0) n.copy(c2); else if (c2.dot(n) <= 1e-6) return false;
    }
    return true;
  };
  tris.forEach((t, i) => {
    if (done.has(i)) return;
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3];
      const j = byEdge.get(`${b}>${a}`);
      if (j === undefined || done.has(j) || j === i || N[i].dot(N[j]) < 0.9999) continue;
      const d = tris[j].find((x) => x !== a && x !== b);
      const q = [c, a, d, b];
      if (!convex(q)) continue;
      done.add(i); done.add(j); out.push(q);
      return;
    }
    done.add(i); out.push(t);
  });
  return out;
}

/** A recipe (lathe, extrude) or any mesh data → poly, in the same numbers. */
export function bake(m) {
  if (m.kind === "poly") return fromData(m);
  const g = rawGeometry({ ...m, flat: true });
  const P = fromGeometry(g);
  g.dispose();
  return P;
}

// ── Looking at it ──
export const center = (P, ids) => { const c = [0, 0, 0]; for (const i of ids) for (let k = 0; k < 3; k++) c[k] += P.v[i][k] / ids.length; return c; };
export function faceNormal(P, f) {
  const n = new THREE.Vector3();
  f.forEach((i, k) => {
    const p = P.v[i], q = P.v[f[(k + 1) % f.length]];
    n.x += (p[1] - q[1]) * (p[2] + q[2]); n.y += (p[2] - q[2]) * (p[0] + q[0]); n.z += (p[0] - q[0]) * (p[1] + q[1]);
  });
  return n.lengthSq() ? n.normalize() : n.set(0, 1, 0);
}
/** Each point's normal (the faces round it, averaged). */
export function pointNormals(P) {
  const N = P.v.map(() => new THREE.Vector3());
  for (const f of P.f) { const n = faceNormal(P, f); for (const i of f) N[i].add(n); }
  return N.map((n) => (n.lengthSq() ? n.normalize() : n.set(0, 1, 0)));
}
/** The edges, each once: [[a, b], …] (a < b). */
export function edges(P) {
  const seen = new Map();
  for (const f of P.f) f.forEach((a, k) => { const b = f[(k + 1) % f.length]; const e = key(a, b); if (!seen.has(e)) seen.set(e, a < b ? [a, b] : [b, a]); });
  return [...seen.values()];
}
/** Which points are next to which (for the smoothing brush). */
export function neighbours(P) {
  const nb = P.v.map(() => new Set());
  for (const f of P.f) f.forEach((a, k) => { const b = f[(k + 1) % f.length]; nb[a].add(b); nb[b].add(a); });
  return nb.map((s) => [...s]);
}
/** Its box: { c, e } (like fitOf). */
export const fitPoly = (P) => { const g = rawGeometry(toData(P), false), f = fitOf(g); g.dispose(); return f; };

/** Symmetry (left :arrow-left-right: right, x = 0): each point's twin on the other side (itself in the middle), or -1. */
export function twins(P, eps = 1e-3) {
  const at = new Map(), k = (p) => p.map((x) => Math.round(x / eps)).join(",");
  P.v.forEach((p, i) => at.set(k(p), i));
  return P.v.map((p, i) => (Math.abs(p[0]) < eps ? i : at.get(k([-p[0], p[1], p[2]])) ?? -1));
}
/** The faces that are the mirror image of these. */
export function twinFaces(P, faces, tw = twins(P)) {
  const byPoints = new Map(P.f.map((f, i) => [[...f].sort((a, b) => a - b).join(","), i]));
  const out = new Set(faces);
  for (const fi of faces) {
    const m = P.f[fi].map((i) => tw[i]);
    if (m.some((i) => i < 0)) continue;
    const j = byPoints.get([...m].sort((a, b) => a - b).join(","));
    if (j !== undefined) out.add(j);
  }
  return [...out];
}

// ── Changing it ──
/**
 * Pull the faces out: each piece of them (faces joined by edges) along its own way out, with new side faces round
 * its edge (with symmetry, the left piece goes left and the right one right). → { P, faces: the moved faces }
 */
export function extrude(P0, faces, dist = 0.02) {
  const P = clone(P0);
  const out = new Set();
  for (const piece of pieces(P, faces)) {
    const inSel = new Set();
    for (const fi of piece) P.f[fi].forEach((a, k) => inSel.add(`${a}>${P.f[fi][(k + 1) % P.f[fi].length]}`));
    const fresh = new Map(), dup = (i) => { if (!fresh.has(i)) { fresh.set(i, P.v.length); P.v.push([...P.v[i]]); } return fresh.get(i); };
    // the piece's normal (or its first face's, if they point every way: a whole ball)
    const n = new THREE.Vector3();
    for (const fi of piece) n.add(faceNormal(P, P.f[fi]));
    if (n.lengthSq() < 1e-8) n.copy(faceNormal(P, P.f[piece[0]]));
    n.normalize();
    const sides = [];
    for (const fi of piece) {
      const f = P.f[fi];
      f.forEach((a, k) => {
        const b = f[(k + 1) % f.length];
        if (!inSel.has(`${b}>${a}`)) sides.push([a, b, dup(b), dup(a)]);   // a border edge: a wall
      });
    }
    for (const fi of piece) { P.f[fi] = P.f[fi].map(dup); out.add(fi); }
    for (const [, j] of fresh) for (let k = 0; k < 3; k++) P.v[j][k] += n.getComponent(k) * dist;
    P.f.push(...sides);
  }
  return { P, faces: [...out] };
}
// the faces in groups that touch (share an edge)
function pieces(P, faces) {
  const sel = new Set(faces), byEdge = new Map(), seen = new Set(), out = [];
  for (const fi of sel) P.f[fi].forEach((a, k) => { const e = key(a, P.f[fi][(k + 1) % P.f[fi].length]); (byEdge.get(e) || byEdge.set(e, []).get(e)).push(fi); });
  for (const start of sel) {
    if (seen.has(start)) continue;
    const piece = [], todo = [start];
    seen.add(start);
    while (todo.length) {
      const fi = todo.pop();
      piece.push(fi);
      P.f[fi].forEach((a, k) => { for (const g of byEdge.get(key(a, P.f[fi][(k + 1) % P.f[fi].length])) || []) if (!seen.has(g)) { seen.add(g); todo.push(g); } });
    }
    out.push(piece);
  }
  return out;
}
/** A smaller copy of each face inside it, joined by a ring of faces. t: how far in (0 … 1). → { P, faces: the inner ones } */
export function inset(P0, faces, t = 0.25) {
  const P = clone(P0);
  for (const fi of faces) {
    const f = P.f[fi], c = center(P, f);
    const inner = f.map((i) => { P.v.push(P.v[i].map((x, k) => x + (c[k] - x) * t)); return P.v.length - 1; });
    f.forEach((a, k) => { const b = f[(k + 1) % f.length]; P.f.push([a, b, inner[(k + 1) % f.length], inner[k]]); });
    P.f[fi] = inner;
  }
  return { P, faces: [...faces] };
}
/** Delete faces (and the points nothing uses any more). */
export function deleteFaces(P, faces) {
  const del = new Set(faces);
  return { v: P.v, f: P.f.filter((_, i) => !del.has(i)) };
}
/** Delete points: the faces they're in go too. */
export function deletePoints(P, pts) {
  const del = new Set(pts);
  return { v: P.v, f: P.f.filter((f) => !f.some((i) => del.has(i))) };
}
/** Delete edges: the faces on each side go. */
export function deleteEdges(P, list) {
  const del = new Set(list.map(([a, b]) => key(a, b)));
  return { v: P.v, f: P.f.filter((f) => !f.some((a, k) => del.has(key(a, f[(k + 1) % f.length])))) };
}
/** Points → one point, in their middle. → { P, point } */
export function merge(P0, pts) {
  const P = clone(P0);
  if (pts.length < 2) return { P, point: pts[0] };
  const to = pts[0], c = center(P, pts), set = new Set(pts);
  P.v[to] = c;
  P.f = P.f.map((f) => cleanFace(f.map((i) => (set.has(i) ? to : i)))).filter((f) => f.length >= 3);
  return { P, point: to };
}
/** Turn faces inside out (all of them if none are given). */
export function flip(P0, faces) {
  const P = clone(P0), list = faces?.length ? faces : P.f.map((_, i) => i);
  for (const fi of list) P.f[fi].reverse();
  return P;
}

/**
 * Loop cut (Blender's Ctrl R): a new ring of edges round the mesh, across the edge a–b and on through the four-sided
 * faces in a row from it (both ways, till one isn't four-sided or it comes round again), each edge it crosses cut in half.
 * A face beside the ring that shares a cut edge gets the new point on it too. → { P, edges: the new ones ("a_b") }
 */
export function loopCut(P0, a, b) {
  const P = clone(P0);
  const facesOf = new Map();   // edge → the faces it's in
  P.f.forEach((f, fi) => f.forEach((p, k) => { const e = key(p, f[(k + 1) % f.length]); (facesOf.get(e) || facesOf.set(e, []).get(e)).push(fi); }));
  // the ring: each four-sided face crossed, with the edge it's entered by (k: its place in the face) and the one opposite
  const ring = new Map(), crossed = new Set([key(a, b)]);
  for (const start of facesOf.get(key(a, b)) || []) {
    let fi = start, e = key(a, b);
    while (fi !== undefined && P.f[fi].length === 4 && !ring.has(fi)) {
      const f = P.f[fi], k = f.findIndex((p, j) => key(p, f[(j + 1) % 4]) === e);
      ring.set(fi, k);
      e = key(f[(k + 2) % 4], f[(k + 3) % 4]);
      crossed.add(e);
      fi = (facesOf.get(e) || []).find((g) => g !== fi);
    }
  }
  if (!ring.size) return { P: P0, edges: [] };
  // a new point in the middle of each crossed edge
  const mid = new Map();
  for (const e of crossed) {
    const [p, q] = e.split("_").map(Number);
    mid.set(e, P.v.push(P.v[p].map((x, c) => (x + P.v[q][c]) / 2)) - 1);
  }
  const m = (p, q) => mid.get(key(p, q));
  const edges = [], f2 = [];
  P.f.forEach((f, fi) => {
    if (ring.has(fi)) {   // in two: the cut runs from the entering edge to the opposite one
      const k = ring.get(fi), [p0, p1, p2, p3] = [0, 1, 2, 3].map((j) => f[(k + j) % 4]), m1 = m(p0, p1), m2 = m(p2, p3);
      f2.push([p0, m1, m2, p3], [m1, p1, p2, m2]);
      edges.push(key(m1, m2));
      return;
    }
    // (beside it: the new point on its edge, so nothing's left open)
    f2.push(f.flatMap((p, j) => { const q = f[(j + 1) % f.length], n = m(p, q); return n === undefined ? [p] : [p, n]; }));
  });
  P.f = f2;
  return { P, edges };
}

/**
 * Cut each face into quads (a point in its middle and on each edge). faces: which (all if none); a face next to one
 * that's cut gets the new point on their edge. smooth: Catmull-Clark (rounds it off: a box becomes a pebble).
 * → { P, faces: the new ones }
 */
export function subdivide(P0, faces, { smooth = false } = {}) {
  const P = clone(P0), all = !faces?.length, sel = new Set(all ? P.f.map((_, i) => i) : faces);
  const nOld = P.v.length, mid = new Map(), cut = new Set(), facePt = new Map();
  for (const fi of sel) P.f[fi].forEach((a, k) => cut.add(key(a, P.f[fi][(k + 1) % P.f[fi].length])));
  const edgePoint = (a, b) => {
    const e = key(a, b);
    if (!mid.has(e)) { mid.set(e, P.v.length); P.v.push(P.v[a].map((x, k) => (x + P.v[b][k]) / 2)); }
    return mid.get(e);
  };
  const out = [], made = [];
  P.f.forEach((f, fi) => {
    if (!sel.has(fi)) {   // a neighbour: its cut edges get the middle point
      const g = [];
      f.forEach((a, k) => { const b = f[(k + 1) % f.length]; g.push(a); if (cut.has(key(a, b))) g.push(edgePoint(a, b)); });
      out.push(g);
      return;
    }
    const c = P.v.push(center(P, f)) - 1;
    facePt.set(fi, c);
    f.forEach((a, k) => {
      const prev = f[(k + f.length - 1) % f.length], next = f[(k + 1) % f.length];
      made.push(out.length);
      out.push([a, edgePoint(a, next), c, edgePoint(prev, a)]);
    });
  });
  if (smooth) {
    // Catmull-Clark: edge points → mean of the edge's ends and the face points beside it; old points → (F + 2R + (n − 3)P) / n
    const onEdge = new Map();
    for (const [fi, c] of facePt) P0.f[fi].forEach((a, k) => { const e = key(a, P0.f[fi][(k + 1) % P0.f[fi].length]); (onEdge.get(e) || onEdge.set(e, []).get(e)).push(c); });
    const V = P.v.map((p) => [...p]);
    for (const [e, m] of mid) {
      const fs = onEdge.get(e) || [];
      if (fs.length === 2) { const [a, b] = e.split("_").map(Number); V[m] = [0, 1, 2].map((k) => (P0.v[a][k] + P0.v[b][k] + P.v[fs[0]][k] + P.v[fs[1]][k]) / 4); }
    }
    const touch = P0.v.map(() => ({ F: [], R: [], border: [] }));
    for (const [fi, c] of facePt) for (const a of P0.f[fi]) touch[a].F.push(c);
    const count = new Map();
    for (const f of P0.f) f.forEach((a, k) => { const e = key(a, f[(k + 1) % f.length]); count.set(e, (count.get(e) || 0) + 1); });
    for (const [e, n] of count) {
      const [a, b] = e.split("_").map(Number), m = P0.v[a].map((x, k) => (x + P0.v[b][k]) / 2);
      touch[a].R.push(m); touch[b].R.push(m);
      if (n === 1) { touch[a].border.push(b); touch[b].border.push(a); }
    }
    const avg = (list) => [0, 1, 2].map((k) => list.reduce((s, p) => s + p[k], 0) / list.length);
    for (let i = 0; i < nOld; i++) {
      const t = touch[i], p = P0.v[i];
      if (t.border.length >= 2) V[i] = [0, 1, 2].map((k) => 0.75 * p[k] + 0.125 * (P0.v[t.border[0]][k] + P0.v[t.border[1]][k]));
      else if (t.F.length >= 3 && t.F.length === t.R.length) {
        const n = t.F.length, F = avg(t.F.map((c) => P.v[c])), R = avg(t.R);
        V[i] = [0, 1, 2].map((k) => (F[k] + 2 * R[k] + (n - 3) * p[k]) / n);
      }
    }
    P.v = V;
  }
  P.f = out;
  return { P, faces: made };
}

// ── Starting points ──
/** A cube of side 1 (8 points, 6 faces), around 0. */
export function cube(s = 1) {
  const h = s / 2, v = [[-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h], [-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]];
  return { v, f: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]] };
}
/** A round lump of clay to sculpt: a cube rounded off (smooth subdivision), pushed onto a ball. */
export function clay(levels = 3) {
  let P = cube(1);
  for (let i = 0; i < levels; i++) P = subdivide(P, null, { smooth: true }).P;
  P.v = P.v.map((p) => { const l = Math.hypot(...p) || 1; return p.map((x) => (x / l) * 0.5); });
  return P;
}

/** The mesh shapes in the workshop's palette (after the plain ones): a new part and its new mesh. */
export const MESH_SHAPES = [
  { id: "lathe", icon: "spline", label: "Turned", hint: "an outline spun round (a vase, a pot)",
    mesh: () => ({ kind: "lathe", points: [[0, 0], [0.09, 0], [0.12, 0.08], [0.07, 0.2], [0.06, 0.26], [0.08, 0.3]], sides: 24, curve: true, double: true }) },
  { id: "cutout", icon: "heart", label: "Cut-out", hint: "an outline made thick (a heart, a leaf, a sign)",
    mesh: () => ({ kind: "extrude", points: [[0, -0.12, 1], [0.12, 0.02], [0.09, 0.1], [0.03, 0.11], [0, 0.07, 1], [-0.03, 0.11], [-0.09, 0.1], [-0.12, 0.02]], depth: 0.04, bevel: 0.006, curve: true }) },
  { id: "model", icon: "cuboid", label: "Model", hint: "a cube to model: pull faces out, cut them",
    mesh: () => toData(cube(0.3)) },
  { id: "clay", icon: "egg", label: "Clay", hint: "a lump to sculpt with the brushes",
    mesh: () => { const C = clay(3); return toData({ ...C, v: C.v.map((p) => p.map((x) => x * 0.3)) }); } },
];
