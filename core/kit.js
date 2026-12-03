// Tiny modelling kit: rounded boxes, cylinders, spheres and rods with shared materials and geometries.
// All helpers take the BOTTOM y of the object, which makes stacking furniture easy.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { makeMaterial } from "./materials.js";

const mats = new Map();
// (a key for settings with textures and colours in them: a texture by its id)
const plain = (v) => (v?.isTexture ? `tex:${v.uuid}` : v?.isColor ? v.getHex() : Array.isArray(v) ? v.map(plain) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v);
const keyOf = (o) => JSON.stringify(plain(o));
/** A shared material: type "standard" (the usual), "physical" or "toon" (core/materials.js finishLook). */
export function mat(color, opts = {}, type = "standard") {
  const key = color + type + keyOf(opts);
  if (!mats.has(key)) mats.set(key, shared(makeMaterial(type, { color, roughness: 0.82, metalness: 0, ...opts })));
  return mats.get(key);
}
// A material that is not shared (for things that glow / change at runtime).
export const ownMat = (color, opts = {}, type = "standard") =>
  makeMaterial(type, { color, roughness: 0.8, metalness: 0, ...opts });
export { keyOf as materialKey };

// Geometries are shared too: the same shape and size, the same geometry (a house has hundreds of the same legs and
// shelves). userData.shared: never change one in place (copy it), and disposeTree leaves it for the next scene.
const shared = (o) => { o.userData.shared = true; return o; };
const geos = new Map();
/** The geometry for key, made once (make()). */
export function sharedGeometry(key, make) {
  if (!geos.has(key)) geos.set(key, shared(make()));
  return geos.get(key);
}
/** Take everything in root off the GPU: its geometries, materials and their textures, except the shared ones. */
export function disposeTree(root) {
  const done = new Set();
  root.traverse((o) => {
    // (what the renderer keeps for drawing it goes too: a shared material and geometry never say "dispose", so its
    // render objects, and their shaders, stayed for good: a scene built again 100 times kept 100 of each)
    o.dispatchEvent({ type: "dispose" });
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) {
      if (m.userData.shared || done.has(m)) continue;
      done.add(m);
      for (const v of Object.values(m)) if (v?.isTexture && !v.userData.shared) v.dispose();
      m.dispose();
    }
  });
}

function finish(mesh, parent, shadow = true) {
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function box(parent, w, h, d, color, x, y, z, { r = 0.03, m, rotY = 0, shadow } = {}) {
  const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const geo = rr > 0.004 ? sharedGeometry(`rbox ${w} ${h} ${d} ${rr}`, () => new RoundedBoxGeometry(w, h, d, 2, rr))
    : sharedGeometry(`box ${w} ${h} ${d}`, () => new THREE.BoxGeometry(w, h, d));
  const mesh = new THREE.Mesh(geo, m || mat(color));
  mesh.position.set(x, y + h / 2, z);
  mesh.rotation.y = rotY;
  return finish(mesh, parent, shadow);
}

export function cyl(parent, rTop, rBot, h, color, x, y, z, { seg = 20, m, shadow } = {}) {
  const mesh = new THREE.Mesh(sharedGeometry(`cyl ${rTop} ${rBot} ${h} ${seg}`, () => new THREE.CylinderGeometry(rTop, rBot, h, seg)), m || mat(color));
  mesh.position.set(x, y + h / 2, z);
  return finish(mesh, parent, shadow);
}

export function sphere(parent, r, color, x, y, z, { seg = 16, m, shadow } = {}) {
  const mesh = new THREE.Mesh(sharedGeometry(`sphere ${r} ${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(8, seg * 0.75))), m || mat(color));
  mesh.position.set(x, y + r, z);
  return finish(mesh, parent, shadow);
}

const UP = new THREE.Vector3(0, 1, 0);
// A cylinder between two points (frames, handles, stems).
export function rod(parent, a, b, r, color, { m } = {}) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const mesh = new THREE.Mesh(sharedGeometry(`cyl ${r} ${r} ${len} 10`, () => new THREE.CylinderGeometry(r, r, len, 10)), m || mat(color));
  mesh.position.copy(va).add(vb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  return finish(mesh, parent);
}

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

// Procedural floor textures (wood planks / tiles) drawn on a canvas.
/** The floor patterns (a room's pattern): what each looks like, and how many of the 256 px picture fit in a metre. */
export const FLOOR_PATTERNS = {
  planks: { label: "Planks", repeat: 1 }, herringbone: { label: "Herringbone", repeat: 1.2 },
  tiles: { label: "Small tiles", repeat: 1.6 }, bigTiles: { label: "Big tiles", repeat: 1 }, carpet: { label: "Carpet", repeat: 2 },
};
/** A floor's picture: its colour, in a pattern (planks, herringbone, tiles, bigTiles, carpet; true: tiles, false: planks). */
export function floorTexture(color, tiles) {
  const pattern = typeof tiles === "string" ? tiles : tiles ? "tiles" : "planks";
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 256);
  if (pattern === "bigTiles") {   // (two by two, with grout)
    g.strokeStyle = "rgba(0,0,0,0.12)";
    g.lineWidth = 3;
    for (const i of [0, 128, 256]) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  } else if (pattern === "herringbone") {   // (short boards at right angles, in a zigzag)
    const L = 64, W = 16;
    g.strokeStyle = "rgba(0,0,0,0.13)";
    g.lineWidth = 2;
    for (let row = -2; row < 12; row++) for (let k = -2; k < 12; k++) {
      const x = k * W * 2 + (row % 2) * 0, y = row * L / 2 + k * W;
      const shade = ((row * 7 + k * 3) % 5) * 0.012;
      g.save();
      g.translate(x, y);
      g.rotate(Math.PI / 4);
      g.fillStyle = `rgba(0,0,0,${shade})`; g.fillRect(0, 0, L, W); g.strokeRect(0, 0, L, W);
      g.rotate(Math.PI / 2);
      g.fillStyle = `rgba(255,255,255,${shade})`; g.fillRect(W, -W, L, W); g.strokeRect(W, -W, L, W);
      g.restore();
    }
  } else if (pattern === "carpet") {   // (a soft speckle)
    for (let k = 0; k < 2600; k++) {
      const x = (k * 97) % 256, y = (k * 57 + ((k * k) % 31)) % 256;
      g.fillStyle = k % 2 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.07)";
      g.fillRect(x, y, 2, 2);
    }
  } else if (pattern === "tiles") {
    g.strokeStyle = "rgba(0,0,0,0.10)";
    g.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
    }
  } else {
    const rows = 5, h = 256 / rows;
    for (let r = 0; r < rows; r++) {
      g.fillStyle = `rgba(${r % 2 ? "255,255,255" : "0,0,0"},${0.03 + (r % 3) * 0.015})`;
      g.fillRect(0, r * h, 256, h);
      g.fillStyle = "rgba(0,0,0,0.12)";
      g.fillRect(0, r * h, 256, 2);
      const off = (r * 97) % 256;
      g.fillRect(off, r * h, 2, h);
      g.fillRect((off + 128) % 256, r * h, 2, h);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// (stairs, terraces and the fences plugin draw their railings with it: a building block, not one feature's)
/** A railing along a line of points (Vector3s, at its feet): posts, a handrail on top, thin bars between. The bars and the
 *  posts are drawn as one each (instanced: a long railing is still cheap to draw). */
export function railingAlong(group, pts, { height = 1, color = "#5C5F66" } = {}) {
  const m = mat(color), bars = [], posts = [];
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], len = a.distanceTo(b);
    if (len < 0.01) continue;
    const dir = b.clone().sub(a).normalize(), mid = a.clone().add(b).multiplyScalar(0.5);
    // the handrail: a bar from post to post, as steep as the line
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 8), m);
    rail.position.copy(mid).add(new THREE.Vector3(0, height, 0));
    rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    rail.castShadow = true;
    group.add(rail);
    // bars: one every 12 cm, upright; a post at each end
    const n = Math.max(1, Math.round(len / 0.12));
    for (let q = 0; q <= n; q++) (q === 0 || q === n ? posts : bars).push(a.clone().lerp(b, q / n));
  }
  const many = (list, r) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r, height, 6), m, list.length), o = new THREE.Object3D();
    list.forEach((p, k) => { o.position.set(p.x, p.y + height / 2, p.z); o.updateMatrix(); im.setMatrixAt(k, o.matrix); });
    im.castShadow = r > 0.02;
    group.add(im);
  };
  many(bars, 0.01);
  many(posts, 0.03);
}

// ── Colours, and a ball (from the characters' wardrobe kit: asset building and the Character plugin use them) ──
// shade(c, 0.8) = darker, mix(a, b, 0.3) = a with 30 % of b, lum(c) = how light (0 … 1).
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
export const shade = (h, k) => hex(rgb(h).map((v) => v * k));
export const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
export const lum = (h) => { const [r, g, b] = rgb(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
// A sphere placed by its CENTRE (sphere takes the bottom), squashed by sx, sy, sz.
export function ball(parent, r, color, cx, cy, cz, sx = 1, sy = 1, sz = 1, o = {}) {
  const b = sphere(parent, r, color, cx, cy - r, cz, { seg: 14, ...o });
  b.scale.set(sx, sy, sz);
  return b;
}
