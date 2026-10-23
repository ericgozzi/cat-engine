// Meshes: the shapes made in the asset workshop's mesh editor (npm run dev → 🧩 Assets, a part's ✏️ Edit shape), for
// parts with shape: "mesh". Plain data, in metres; three kinds:
//   lathe:   { kind: "lathe", points: [[r, y], …], sides: 24 }       an outline (radius, height) spun round the up axis (a vase)
//   extrude: { kind: "extrude", points: [[x, y], …], depth: 0.04, bevel: 0.005 }   an outline seen from the front, made thick (a heart)
//   poly:    { kind: "poly", verts: [x, y, z, x, y, z, …], faces: [[0, 1, 2, 3], …] }   points and faces (each face's points
//            go round counter-clockwise, seen from outside)
// Options: curve: true (lathe, extrude: the outline goes smoothly through its points; a point [x, y, 1] stays a corner),
// flat: true (faceted: no smoothing), double: true (both sides show: an open vase, a leaf).
// Like the other shapes, a mesh is stretched to fill its part's size: the geometry here fills -0.5 … 0.5 on each side.
import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

const SMOOTH = THREE.MathUtils.degToRad(40);   // faces meeting at less than this look smooth (a round vase), more: an edge (a box)
const MIN = 1e-4;

/** An outline's points [[x, y(, 1 = a corner)], …] → the line drawn through them, [[x, y], …] (curve: smoothly). */
export function outlinePoints(pts = [], { closed = false, curve = false, per = 8 } = {}) {
  const plain = pts.map((p) => [p[0], p[1]]);
  if (!curve || pts.length < 3) return plain;
  const n = pts.length, corner = (i) => pts[i][2] === 1 || (!closed && (i === 0 || i === n - 1));
  const run = (list, loop) => {
    if (list.length < 3 && !loop) return list;
    const c = new THREE.CatmullRomCurve3(list.map(([x, y]) => new THREE.Vector3(x, y, 0)), loop, "centripetal");
    const out = c.getPoints((list.length - (loop ? 0 : 1)) * per).map((v) => [v.x, v.y]);
    if (loop) out.pop();
    return out;
  };
  const first = [...Array(n).keys()].find(corner);   // (open: always 0)
  if (first === undefined) return run(plain, true);
  // from corner to corner, each stretch a curve (closed: round, back to the first corner)
  const order = [...Array(closed ? n + 1 : n).keys()].map((k) => (first + k) % n);
  const out = [];
  let from = 0;
  for (let k = 1; k < order.length; k++) {
    if (!corner(order[k]) && k < order.length - 1) continue;
    const seg = run(order.slice(from, k + 1).map((i) => plain[i]), false);
    out.push(...(out.length ? seg.slice(1) : seg));
    from = k;
  }
  if (closed) out.pop();   // (back where it started)
  return out;
}

// the triangles of a three.js geometry, as one flat list of positions (3 points × 3 numbers each)
function triangles(g) {
  const p = g.attributes.position.array, idx = g.index?.array, out = [];
  const n = idx ? idx.length : p.length / 3;
  for (let k = 0; k < n; k++) { const i = idx ? idx[k] : k; out.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); }
  g.dispose();
  return out;
}
const flipTris = (pos) => {
  for (let t = 0; t < pos.length; t += 9) for (let c = 0; c < 3; c++) [pos[t + 3 + c], pos[t + 6 + c]] = [pos[t + 6 + c], pos[t + 3 + c]];
};
// > 0 when the faces point outwards
function signedVolume(pos) {
  let v = 0;
  for (let t = 0; t < pos.length; t += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(t, t + 9);
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return v;
}

/** A face (its point numbers) → triangles [[a, b, c], …], v = the flat list of points. */
export function triangulate(v, f) {
  const P = (i) => new THREE.Vector3(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]);
  if (f.length < 3) return [];
  if (f.length === 3) return [f];
  if (f.length === 4) {   // along the shorter diagonal (a bent quad folds where it looks right)
    const [a, b, c, d] = f;
    return P(a).distanceToSquared(P(c)) <= P(b).distanceToSquared(P(d)) ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
  }
  // more points: flattened onto the face's plane, then cut into triangles (works for dents too)
  const pts = f.map(P), n = new THREE.Vector3();
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; n.x += (p.y - q.y) * (p.z + q.z); n.y += (p.z - q.z) * (p.x + q.x); n.z += (p.x - q.x) * (p.y + q.y); });
  if (n.lengthSq() < 1e-20) return f.slice(1, -1).map((_, i) => [f[0], f[i + 1], f[i + 2]]);
  n.normalize();
  const u = new THREE.Vector3().crossVectors(Math.abs(n.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), n).normalize(), w = new THREE.Vector3().crossVectors(n, u);
  const tris = THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p.dot(u), p.dot(w))), []);
  return tris.map(([a, b, c]) => {
    const t = new THREE.Vector3().subVectors(pts[b], pts[a]).cross(new THREE.Vector3().subVectors(pts[c], pts[a]));
    return t.dot(n) < 0 ? [f[a], f[c], f[b]] : [f[a], f[b], f[c]];
  });
}

/**
 * A mesh's geometry in its own numbers (metres), with its normals. flip: mirrored left ↔ right (a ⇋ mirror copy).
 * geometry.userData.faceOf[triangle] = which face it belongs to (poly), for the editor.
 */
export function rawGeometry(m, flip = false) {
  let pos;
  const faceOf = [];
  if (m.kind === "lathe") {
    const prof = outlinePoints(m.points, { curve: m.curve }).map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
    pos = triangles(new THREE.LatheGeometry(prof.length > 1 ? prof : [new THREE.Vector2(0, 0), new THREE.Vector2(0.1, 0)], Math.max(3, m.sides || 24)));
    if (signedVolume(pos) < 0) flipTris(pos);
  } else if (m.kind === "extrude") {
    const out = outlinePoints(m.points, { closed: true, curve: m.curve });
    const b = Math.max(0, m.bevel || 0), depth = Math.max(0.0005, (m.depth ?? 0.04) - 2 * b);
    const shape = new THREE.Shape((out.length > 2 ? out : [[0, 0], [0.1, 0], [0, 0.1]]).map(([x, y]) => new THREE.Vector2(x, y)));
    pos = triangles(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 4 }).translate(0, 0, -depth / 2));
  } else {
    const v = m.verts || [];
    pos = [];
    (m.faces || []).forEach((f, fi) => {
      for (const t of triangulate(v, f)) { for (const i of t) pos.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]); faceOf.push(fi); }
    });
  }
  if (flip) { for (let i = 0; i < pos.length; i += 3) pos[i] = -pos[i]; flipTris(pos); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  let out = g;
  if (m.flat || !pos.length) g.computeVertexNormals();
  else out = toCreasedNormals(g, SMOOTH);
  out.userData.faceOf = faceOf;
  return out;
}

/** Where a geometry's box is: { c: its middle, e: its size } (each [x, y, z]). */
export function fitOf(g) {
  g.computeBoundingBox();
  const b = g.boundingBox;
  if (b.isEmpty()) return { c: [0, 0, 0], e: [1, 1, 1] };
  return { c: b.getCenter(new THREE.Vector3()).toArray(), e: b.getSize(new THREE.Vector3()).toArray() };
}
/** The geometry moved and squeezed into -0.5 … 0.5 (fit = where its box was: kept in userData.fit). */
export function normalize(g, fit = fitOf(g)) {
  g.translate(-fit.c[0], -fit.c[1], -fit.c[2]);
  g.scale(...fit.e.map((v) => 1 / Math.max(v, MIN)));
  g.userData.fit = fit;
  g.computeBoundingSphere();
  return g;
}

// the same mesh data → the same geometry (the house builds a lot of them)
const cache = new WeakMap();
/** A mesh as a shape: the geometry that fills -0.5 … 0.5, like the other shapes (stretched to the part's size). */
export function meshGeometry(m, flip = false) {
  if (!m) return new THREE.BoxGeometry(1, 1, 1);
  let c = cache.get(m);
  if (!c) cache.set(m, (c = {}));
  if (!c[flip ? 1 : 0]) (c[flip ? 1 : 0] = normalize(rawGeometry(m, flip))).userData.shared = true;   // (core/kit.js: never changed in place)
  return c[flip ? 1 : 0];
}
