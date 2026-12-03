// Assets from the library (engine/content/assets/, made in the asset workshop): a list of shapes as plain data → 3D.
// Every shape is the size of its box: size [w, h, d] in metres, at [x, y, z] = its middle, rot [x, y, z] in degrees.
// A "light" part is a lamp's light (on at night on the islands). name: "bulb" → the mesh's name (code can find it).
// A "mesh" part is one of the asset's meshes (made in the mesh editor: mesh: "vase" → its meshes.vase) or a shared
// one (mesh: "@leaf" → engine/content/assets/meshes/leaf.json); flip: true = mirrored.
// A "text" part is a board with words painted on it (text, color = the board, fg = the letters; it glows a little in
// the evening). A "character" part is someone (a local: look, act, pose, shirt), standing with their feet at `at`.
// A "picture" part is a picture on a board (src: a .png, e.g. "scenes/islands/pictures/menu.png"); billboard: true =
// it always faces the camera, see-through where the .png is (a round sign).
// material: "@oak" = what it's made of (engine/core/materials.js: its finish and pattern; the part's own colour, if it
// has one, tints it), or the name of one of the asset's settings of type "material".
// Any of a part's settings can be one of the asset's settings: { "param": "act" } (a colour: just its name).
// Groups: parts with in: "wheel" sit in the asset's groups.wheel ({ at, rot, scale, in }) and move with it (a motion).
// Guide: engine/content/assets/README.md
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mat, ownMat as plainMat, sharedGeometry, materialKey } from "./kit.js";
import { hasNodes, nodeMaterial } from "./nodes.js";
import { meshGeometry } from "./mesh.js";
import { materialOf, finishOf, finishLook, materialLook, needsUVs, seeThrough, metreUVs, FINISH_KEYS } from "./materials.js";
import { MESHES, SETTINGS } from "../registry.js";
import { withEmoji, emojiReady } from "./emoji.js";
export { MESHES };
export { FINISHES } from "./materials.js";   // (the asset workshop reads them here)

// What the workshop's palette offers: a shape and how a new one starts.
export const SHAPES = [
  { id: "box", icon: "box", label: "Box", part: { shape: "box", size: [0.3, 0.3, 0.3], round: 0.02 } },
  { id: "plank", icon: "minus", label: "Plank", part: { shape: "box", size: [0.6, 0.04, 0.3], round: 0.01 } },
  { id: "cylinder", icon: "cylinder", label: "Cylinder", part: { shape: "cylinder", size: [0.3, 0.3, 0.3] } },
  { id: "stick", icon: "slash", label: "Stick", part: { shape: "cylinder", size: [0.04, 0.45, 0.04], sides: 10 } },
  { id: "cone", icon: "cone", label: "Cone", part: { shape: "cylinder", size: [0.3, 0.3, 0.3], top: 0 } },
  { id: "hex", icon: "hexagon", label: "Hexagon", part: { shape: "cylinder", size: [0.3, 0.1, 0.3], sides: 6 } },
  { id: "ball", icon: "circle", label: "Ball", part: { shape: "ball", size: [0.3, 0.3, 0.3] } },
  { id: "dome", icon: "circle-dashed", label: "Dome", part: { shape: "dome", size: [0.3, 0.15, 0.3] } },
  { id: "ring", icon: "torus", label: "Ring", part: { shape: "ring", size: [0.3, 0.05, 0.3] } },
  { id: "wedge", icon: "triangle-right", label: "Wedge", part: { shape: "wedge", size: [0.3, 0.3, 0.3] } },
  { id: "light", icon: "lightbulb", label: "Light", part: { shape: "light", size: [0.08, 0.08, 0.08], color: "#FFD9A0", power: 2, reach: 3.5 } },
  { id: "text", icon: "type", label: "Text", part: { shape: "text", size: [0.5, 0.18, 0.01], text: "Hello!", color: "#3D7DCA", fg: "#FFFFFF" } },
  { id: "character", icon: "user", label: "Someone", part: { shape: "character", size: [0.5, 1.1, 0.4], look: 1, act: "idle", pose: "stand" } },
];

const D = THREE.MathUtils.degToRad;
// the shape, as a geometry that fills -0.5 … 0.5 on each side (stretched to `size` by the mesh's scale; shared)
const unitGeometry = (p) => sharedGeometry(`unit ${p.shape} ${p.top} ${p.sides} ${p.thick}`, () => makeUnit(p));
function makeUnit(p) {
  if (p.shape === "cylinder") return new THREE.CylinderGeometry(0.5 * (p.top ?? 1), 0.5, 1, p.sides || 24);
  if (p.shape === "ball") return new THREE.SphereGeometry(0.5, p.sides || 24, p.sides ? Math.max(8, p.sides * 0.75) : 16);
  if (p.shape === "dome") return new THREE.SphereGeometry(0.5, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1).translate(0, -0.5, 0);
  if (p.shape === "ring") {
    const t = 0.25 * (p.thick ?? 0.4);                       // the tube's radius
    return new THREE.TorusGeometry(0.5 - t, t, 10, 32).rotateX(Math.PI / 2).scale(1, 0.5 / t, 1);
  }
  if (p.shape === "wedge") {                                 // high at the back, sloping down to the front (+z)
    const s = new THREE.Shape([new THREE.Vector2(-0.5, -0.5), new THREE.Vector2(0.5, -0.5), new THREE.Vector2(-0.5, 0.5)]);
    return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(-Math.PI / 2);
  }
  return new THREE.BoxGeometry(1, 1, 1);
}
/** A mesh part's mesh: one of the asset's (model.meshes) or a shared one ("@name"; shared: newer copies, the workshop's). */
export const meshOf = (model, name, shared) =>
  typeof name !== "string" ? null : name.startsWith("@") ? shared?.[name.slice(1)] ?? MESHES[name.slice(1)] ?? null : model.meshes?.[name] ?? null;
// (a material's finish keys win, core/materials.js FINISH_KEYS; bright: the part's, unless the material says)
const patterned = new Map();   // (shared materials with a pattern: by colour, finish and pattern)
/**
 * One part → a mesh. color: the colour to use (already worked out); glow(m): a glowing material to switch at night.
 * mesh: a mesh part's mesh data (meshOf). material: what it's made of (materialOf): its finish wins over the part's.
 */
export function partMesh(p, color, glow, mesh, material = null) {
  if (material) { p = { ...p }; for (const k of FINISH_KEYS) delete p[k]; Object.assign(p, finishOf(material)); }
  const [w, h, d] = p.size || [0.3, 0.3, 0.3];
  const f = p.finish || "matte";
  // the finish (core/materials.js), unless the part says exactly how rough / metal / see-through it is (assets turned
  // from code do); a material's pattern (drawn in the colour, on a white material), relief and pictures
  const L = material ? materialLook(material, color, p) : { ...finishLook(p, color), tint: color };
  const { o, tint, type } = L;
  delete o.emissive; delete o.emissiveIntensity;   // (a glow's: set below)
  if (p.opacity === 0) o.depthWrite = false;   // (an invisible target, to make something easy to tap)
  if (p.shape === "mesh" && mesh?.double) Object.assign(o, { side: THREE.DoubleSide, shadowSide: THREE.BackSide });   // (an open vase: its inside shows; no stripes of its own shadow)
  // (a material with a graph: a node material, where they can be drawn; core/nodes.js)
  const graph = hasNodes(material);
  const ownMat = (c, opts, t) => (graph && nodeMaterial(material, t, { color: c, roughness: 0.8, metalness: 0, ...opts })) || plainMat(c, opts, t);
  const textured = !!(o.map || o.normalMap || o.roughnessMap) || graph;
  const shared = () => {
    if (!textured) return mat(color, o, type);
    const key = materialKey([color, type, o, graph ? material.nodes : null]);
    if (!patterned.has(key)) patterned.set(key, ownMat(tint, { roughness: 0.82, ...o }, type));
    return patterned.get(key);
  };
  // a named part gets its own material: code may change it (the TV screen lights up, a lamp shade glows)
  const m = f === "glow" ? ownMat(tint, { emissive: p.emissive || color, emissiveIntensity: 0.6, ...o }, type) : p.name ? ownMat(tint, { roughness: 0.82, ...o }, type) : shared();
  if (f === "glow") glow?.(m, p);   // (p.bright: [by day, at night], how much it glows)
  const r = p.shape === "box" ? Math.min(p.round || 0, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001) : 0;
  let geo = p.shape === "mesh" ? meshGeometry(mesh, !!p.flip)
    : r > 0.004 ? sharedGeometry(`rbox ${w} ${h} ${d} ${r}`, () => new RoundedBoxGeometry(w, h, d, 2, r)) : unitGeometry(p);
  // (the pattern, the pictures in metres; parts side by side line up, unless they're turned. A mesh without UVs gets
  // them too when its finish needs them: brushed steel's long highlights)
  if (needsUVs(material) || (!geo.attributes.uv && (o.anisotropy || o.map || o.normalMap))) geo = metreUVs(geo, r > 0.004 ? [1, 1, 1] : [w, h, d], p.rot && p.rot.some(Boolean) ? [0, 0, 0] : p.at || [0, 0, 0]);
  const out = new THREE.Mesh(geo, m);
  if (!(r > 0.004)) out.scale.set(w, h, d);
  if (p.shape === "mesh") out.userData.fit = geo.userData.fit;   // (where the mesh's own box was: the editor needs it)
  out.position.set(...(p.at || [0, h / 2, 0]));
  if (p.rot) out.rotation.set(D(p.rot[0]), D(p.rot[1]), D(p.rot[2]));
  out.castShadow = p.shadow ?? (!seeThrough(f) && f !== "glow");
  out.receiveShadow = true;
  if (p.name) out.name = p.name;
  if (p.tap) out.userData[p.tap] = true;   // what a tap on it opens in the app (fridge, tv, lamp…)
  return out;
}
// ── Worn by a character: wear says where (0, 0, 0 of the asset = that point; +z = their front) ──
export const WEAR = {
  head: ":crown: On the head (a hat)", face: ":glasses: On the face", chest: ":shirt: On the chest", back: ":backpack: On the back",
  hand: ":hand-grab: In the hand", waist: ":shirt: At the waist",
};
/** A group on character c where an asset worn there goes (head: on top of the skull, like the hats). */
export function wearGroup(c, wear) {
  const g = new THREE.Group();
  const [parent, x, y, z] = {
    head: [c.head, 0, c.hatY ?? 0.3, 0], face: [c.head, 0, c.eyeAt?.[1] ?? 0.16, c.eyeAt?.[2] ?? 0.15],
    chest: [c.torso, 0, 0.28, 0.11], back: [c.torso, 0, 0.2, -0.11], hand: [c.arms[1].hand, 0, 0, 0], waist: [c.torso, 0, 0, 0],
  }[wear] || [c.torso, 0, 0, 0];
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
/** The colours a worn asset can take from the look: color: "topColor" | "pantsColor" | "fur". */
export const lookColors = (L) => ({ topColor: L.topColor, pantsColor: L.pantsColor, fur: L.fur });
export const LOOK_COLORS = { topColor: ":shirt: Their top's colour", pantsColor: ":shirt: Their trousers' colour", fur: ":paw-print: Their fur" };

/** A part's colour: a colour (#…) or the name of one of the asset's colour settings (p, else its default). */
export const colorOf = (model, part, p = {}, key = "color") => (typeof part[key] !== "string" ? "#C8B8A0" : part[key].startsWith("#") ? part[key] : p[part[key]] ?? model.params?.[part[key]]?.default ?? "#C8B8A0");
/** A part's setting: as it is, or { param: "name" } → that setting of the asset (p, else its default). */
export const valueOf = (model, v, p = {}) => (v && typeof v === "object" && !Array.isArray(v) && "param" in v ? p[v.param] ?? model.params?.[v.param]?.default : v);

// words painted on a board (a canvas as its picture), w × h metres; looks the same however it's stretched (sx, sy)
// (px: the picture's width in pixels, font: the letters' size in those pixels; else they fill the board)
function textMesh(part, text, bg, fg, glow, sx = 1, sy = 1) {
  const [w, h] = part.size || [0.5, 0.18];
  const c = document.createElement("canvas");
  c.width = part.px || 256;
  c.height = Math.max(8, Math.min(2048, Math.round((c.width * h * sy) / (w * sx))));
  const x = c.getContext("2d"), font = `800 ${part.font || Math.round(Math.min(c.height * 0.6, 64))}px ${withEmoji("'Plus Jakarta Sans', system-ui")}`;
  const draw = () => {
    x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = fg; x.font = font;
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(text ?? ""), c.width / 2, c.height / 2 + 4, c.width - 20);
  };
  draw();
  const tex = new THREE.CanvasTexture(c);
  emojiReady(font, String(text ?? ""), () => { draw(); tex.needsUpdate = true; });
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: "#FFFFFF", emissiveMap: tex, emissiveIntensity: 0 });
  glow?.(m, { ...part, bright: part.bright || [0, 0.6] });
  const mesh = new THREE.Mesh(sharedGeometry("plane", () => new THREE.PlaneGeometry(1, 1)), m);
  mesh.scale.set(w, h, 1);
  return mesh;
}
// a picture (a .png in the project: src from its root, engine/registry.js SETTINGS) on a board; it glows a little in the evening, like a sign.
// src "engine/…": one of the engine's own (the starter pack's pictures), wherever the engine is.
const pictures = new Map();
// (import.meta.url through a name: Vite would take new URL("../", import.meta.url) for an asset, and find the package's entry)
const HERE = import.meta.url;
const ENGINE_ROOT = new URL("../", HERE);
const pictureURL = (src) => (src.startsWith("engine/") ? new URL(src.slice(7), ENGINE_ROOT) : new URL(src, SETTINGS.root)).href;
function pictureMesh(part, glow) {
  const [w, h] = part.size || [0.5, 0.5];
  if (!pictures.has(part.src)) {
    const tex = new THREE.TextureLoader().load(pictureURL(part.src));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.shared = true;
    pictures.set(part.src, tex);
  }
  const tex = pictures.get(part.src);
  if (part.billboard) {   // always facing the camera, see-through where the picture is (a round stop sign)
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.scale.set(w, h, 1);
    return sprite;
  }
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: "#FFFFFF", emissiveMap: tex, emissiveIntensity: 0 });
  glow?.(m, { ...part, bright: part.bright || [0, 0.6] });
  const mesh = new THREE.Mesh(sharedGeometry("plane", () => new THREE.PlaneGeometry(1, 1)), m);
  mesh.scale.set(w, h, 1);
  return mesh;
}
/**
 * buildParts(g, model, p, { glow, light, scale, markers }) builds an asset of the library in g (0, 0, 0 = where it
 * stands, +z its front). p = its settings (colours by name), scale = bigger or smaller (or [x, y, z]: stretched).
 * light(at, part) makes a "light" part's light (at: in g's numbers; the islands switch theirs with the evening);
 * without it, a plain PointLight. markers: a light part also gets a little bulb to click (the workshop).
 * shared: { name: mesh data } used instead of engine/content/assets/meshes/ (the workshop's copies, before they're saved).
 * character(g, at, rot, { look, act, pose, shirt }): makes a "character" part's someone in g (the islands' npc);
 * without it, there's no one. materials: the scene's own materials ({ id: material }), found before the library's.
 * → per part, what was made (the mesh; for a light, its marker or the light; for someone, them), userData.part = which part
 */
export function buildParts(g, model, p = {}, { glow, light, scale = 1, markers = false, shared, character, materials } = {}) {
  const s = Array.isArray(scale) ? scale : [scale, scale, scale];
  let into = g;
  if (s.some((v) => v !== 1)) { into = new THREE.Group(); into.scale.set(...s); g.add(into); }
  // the groups (made when a part is in one): named, so a motion can find them
  const made = {};
  const groupOf = (name) => {
    const d = name && model.groups?.[name];
    if (!d) return into;
    if (made[name]) return made[name];
    const o = (made[name] = new THREE.Group());
    o.name = name;
    o.userData.group = name;   // (which one: the editor finds them by it)
    o.position.set(...(d.at || [0, 0, 0]));
    if (d.rot) o.rotation.set(D(d.rot[0]), D(d.rot[1]), D(d.rot[2]));
    if (d.scale) o.scale.set(...d.scale);
    groupOf(d.in === name ? null : d.in).add(o);
    return o;
  };
  for (const name of Object.keys(model.groups || {})) groupOf(name);
  return (model.parts || []).map((part, i) => {
    const into = groupOf(part.in);
    if (part.shape === "light") {
      const color = colorOf(model, part, p), at = part.at || [0, 1, 0];
      let made = light?.(at.map((v, k) => v * s[k]), { ...part, color });
      if (!light) { made = new THREE.PointLight(color, part.power ?? 2, part.reach ?? 3.5, part.decay ?? 2); made.position.set(...at); into.add(made); }
      if (made?.isLight && part.name) made.name = part.name;
      if (markers) {
        made = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75 }));
        made.scale.set(...(part.size || [0.08, 0.08, 0.08]));
        made.position.set(...at);
        into.add(made);
      }
      if (made) made.userData.part = i;
      return made;
    }
    if (part.shape === "character") {
      if (!character) return null;
      const v = (k) => valueOf(model, part[k], p), at = part.at || [0, 0, 0];
      const own = part.ownShirt === undefined || v("ownShirt");
      const who = character(into, at, D(part.rot?.[1] || 0), { look: Number(v("look")) || 0, act: v("act") || "idle", pose: v("pose") || "stand", shirt: own && part.shirt ? colorOf(model, part, p, "shirt") : undefined });
      if (who) { if (part.rot) who.rotation.set(D(part.rot[0]), D(part.rot[1]), D(part.rot[2])); who.userData.part = i; }
      return who || null;
    }
    if (part.shape === "text" || part.shape === "picture") {
      const mesh = part.shape === "picture" ? pictureMesh(part, glow) : textMesh(part, valueOf(model, part.text, p), colorOf(model, part, p), colorOf(model, part, p, "fg"), glow, s[0], s[1]);
      mesh.position.set(...(part.at || [0, 0.5, 0]));
      if (part.rot) mesh.rotation.set(D(part.rot[0]), D(part.rot[1]), D(part.rot[2]));
      if (part.name) mesh.name = part.name;
      mesh.userData.part = i;
      into.add(mesh);
      return mesh;
    }
    // made of a material: its colour, unless the part has one of its own (a tint)
    const material = materialOf(model, part, p, materials);
    const color = material && part.color === undefined ? material.color || "#C8B8A0" : colorOf(model, part, p);
    const mesh = partMesh(part, color, glow, part.shape === "mesh" ? meshOf(model, part.mesh, shared) : null, material);
    mesh.userData.part = i;
    into.add(mesh);
    return mesh;
  });
}
