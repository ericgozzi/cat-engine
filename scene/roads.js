// 🛣 Roads (a scene's roads, scene/data.js roadLine): a ribbon along a rounded line, as wide as it says at each point,
// lying on the ground (an island's hills too) or on its floor. A walkway is paved, a path gravel, a small road asphalt
// with a dashed line down its middle, a street the same with kerbs. Each road's group says which it is (userData.road:
// the editor picks it by it). Its walking line is in the scene's paths (resolveScene).
import * as THREE from "three";
import { floorTexture } from "../core/kit.js";
import { roadLine, roadKind, levelY, roadCrossings } from "./data.js";
import { groundHeight } from "./ground.js";
import { groundOf } from "./outdoor.js";

const LIFT = 0.025;   // (over the ground: no flicker)

/** A strip along the line: at each point, from offset a to offset b sideways (a function of the point), at heights y0 and y1
 *  (y1 different: an upright face, a kerb's side). u along it in metres. */
function strip(line, normals, a, b, y0 = 0, y1 = y0) {
  const pos = [], uv = [], idx = [];
  let along = 0;
  line.forEach((p, k) => {
    if (k) along += Math.hypot(p.x - line[k - 1].x, p.z - line[k - 1].z);
    const n = normals[k], oa = a(p), ob = b(p);
    pos.push(p.x + n.x * oa, p.Y + y0, p.z + n.z * oa, p.x + n.x * ob, p.Y + y1, p.z + n.z * ob);
    uv.push(oa, along, ob, along);
    if (k) { const i = (k - 1) * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Build the scene's roads in root. */
export function buildRoads(root, json) {
  const out = [];
  (json.roads || []).forEach((r, index) => {
    if ((r.points || []).length < 2) return;
    const kind = roadKind(r), y0 = levelY(json, r.level);
    const line = roadLine(r).map((p) => ({ ...p, Y: (p.y ?? (json.ground ? groundHeight(groundOf(json), p.x, p.z) : y0)) + LIFT }));
    // the sideways direction at each point (the corners' halfway)
    const normals = line.map((p, k) => {
      const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      return { x: -dz / l, z: dx / l };
    });
    const g = new THREE.Group();
    g.name = `road${index}`;
    g.userData.road = index;
    if (r.level != null) g.userData.level = r.level;
    root.add(g);
    const mesh = (geo, m) => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; g.add(o); return o; };
    // the surface: paving, gravel or asphalt
    let m;
    if (r.kind === "walkway" || !r.kind) {
      const tex = floorTexture(r.color || kind.color, true);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1.6, 1.6);
      m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 });
    } else m = new THREE.MeshStandardMaterial({ color: r.color || kind.color, roughness: r.kind === "path" ? 1 : 0.85 });
    mesh(strip(line, normals, (p) => -p.w / 2, (p) => p.w / 2), m);
    // a small road, a street: a dashed white line down the middle
    if (r.kind === "road" || r.kind === "street") {
      const dash = new THREE.MeshStandardMaterial({ color: "#F2F0EA", roughness: 0.7 }), DASH = 1, GAP = 1.2;
      let along = 0;
      for (let k = 1; k < line.length; k++) {
        const p = line[k - 1], q = line[k], len = Math.hypot(q.x - p.x, q.z - p.z);
        for (let s = Math.ceil(along / (DASH + GAP)) * (DASH + GAP) - along; s < len; s += DASH + GAP) {
          const t0 = s / len, t1 = Math.min(1, (s + DASH) / len), mid = (t0 + t1) / 2;
          const d = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.004, (t1 - t0) * len), dash);
          d.position.set(p.x + (q.x - p.x) * mid, p.Y + (q.Y - p.Y) * mid + 0.003, p.z + (q.z - p.z) * mid);
          d.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
          g.add(d);
        }
        along += len;
      }
    }
    // where people cross: a zebra crossing, white stripes across it, a stripe's width along it
    const crossings = roadCrossings(r, json.driveOn);
    if (crossings.length) {
      const along = [0];
      for (let k = 1; k < line.length; k++) along.push(along[k - 1] + Math.hypot(line[k].x - line[k - 1].x, line[k].z - line[k - 1].z));
      const zebra = new THREE.MeshStandardMaterial({ color: "#F4F2EC", roughness: 0.7 });
      for (const d0 of crossings) {
        const d = Math.min(Math.max(d0, 1.2), along.at(-1) - 1.2);   // (one at an end: just inside it)
        const k = Math.max(1, along.findIndex((v) => v >= d)), t = (d - along[k - 1]) / ((along[k] - along[k - 1]) || 1);
        const p = line[k - 1], q = line[k], x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t, Y = p.Y + (q.Y - p.Y) * t, w = p.w + (q.w - p.w) * t;
        const turn = Math.atan2(q.x - p.x, q.z - p.z), n = normals[k];
        for (let o = -w / 2 + 0.35; o <= w / 2 - 0.3; o += 0.9) {
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.004, 2.2), zebra);
          st.position.set(x + n.x * o, Y + 0.004, z + n.z * o);
          st.rotation.y = turn;
          g.add(st);
        }
      }
    }
    // a street: kerbs either side (their top and their face to the road)
    if (r.kind === "street") {
      const kerb = new THREE.MeshStandardMaterial({ color: "#BDB8AE", roughness: 0.9 }), K = 0.22, H = 0.12;
      for (const s of [1, -1]) {
        mesh(strip(line, normals, (p) => (s * p.w) / 2, (p) => s * (p.w / 2 + K), H), kerb);
        mesh(strip(line, normals, (p) => (s * p.w) / 2, (p) => (s * p.w) / 2, 0, H), kerb).material.side = THREE.DoubleSide;
      }
    }
    out.push(g);
  });
  return out;
}
