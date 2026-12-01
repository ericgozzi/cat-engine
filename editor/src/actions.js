// What you can do to a scene, each one undoable and saved at once (store.js change()).
import * as THREE from "three";
import { state, change, batch, select, status, clone, open as openFile, tlOf, pickMany } from "./store.js";
import { LIBRARY_BY_ID, paramsOf, SHAPES, resolveScene, partMesh, MESHES, normalizeLook, randomLook, animalOf, CHANNELS, channelOf, playMove, basePose,
  castStart, personSteps, walkGraph, camerasOf, trackFor, CAMERA_FOV, CAMERA_SETTINGS, reframe, handleOf, SKELETONS, curveOf } from "@engine/index.js";
import { M } from "./moves.js";
import { MESH_LIST, MATERIALS, register } from "@engine/registry.js";
import * as api from "./api.js";
import { levelsOf, levelOf, GROUND_LEVEL, roomPoints, roomAround, insidePolygon, polygonArea } from "@engine/scene/data.js";
import { rawGeometry, fitOf } from "@engine/core/mesh.js";
import * as ME from "@engine/workshops/meshedit.js";
import { badgeOf, badgeText } from "@engine/core/badge.js";
import { FILTERS, FILTER_PROPS, newFilter } from "@engine/scene/filters.js";
import { WEATHERS, presetPatch, presetFrom } from "@engine/scene/look.js";
import { starterNodes } from "@engine/core/nodes.js";
import { lightType } from "@engine/scene/lighting.js";
import { EASE_KINDS } from "@engine/scene/keys.js";
import { ownedKind, ownedKinds } from "@engine/core/plugins.js";
import { toolEntry, editorApi } from "./plugins.js";

const layout = (s) => (s.layout ??= []);
/** A name nothing in the layout has yet: "chair2", "chair3"… */
export function freeName(base) {
  const names = new Set((state.scene.layout || []).map((it) => it.name));
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}
const label = (it) => it.name || it.asset;
// what a thing carries that the rest of the scene (or the app) counts on
const carries = (it) => Object.keys({ ...it.spots, ...it.nodes, ...it.places });

/** Put a thing from the library at x, y, z (in the room there, if the scene has rooms). */
export function placeAsset(id, { x, y, z }) {
  const a = LIBRARY_BY_ID[id];
  if (!a) return;
  const item = { asset: id, name: freeName(id), x, z };
  if (y) item.y = y;
  const room = roomAt(x, z);
  if (room) item.room = room;
  let i;
  change(`placed ${a.label}`, (s) => { i = layout(s).push(item) - 1; });
  select({ kind: "item", i });
}
/**
 * Something new where at is ({ x, y, z }, the scene's numbers): what = an asset's id, "@local", "@node", "@spot",
 * "@place" or "@shape:box" (into: the group a new part goes in, or the walking point a new one / a spot comes from).
 */
export function addAt(what, at, into = null) {
  if (what === "@local") addLocal(at);
  else if (what === "@node") addNode([at.x, at.z, at.y], into);
  else if (what === "@spot") addSpot([at.x, at.z, at.y], into);
  else if (what === "@place") addPlace(at);
  else if (what?.startsWith("@shape:")) addPart(what.slice(7), at, into);
  else if (what) placeAsset(what, at);
}
export function roomAt(x, z) {
  for (const [id, r] of Object.entries(state.scene.rooms || {})) {
    if (r.points) { if (insidePolygon(r.points, x, z)) return id; continue; }   // (a room of any shape)
    const [rx, rz, w, d] = r.rect;
    if (x >= rx && x <= rx + w && z >= rz && z <= rz + d) return id;
  }
  return null;
}
/** Moved with the gizmo: its numbers (a setting at 0 is left out). */
// :building: a thing's spots keep their height in the scene's numbers (data.js spot()): lifted (or put on another
// floor), the thing takes them along, by as much (its places and walking points go with it by themselves)
function liftSpots(it, dy) {
  if (!dy || !it.spots) return;
  for (const sp of Object.values(it.spots)) { const y = Math.round(((sp.y || 0) + dy) * 1000) / 1000; if (Math.abs(y) > 0.005) sp.y = y; else delete sp.y; }
}
export function moveItem(i, { x, y, z, turn }) {
  change(`moved ${label(state.scene.layout[i])}`, (s) => {
    const it = s.layout[i];
    it.x = x; it.z = z;
    liftSpots(it, (y || 0) - (it.y || 0));
    if (y) it.y = y; else delete it.y;
    if (turn) it.turn = turn; else delete it.turn;
  });
}
/** Change some of a thing's settings: { name, room, x, y, z, turn, asset } (undefined / "" / 0 for y, turn: left out). */
export function setItem(i, patch, what) {
  change(what || `changed ${label(state.scene.layout[i])}`, (s) => {
    const it = s.layout[i];
    if ("y" in patch) liftSpots(it, (Number(patch.y) || 0) - (it.y || 0));
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === "" || ((k === "y" || k === "turn") && !v)) delete it[k];
      else it[k] = v;
    }
  });
}
/** One of its asset's settings (colours, size…); back to the default = left out. */
export function setParam(i, key, value) {
  const it = state.scene.layout[i], a = LIBRARY_BY_ID[it.asset];
  const def = a ? paramsOf(a, {})[key] : undefined;
  change(`${label(it)}: ${key}`, (s) => {
    const t = s.layout[i];
    const p = { ...t.p };
    if (value === def || value === undefined) delete p[key]; else p[key] = value;
    if (Object.keys(p).length) t.p = p; else delete t.p;
  });
}
export function copyItem(i) {
  const it = clone(state.scene.layout[i]);
  if (carries(it).length) return status(`${label(it)} carries ${carries(it).join(", ")}: copy something else`, false);
  it.name = freeName(it.asset);
  it.x = Math.round((it.x + 0.5) * 100) / 100;
  let j;
  change(`copied ${label(state.scene.layout[i])}`, (s) => { j = layout(s).push(it) - 1; });
  select({ kind: "item", i: j });
}
export function removeItem(i) {
  const it = state.scene.layout[i];
  const c = carries(it);
  if (c.length) return status(`${label(it)} carries ${c.join(", ")} (people and the app count on them): move it instead`, false);
  select(null);
  change(`deleted ${label(it)}`, (s) => { s.layout.splice(i, 1); });
}
// ── The scene's own parts (its scenery, made of shapes: like an asset's) ──
const partLabel = (p, i) => p?.name || `${p?.shape || "part"} ${i + 1}`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const zero = (v) => !v || v.every((x) => !x);
/** Moved, turned or sized with the gizmo: { at, rot, size } (only what changed is written). */
export function movePart(i, { at, rot, size }) {
  const p = state.scene.parts[i];
  change(`moved ${partLabel(p, i)}`, (s) => {
    const t = s.parts[i];
    if (at && !same(at, t.at)) t.at = at;
    if (rot && !same(rot, t.rot ?? [0, 0, 0])) { if (zero(rot)) delete t.rot; else t.rot = rot; }
    if (size && !same(size, t.size ?? [0.3, 0.3, 0.3])) t.size = size;
  });
}
/** Some of a part's settings ({ color, finish, name, text, at, size, rot… }; undefined / "" = taken out). */
export function setPart(i, patch, what) {
  change(what || `changed ${partLabel(state.scene.parts[i], i)}`, (s) => {
    const t = s.parts[i], was = t.name;
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete t[k]; else t[k] = v; }
    // a new name: what moves it follows (unless other parts still have the old one)
    if ("name" in patch && was && t.name && was !== t.name && !s.parts.some((p) => p.name === was)) renameTarget(s, was, t.name);
  });
}
export function copyPart(i) {
  const p = clone(state.scene.parts[i]);
  delete p.name;   // (a name is for code and motions to find one thing)
  if (p.at) p.at = [Math.round((p.at[0] + 0.3) * 1000) / 1000, p.at[1], p.at[2]];
  let j;
  change(`copied ${partLabel(state.scene.parts[i], i)}`, (s) => { j = s.parts.push(p) - 1; });
  select({ kind: "part", i: j });
}
const moving = (name) => !!name && [...(state.scene.motions || []), ...Object.values(state.scene.animations || {}).flatMap((a) => [...(a.motions || []), ...(a.tracks || []).map((tr) => ({ what: tr.target }))])]
  .some((m) => [].concat(m.what).includes(name));
export function removePart(i) {
  const p = state.scene.parts[i];
  if (moving(p.name)) return status(`${p.name} moves (a motion uses it): take the motion out first`, false);
  select(null);
  change(`deleted ${partLabel(p, i)}`, (s) => { s.parts.splice(i, 1); gcMeshes(s); });
}
/** The shapes a new part can be (engine/core/parts.js SHAPES; someone is a local instead). */
export const NEW_SHAPES = SHAPES.filter((x) => x.id !== "character");
/** The meshes a new part can be (a shape of its own: turned, cut-out, a model, clay; engine/workshops/meshedit.js). */
export const NEW_MESHES = ME.MESH_SHAPES;
/** A new part (a shape from NEW_SHAPES or NEW_MESHES) standing at x, y, z of the scene; in a group: it goes in it, staying there. */
export function addPart(shapeId, { x, y, z }, into = null) {
  const plain = NEW_SHAPES.find((x) => x.id === shapeId), meshShape = !plain && NEW_MESHES.find((x) => x.id === shapeId);
  const sharedOne = !plain && !meshShape && shapeId.startsWith("@") && MESHES[shapeId.slice(1)];
  const shape = plain || meshShape || (sharedOne && { label: sharedOne.label || shapeId.slice(1) });
  if (!shape) return;
  // a mesh: a new one of its own (or a shared one), the part as big as the mesh is
  const md = meshShape ? meshShape.mesh() : null;
  const p = plain ? clone(shape.part) : { shape: "mesh", size: fitData(md || sharedOne, false).e.map((v) => Math.max(0.005, r3(v))), color: "#C8B8A0" };
  if (sharedOne) p.mesh = shapeId;
  const h = p.shape === "light" ? 0.5 : (p.size?.[1] ?? 0.3) / 2;   // (it stands on what was clicked; a light floats a little)
  if (into) {
    p.at = new THREE.Vector3(x, y + h, z).applyMatrix4(groupMatrix(state.scene, into).invert()).toArray().map(r3);
    p.in = into;
  } else p.at = [r3(x), r3(y + h), r3(z)];
  let j;
  change(`a new ${shape.label.toLowerCase()}`, (s) => {
    if (md) { p.mesh = newMeshName(s, shape.id); (s.meshes ??= {})[p.mesh] = md; }
    j = (s.parts ??= []).push(p) - 1;
  });
  select({ kind: "part", i: j });
}

// ── Meshes: a mesh part's shape is one of the file's meshes (meshes: { name: … }; copies of the part share it) or a
// shared one (mesh: "@leaf", engine/content/assets/meshes/: not changed here) ──
export const MESH_KINDS = { lathe: ":spline: Turned", extrude: ":heart: Cut-out", poly: ":cuboid: Points and faces" };
const fitData = (m, flip) => { const g = rawGeometry(m, flip), f = fitOf(g); g.dispose(); return f; };
/** The mesh data of a mesh part (its file's, or a shared one), or null. */
export const meshOfPart = (s, p) => (p?.shape !== "mesh" || typeof p.mesh !== "string" ? null : p.mesh.startsWith("@") ? MESHES[p.mesh.slice(1)] || null : s.meshes?.[p.mesh] || null);
export const meshUsers = (s, name) => (s.parts || []).filter((p) => p.shape === "mesh" && p.mesh === name).length;
function newMeshName(s, base) { let n = 1; while (s.meshes?.[`${base}${n}`]) n++; return `${base}${n}`; }
// a mesh no part uses any more goes
function gcMeshes(s) {
  if (!s.meshes) return;
  const used = new Set((s.parts || []).map((p) => p.mesh));
  for (const k of Object.keys(s.meshes)) if (!used.has(k)) delete s.meshes[k];
  if (!Object.keys(s.meshes).length) delete s.meshes;
}
// a part's mesh changed from fit a to fit b (its box: { c, e }): it keeps how much it's stretched and where its shape
// is, so it doesn't jump (it grows on the side that grew)
function refit(part, a, b) {
  const k = [0, 1, 2].map((i) => (part.size?.[i] ?? 0.3) / Math.max(a.e[i], 1e-4));
  part.size = [0, 1, 2].map((i) => Math.max(0.001, r3(k[i] * Math.max(b.e[i], 1e-4))));
  const dv = new THREE.Vector3(...[0, 1, 2].map((i) => (b.c[i] - a.c[i]) * k[i]));
  if (part.rot) dv.applyEuler(new THREE.Euler(...part.rot.map((d) => d * DEG)));
  part.at = atOf(part).map((v, i) => r3(v + dv.getComponent(i)));
}
/** A mesh's new shape: every part that is it keeps its stretch. */
export function setMesh(name, md, what) {
  change(what, (s) => {
    const before = s.meshes[name];
    for (const p of s.parts || []) if (p.shape === "mesh" && p.mesh === name) refit(p, fitData(before, !!p.flip), fitData(md, !!p.flip));
    s.meshes[name] = md;
  });
}
/** Some of a mesh's settings: sides, depth, bevel (numbers), curve, flat, double (on / off). */
export function setMeshProp(name, k, v) {
  const md = { ...state.scene.meshes[name] };
  if (v === false || v === undefined) delete md[k]; else md[k] = v;
  setMesh(name, md, `${k} of ${name}`);
}
/** A copy of its mesh just for this part (a copy of a copy, or a shared one: changed here only). */
export function ownMesh(i) {
  const p = state.scene.parts[i], md = meshOfPart(state.scene, p);
  if (!md) return;
  change(`part ${i + 1} has its own mesh`, (s) => {
    const { id, emoji, badge, label, ...shape } = clone(md);
    const name = newMeshName(s, p.mesh.startsWith("@") ? p.mesh.slice(1) : p.mesh.replace(/\d+$/, ""));
    (s.meshes ??= {})[name] = shape;
    s.parts[i].mesh = name;
  });
}
/** A box, a ball… → a mesh part of the same shape, as points and faces to model. */
export function toMeshPart(i) {
  const part = state.scene.parts[i];
  if (!part || ["mesh", "light", "text", "picture", "character"].includes(part.shape)) return;
  const made = partMesh({ ...part, round: 0 }, "#FFFFFF");   // (a box: a clean cube, 6 faces)
  const g = made.geometry.clone().scale(made.scale.x, made.scale.y, made.scale.z);
  if (!made.geometry.userData.shared) made.geometry.dispose();
  const md = ME.toData(ME.fromGeometry(g));
  g.dispose();
  change(`part ${i + 1} is a mesh now`, (s) => {
    const { shape, round, top, sides, thick, ...rest } = s.parts[i];
    const name = newMeshName(s, shape);
    const next = { shape: "mesh", mesh: name, ...rest };
    refit(next, { c: [0, 0, 0], e: [...(part.size || [0.3, 0.3, 0.3])] }, fitData(md, false));
    (s.meshes ??= {})[name] = md;
    s.parts[i] = next;
  });
}

// a name as an id: "Big leaf" → "bigLeaf"
const idOf = (label, or) => label.normalize("NFD").replace(/[^\w\s]/g, "").trim().replace(/\s+(\w)/g, (_, c) => c.toUpperCase()).replace(/^\w/, (c) => c.toLowerCase()).replace(/^[^a-z]+/, "").slice(0, 30) || or;
/** The shared meshes (engine/content/assets/meshes/): a new part can be one ("@leaf"). */
export const sharedMeshes = () => MESH_LIST.map((m) => ({ id: `@${m.id}`, badge: badgeOf(m) || { icon: "shapes" }, label: m.label || m.id }));
/**
 * Its mesh → a shared one (a file of its own in the meshes folder): every asset can have it, and the parts here use it
 * from there. (Undo puts the parts back on their own mesh; the shared file stays.)
 */
export async function shareMesh(i, label) {
  const p = state.scene.parts[i], md = meshOfPart(state.scene, p);
  if (!md || p.mesh.startsWith("@")) return;
  const id = idOf(label, "mesh");
  if (MESHES[id]) return status(`There's already a shared mesh called ${id}`, false);
  try {
    const { file } = await api.newItem("mesh", id, undefined, label);
    const props = {};
    for (const k of new Set(["kind", "verts", "faces", ...Object.keys(md)])) props[k] = md[k] ?? null;
    await api.save(file, props);
  } catch (e) { return status(`Couldn't share it: ${e.message}`, false); }
  register({ meshes: [{ id, label, ...clone(md) }] });
  const was = p.mesh;
  change(`shared its mesh: meshes/${id}.json`, (s) => { for (const q of s.parts) if (q.mesh === was) q.mesh = `@${id}`; gcMeshes(s); });
}
/**
 * :download: A model from another program (Blender…): .glb / .gltf (one file) or .obj; a part per colour, as tall as you say,
 * standing in the middle.
 */
export async function importModel(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  let root;
  try {
    if (ext === "obj") {
      const { OBJLoader } = await import("three/addons/loaders/OBJLoader.js");
      root = new OBJLoader().parse(await file.text());
    } else if (ext === "glb" || ext === "gltf") {
      const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
      root = (await new GLTFLoader().parseAsync(ext === "glb" ? await file.arrayBuffer() : await file.text(), "")).scene;
    } else return status("Only .glb, .gltf (in one file) and .obj", false);
  } catch (e) { return status(`Couldn't read ${file.name}: ${e.message}`, false); }
  root.updateMatrixWorld(true);
  const groups = new Map();   // colour → its pieces
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes.position) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const hex = m?.color ? `#${m.color.getHexString().toUpperCase()}` : "#C8B8A0";
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    let piece = ME.fromGeometry(g);
    g.dispose();
    if (o.matrixWorld.determinant() < 0) piece = ME.flip(piece);   // (mirrored in the file: inside out otherwise)
    (groups.get(hex) || groups.set(hex, []).get(hex)).push(piece);
  });
  if (!groups.size) return status(`There's no mesh in ${file.name}`, false);
  const join = (list) => list.reduce((a, b) => { const o = a.v.length; return { v: [...a.v, ...b.v], f: [...a.f, ...b.f.map((f) => f.map((i) => i + o))] }; }, { v: [], f: [] });
  const all = [...groups.values()].map(join), faces = all.reduce((n, p) => n + p.f.length, 0);
  if (faces > 20000) return status(`It has ${faces} faces: too many (keep it under 20000: Decimate it in Blender first)`, false);
  if (faces > 5000 && !confirm(`It has ${faces} faces: that's a lot for the house (and for its file). Import it anyway?`)) return;
  const bb = new THREE.Box3();
  for (const p of all) for (const v of p.v) bb.expandByPoint(new THREE.Vector3(...v));
  const h = bb.max.y - bb.min.y || 1, as = h >= 0.03 && h <= 3 ? Math.round(h * 100) : 50;
  const cm = Number(prompt(`How tall should it be, in cm? (${file.name} says ${Math.round(h * 1000) / 10})`, as));
  if (!(cm > 0)) return;
  const k = cm / 100 / h, c = bb.getCenter(new THREE.Vector3()), base = idOf(file.name.replace(/\.\w+$/, ""), "model").slice(0, 20);
  let last;
  change(`imported ${file.name} (${groups.size} part${groups.size > 1 ? "s" : ""}, ${faces} faces)`, (s) => {
    [...groups.keys()].forEach((hex, n) => {
      const p = all[n];
      p.v = p.v.map(([x, y, z]) => [(x - c.x) * k, (y - bb.min.y) * k, (z - c.z) * k]);
      const md = ME.toData(p), fit = fitData(md, false), name = newMeshName(s, base);
      (s.meshes ??= {})[name] = md;
      last = (s.parts ??= []).push({ shape: "mesh", mesh: name, size: fit.e.map((v) => Math.max(0.001, r3(v))), at: fit.c.map(r3), color: hex }) - 1;
    });
  });
  select({ kind: "part", i: last });
}

// :pencil: editing a mesh's shape (state.mesh: which part, points / edges / faces / sculpting, what's picked: point and
// face numbers, edges as "a_b", symmetry, X-ray, the brush)
const editing = () => {
  const p = state.scene?.parts?.[state.mesh?.part];
  return p?.shape === "mesh" && state.scene.meshes?.[p.mesh] ? { name: p.mesh, md: state.scene.meshes[p.mesh] } : null;
};
const ekey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
// the points of what's picked
function pickedPoints(P, m = state.mesh) {
  if (m.emode === "point") return m.sel;
  if (m.emode === "edge") return [...new Set(m.sel.flatMap((k) => k.split("_").map(Number)))];
  if (m.emode === "face") return [...new Set(m.sel.flatMap((fi) => P.f[fi] || []))];
  return [];
}
/** Edit the picked part's shape (on), or stop (off). A shared mesh, or one that isn't, can't. */
export function editMesh(on = !state.mesh) {
  const i = state.sel?.kind === "part" ? state.sel.i : null, p = state.scene?.parts?.[i];
  if (!on || i === null) { state.mesh = null; return; }
  if (p?.shape !== "mesh") return status("Only a mesh's shape can be edited: :hammer: Turn into a mesh first", false);
  if (p.mesh?.startsWith("@")) return status("A shared mesh: ⧉ Its own mesh first, to change it here", false);
  const was = state.mesh || {};
  state.mesh = { part: i, emode: was.emode || "point", sel: [], sym: was.sym ?? true, xray: !!was.xray, brush: was.brush || "pull", radius: was.radius || 0.05, strength: was.strength || 0.5,
    soft: !!was.soft, softRadius: was.softRadius || 0.1 };
}
/** Points, edges, faces or sculpting: what's picked stays picked, as the new kind of thing (faces → their points…). */
export function setEmode(emode) {
  const e = editing();
  if (!e || e.md.kind !== "poly" || state.mesh.emode === emode) return;
  const P = ME.fromData(e.md), pts = new Set(pickedPoints(P));
  state.mesh.sel = emode === "point" ? [...pts]
    : emode === "edge" ? ME.edges(P).filter(([a, b]) => pts.has(a) && pts.has(b)).map(([a, b]) => ekey(a, b))
    : emode === "face" ? P.f.map((f, i) => (f.every((x) => pts.has(x)) ? i : -1)).filter((i) => i >= 0) : [];
  state.mesh.emode = emode;
}
/** A click picked these (with Shift: added, or taken off if they were picked); box: Ctrl-drag (Shift: added). */
export function meshPick(ids, add, box = false) {
  if (!state.mesh) return;
  if (!add) { state.mesh.sel = ids; return; }
  if (box) { state.mesh.sel = [...new Set([...state.mesh.sel, ...ids])]; return; }
  const sel = new Set(state.mesh.sel), off = ids.length && sel.has(ids[0]);
  for (const x of ids) if (off) sel.delete(x); else sel.add(x);
  state.mesh.sel = [...sel];
}
// the poly's new points and faces saved (points no face uses go: what's picked follows the renumbering)
function commitPoly(P, what, sel = state.mesh.sel) {
  const e = editing(), C = ME.compact(P), at = (i) => C.map.get(i), emode = state.mesh.emode;
  state.mesh.sel = emode === "point" ? sel.map(at).filter((i) => i !== undefined)
    : emode === "edge" ? sel.map((k) => k.split("_").map(Number).map(at)).filter(([a, b]) => a !== undefined && b !== undefined).map(([a, b]) => ekey(a, b)) : sel;
  setMesh(e.name, ME.toData(C, e.md), what);
}
/** The gizmo (or a brush) moved points: the poly's points now. */
export function meshMoved(points, what) {
  const e = editing(), m = state.mesh;
  if (e) commitPoly({ v: points, f: ME.fromData(e.md).f }, what || `moved ${m.sel.length} ${m.emode}${m.sel.length > 1 ? "s" : ""}`);
}
/** The tools: extrude, inset (faces), merge (points), delete, subdivide, smooth, flip, loopcut (an edge), all, bake (an outline → points and faces). */
export function meshOp(op) {
  const e = editing();
  if (!e) return;
  if (op === "bake") { if (e.md.kind !== "poly") setMesh(e.name, ME.toData(ME.bake(e.md), e.md), "baked into points and faces"); return; }
  if (e.md.kind !== "poly") return;
  const P = ME.fromData(e.md), m = state.mesh, faces = m.emode === "face" ? m.sel : [], nf = P.f.length;
  const need = (ok, what) => { if (!ok) status(what, false); return ok; };
  if (op === "all") {
    const every = m.emode === "point" ? [...P.v.keys()] : m.emode === "edge" ? ME.edges(P).map(([a, b]) => ekey(a, b)) : m.emode === "face" ? [...P.f.keys()] : [];
    m.sel = m.sel.length === every.length ? [] : every;
    return;
  }
  if (op === "extrude") {
    if (!need(faces.length, "Extrude: pick faces first (3)")) return;
    const len = faces.flatMap((fi) => P.f[fi].map((a, k) => Math.hypot(...[0, 1, 2].map((c) => P.v[a][c] - P.v[P.f[fi][(k + 1) % P.f[fi].length]][c]))));
    const r = ME.extrude(P, faces, (len.reduce((a, b) => a + b, 0) / len.length) * 0.5);
    return commitPoly(r.P, `extruded ${faces.length} faces`, r.faces);
  }
  if (op === "inset") {
    if (!need(faces.length, "Inset: pick faces first (3)")) return;
    const r = ME.inset(P, faces, 0.25);
    return commitPoly(r.P, `inset ${faces.length} faces`, r.faces);
  }
  if (op === "merge") {
    const pts = m.emode === "point" || m.emode === "edge" ? pickedPoints(P) : [];
    if (!need(pts.length >= 2, "Merge: pick two points or more (1), or edges (2)")) return;
    // symmetry: several on each side → each side to its own point (a point and its twin: they meet in the middle)
    const right = pts.filter((i) => P.v[i][0] > 1e-3), left = pts.filter((i) => P.v[i][0] < -1e-3);
    let Q = P;
    const kept = [];
    for (const g of m.sym && right.length > 1 && left.length > 1 ? [right, left] : [pts]) { const r = ME.merge(Q, g); Q = r.P; kept.push(r.point); }
    return commitPoly(Q, `merged ${pts.length} points`, m.emode === "point" ? kept : []);
  }
  if (op === "subdivide" || op === "smooth") {
    if (!need(nf + (op === "smooth" || !faces.length ? nf : faces.length) * 3 <= 20000, "That would be too many faces (over 20000)")) return;
    const r = ME.subdivide(P, op === "smooth" ? null : faces, { smooth: op === "smooth" });
    return commitPoly(r.P, op === "smooth" ? "smoothed (subdivided)" : `subdivided ${faces.length || "all"} faces`, m.emode === "face" && faces.length && op === "subdivide" ? r.faces : []);
  }
  if (op === "flip") return commitPoly(ME.flip(P, faces), `turned ${faces.length || "all"} faces inside out`);
  if (op === "loopcut") {   // (Ctrl R: through the picked edge, or the two picked points' edge)
    const pts = m.emode === "point" ? m.sel : [];
    const e = m.emode === "edge" ? m.sel[0]?.split("_").map(Number) : pts.length === 2 ? pts : null;
    if (!need(e, "Loop cut: pick an edge first (2)")) return;
    const r = ME.loopCut(P, e[0], e[1]);
    if (!need(r.edges.length, "Loop cut: that edge isn't between four-sided faces")) return;
    if (m.emode !== "edge") m.emode = "edge";
    return commitPoly(r.P, `a loop cut (${r.edges.length} new edges)`, r.edges);
  }
  if (op === "delete") {
    if (!need(m.sel.length, "Delete: pick something first")) return;
    const Q = m.emode === "point" ? ME.deletePoints(P, m.sel) : m.emode === "edge" ? ME.deleteEdges(P, m.sel.map((k) => k.split("_").map(Number))) : ME.deleteFaces(P, m.sel);
    if (!need(Q.f.length, "That would delete all of it (delete the part instead)")) return;
    return commitPoly(Q, `deleted ${m.emode}s`, []);
  }
}

// ── Groups: parts with in: "g1" sit in groups.g1 ({ at, rot (degrees), scale, in: the group it's in }) and move with it ──
const DEG = Math.PI / 180;
const matrixOf = (at, rot, scale) => new THREE.Matrix4().compose(new THREE.Vector3(...(at || [0, 0, 0])),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]).map((d) => d * DEG))), new THREE.Vector3(...(scale || [1, 1, 1])));
/** Where a group puts what's in it, in the scene's numbers (its own placing, and its groups' up the line). */
export function groupMatrix(s, name) {
  const m = new THREE.Matrix4();
  for (let n = name, k = 0; n && s.groups?.[n] && k < 50; n = s.groups[n].in, k++) m.premultiply(matrixOf(s.groups[n].at, s.groups[n].rot, s.groups[n].scale));
  return m;
}
// (a part with no at: where buildParts puts it)
const atOf = (p) => p.at || (p.shape === "light" ? [0, 1, 0] : p.shape === "text" || p.shape === "picture" ? [0, 0.5, 0] : [0, 0, 0]);
const r1 = (v) => { const r = Math.round(v * 10) / 10; return Object.is(r, -0) ? 0 : r; };
// a matrix → { at, rot, scale } (rounded; no turn, a scale of 1: undefined)
function placingOf(m) {
  const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  m.decompose(pos, q, sc);
  const e = new THREE.Euler().setFromQuaternion(q);
  const rot = [e.x, e.y, e.z].map((v) => r1(v / DEG)), scale = sc.toArray().map(r3);
  return { at: pos.toArray().map(r3), rot: rot.every((v) => !v) ? undefined : rot, scale: scale.every((v) => Math.abs(v - 1) < 1e-3) ? undefined : scale };
}
const put = (o, k, v) => { if (v === undefined) delete o[k]; else o[k] = v; };
// something (a part: its size takes the scale; a group: its scale) from its group into another, staying where it is
function rehome(s, thing, to, { sized }) {
  const from = groupMatrix(s, thing.in), into = groupMatrix(s, to).invert();
  const pl = placingOf(into.multiply(from).multiply(matrixOf(sized ? atOf(thing) : thing.at, thing.rot, sized ? null : thing.scale)));
  thing.at = pl.at;
  put(thing, "rot", pl.rot);
  if (!sized) put(thing, "scale", pl.scale);
  else if (thing.size && pl.scale) thing.size = thing.size.map((v, k) => r3(v * pl.scale[k]));
  put(thing, "in", to || undefined);
}
// names a group can't have: the other groups', the parts' and the locals' (motions find them by it)
const takenNames = (s) => new Set([...Object.keys(s.groups || {}), ...(s.parts || []).map((p) => p.name), ...(s.locals || []).map((l) => l.name)].filter(Boolean));
/** A name nothing has yet: g1, g2… */
export function freeGroupName(s = state.scene) {
  const taken = takenNames(s);
  let n = 1;
  while (taken.has(`g${n}`)) n++;
  return `g${n}`;
}
// a group and the groups in it, however deep
function family(s, name) {
  const out = [name];
  for (let k = 0; k < out.length; k++) for (const [g, d] of Object.entries(s.groups || {})) if (d.in === out[k] && !out.includes(g)) out.push(g);
  return out;
}
/** A part into a group (or out of them all: to = null), staying where it is. */
export function setPartGroup(i, to) {
  const l = partLabel(state.scene.parts[i], i);
  change(to ? `put ${l} in ${to}` : `took ${l} out of its group`, (s) => rehome(s, s.parts[i], to || null, { sized: true }));
}
/** A new group where the part is, the part in it (a wheel, a flame: then put more in it, or make it move). */
export function groupPart(i) {
  const name = freeGroupName();
  change(`made group ${name}`, (s) => {
    const p = s.parts[i];
    (s.groups ??= {})[name] = p.in ? { at: [...atOf(p)], in: p.in } : { at: [...atOf(p)] };
    p.at = [0, 0, 0];
    p.in = name;
  });
  select({ kind: "group", name });
}
/** An empty group, in the middle of the scene (pick it, then pick a shape: it goes in it). */
export function addGroup() {
  const name = freeGroupName();
  change(`made group ${name}`, (s) => { (s.groups ??= {})[name] = { at: [0, 0, 0] }; });
  select({ kind: "group", name });
}
/** Moved, turned or sized with the gizmo: { at, rot, scale }. */
export function moveGroup(name, { at, rot, scale }) {
  change(`moved ${name}`, (s) => {
    const g = s.groups[name];
    g.at = at;
    put(g, "rot", rot && rot.some((v) => v) ? rot : undefined);
    put(g, "scale", scale && scale.some((v) => Math.abs(v - 1) > 1e-3) ? scale : undefined);
  });
}
/** Some of its settings ({ at, rot, scale }; undefined / "" / null = taken out). */
export function setGroup(name, patch, what = `changed ${name}`) {
  change(what, (s) => { const g = s.groups[name]; for (const [k, v] of Object.entries(patch)) put(g, k, v === "" || v === null ? undefined : v); });
}
/** Into another group (or none), staying where it is: never into itself or a group inside it. */
export function setGroupParent(name, to) {
  if (to && family(state.scene, name).includes(to)) return status(`${to} is in ${name}: it can't hold it`, false);
  change(to ? `put ${name} in ${to}` : `took ${name} out of its group`, (s) => rehome(s, s.groups[name], to || null, { sized: false }));
}
/** What moves a thing by its name (motions, timeline tracks, an asset's animations) follows it to its new name. */
function renameTarget(s, name, to) {
  const re = (m) => { m.what = Array.isArray(m.what) ? m.what.map((w) => (w === name ? to : w)) : m.what === name ? to : m.what; };
  for (const m of s.motions || []) re(m);
  for (const tr of s.timeline?.tracks || []) if (tr.target === name) tr.target = to;
  for (const a of Object.values(s.animations || {})) {
    for (const m of a.motions || []) re(m);
    for (const tr of a.tracks || []) if (tr.target === name) tr.target = to;
  }
}
/** A new name: what's in it, and the motions that move it, follow. */
export function renameGroup(name, to) {
  if (to === name) return;
  if (!/^[A-Za-z][\w-]*$/.test(to) || takenNames(state.scene).has(to)) return status(`"${to}": a group's name is letters and numbers, and one nothing else has`, false);
  change(`renamed ${name} to ${to}`, (s) => {
    s.groups = Object.fromEntries(Object.entries(s.groups).map(([k, v]) => [k === name ? to : k, v]));
    for (const g of Object.values(s.groups)) if (g.in === name) g.in = to;
    for (const p of s.parts || []) if (p.in === name) p.in = to;
    renameTarget(s, name, to);
  });
  select({ kind: "group", name: to });
}
/** What's in it goes into the group it was in (or none), staying where it is; the group goes. */
export function ungroup(name) {
  if (moving(name)) return status(`${name} moves (a motion uses it): take the motion out first`, false);
  select(null);
  change(`ungrouped ${name}`, (s) => {
    const up = s.groups[name].in || null;
    for (const p of s.parts || []) if (p.in === name) rehome(s, p, up, { sized: true });
    for (const g of Object.values(s.groups)) if (g.in === name) rehome(s, g, up, { sized: false });
    delete s.groups[name];
    if (!Object.keys(s.groups).length) delete s.groups;
  });
}
/** The group, the groups in it, and all their parts. */
export function removeGroup(name) {
  const s0 = state.scene, fam = family(s0, name);
  const used = [...fam, ...(s0.parts || []).filter((p) => fam.includes(p.in)).map((p) => p.name)].filter(moving);
  if (used.length) return status(`${used.join(", ")}: a motion moves ${used.length > 1 ? "them" : "it"}, take the motion out first`, false);
  select(null);
  change(`deleted ${name} and what's in it`, (s) => {
    s.parts = (s.parts || []).filter((p) => !fam.includes(p.in));
    gcMeshes(s);
    if (!s.parts.length) delete s.parts;
    for (const g of fam) delete s.groups[g];
    if (!Object.keys(s.groups).length) delete s.groups;
  });
}
/** A copy of it, the groups in it and their parts, a little to the side (new names; the parts' own names are left out). */
export function copyGroup(name) {
  const fam = family(state.scene, name), names = {};
  const probe = { groups: { ...state.scene.groups }, parts: state.scene.parts, locals: state.scene.locals };
  for (const g of fam) { names[g] = freeGroupName(probe); probe.groups[names[g]] = {}; }
  change(`copied ${name}`, (s) => {
    for (const g of fam) {
      const d = clone(s.groups[g]);
      if (g === name) d.at = [r3((d.at?.[0] || 0) + 0.3), d.at?.[1] || 0, d.at?.[2] || 0];
      else d.in = names[d.in];
      s.groups[names[g]] = d;
    }
    for (const p of [...(s.parts || [])]) if (fam.includes(p.in)) { const c = clone(p); delete c.name; c.in = names[p.in]; s.parts.push(c); }
  });
  select({ kind: "group", name: names[name] });
}

// ── Its locals (the people who live there) ──
const localLabel = (l, i) => l?.name || `local ${i + 1}`;
/** Moved or turned with the gizmo. */
export function moveLocal(i, { x, y, z, turn }) {
  change(`moved ${localLabel(state.scene.locals[i], i)}`, (s) => {
    const l = s.locals[i];
    l.at = y ? [x, z, y] : [x, z];
    if (turn) l.turn = turn; else delete l.turn;
  });
}
export function setLocal(i, patch, what) {
  change(what || `changed ${localLabel(state.scene.locals[i], i)}`, (s) => {
    const l = s.locals[i];
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "" || v === null || (Array.isArray(v) && !v.length)) delete l[k]; else l[k] = v; }
  });
}
export function addLocal({ x, z }) {
  let j;
  change("a new local", (s) => { j = (s.locals ??= []).push({ look: Math.floor(Math.random() * 90), at: [x, z], turn: 0.785 }) - 1; });
  select({ kind: "local", i: j });
}
export function copyLocal(i) {
  const l = clone(state.scene.locals[i]);
  delete l.name; delete l.steps;   // (a copy stands; its own route is the original's)
  l.at = [Math.round((l.at[0] + 0.5) * 1000) / 1000, ...l.at.slice(1)];
  if (typeof l.look === "number") l.look += 1;   // (someone else: another made-up look)
  let j;
  change(`copied ${localLabel(state.scene.locals[i], i)}`, (s) => { j = s.locals.push(l) - 1; });
  select({ kind: "local", i: j });
}
export function removeLocal(i) {
  select(null);
  change(`deleted ${localLabel(state.scene.locals[i], i)}`, (s) => { s.locals.splice(i, 1); });
}

// ── Places and spots: on a placed thing (in its own numbers, so they move with it) or the scene's own ──
/** Who has it: { item: index | null } (null: the scene's own), or undefined if nobody. */
export function ownerOf(kind, name) {
  const key = kind === "place" ? "places" : "spots";
  const i = (state.scene.layout || []).findIndex((it) => it[key]?.[name] !== undefined);
  if (i >= 0) return { item: i };
  const own = kind === "place" ? state.scene.places?.[name] : state.scene.spots?.[name];
  return own !== undefined ? { item: null } : undefined;
}
// scene numbers → a placed thing's own (the reverse of engine/scene/data.js placer)
function toItem(it, x, y, z, turn) {
  const t = it.turn || 0, c = Math.cos(t), s = Math.sin(t), dx = x - it.x, dz = z - it.z;
  return { x: r3(dx * c - dz * s), y: r3(y - (it.y || 0)), z: r3(dx * s + dz * c), turn: r3(turn - t) };
}
const r3 = (v) => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? 0 : r; };
// a place's value with new numbers, in the form it had ([x, z], [x, y, z] or { at, turn, … })
// (its height not said: as it was, not the ground floor)
const oldHeight = (v) => { const a = Array.isArray(v) ? v : v?.at; return a?.length === 3 ? a[1] : 0; };
function placeValue(old, { x, y, z, turn }) {
  if (y === undefined) y = oldHeight(old);
  if (Array.isArray(old)) return old.length === 2 && !y ? [x, z] : [x, y, z];
  const v = { ...old, at: old?.at?.length === 2 && !y ? [x, z] : [x, y, z] };
  if (turn) v.turn = turn; else delete v.turn;
  return v;
}
/** Moved with the gizmo: where it is in the scene's numbers { x, y, z, turn }. */
export function movePlace(name, at) {
  const o = ownerOf("place", name);
  if (!o) return;
  change(`moved place ${name}`, (s) => {
    if (o.item === null) s.places[name] = placeValue(s.places[name], at);
    else { const it = s.layout[o.item]; it.places[name] = placeValue(it.places[name], toItem(it, at.x, at.y, at.z, at.turn)); }
  });
}
export function moveSpot(name, at) {
  const o = ownerOf("spot", name);
  if (!o) return;
  change(`moved spot ${name}`, (s) => writeSpot(s, o, name, at));
}
// a spot at { x, y, z, turn } (the scene's numbers; turn undefined: the way it faces stays)
function writeSpot(s, o, name, { x, y, z, turn }) {
  const it = o.item === null ? null : s.layout[o.item], sp = it ? it.spots[name] : s.spots[name];
  const l = it ? toItem(it, x, 0, z, turn ?? 0) : { x: r3(x), z: r3(z), turn: turn === undefined ? 0 : r3(turn) };
  sp.at = [l.x, l.z];
  if (turn !== undefined) { if (Math.abs(l.turn) > 1e-3 || (sp.face !== undefined && !it)) sp.face = l.turn; else delete sp.face; }
  // (its height: as said, else as it was; a caller that doesn't say doesn't put it on the ground floor)
  // (its height: below 0 too, a floor downstairs; about 0: none, the ground floor)
  if (y !== undefined) { if (Math.abs(y) > 0.005) sp.y = r3(y); else delete sp.y; }
}
// ── A place made of several points (candles, lights along a rail; the same name on several things adds them up):
// a point is picked by who has it (owner: a layout index, or null: the scene's own) and which one (k) ──
const placesOf = (s, owner) => (owner === null || owner === undefined ? s.places : s.layout[owner].places);
// a point's value with new numbers, in the form it had ([x, z], [x, y, z] or { at, … })
function pointValue(old, { x, y, z }) {
  if (y === undefined) y = oldHeight(old);
  if (Array.isArray(old)) return old.length === 2 && !y ? [x, z] : [x, y, z];
  return { ...old, at: old?.at?.length === 2 && !y ? [x, z] : [x, y, z] };
}
const ownerName = (owner) => (owner === null || owner === undefined ? "" : ` on ${state.scene.layout[owner].name || state.scene.layout[owner].asset}`);
/** Moved with the gizmo: where it is in the scene's numbers { x, y, z }. */
export function movePlacePoint(name, owner, k, at) {
  change(`moved ${name}${ownerName(owner)}: point ${k + 1}`, (s) => {
    const pts = placesOf(s, owner)[name].points;
    const l = owner === null || owner === undefined ? { x: r3(at.x), y: r3(at.y), z: r3(at.z) } : toItem(s.layout[owner], at.x, at.y, at.z, 0);
    pts[k] = pointValue(pts[k], l);
  });
}
/** Another point like point k, a little to the side (in its owner's numbers), after it. */
export function addPlacePoint(name, owner, k) {
  change(`a new point of ${name}${ownerName(owner)}`, (s) => {
    const pts = placesOf(s, owner)[name].points, p = clone(pts[k]);
    const at = Array.isArray(p) ? p : p.at;
    at[0] = r3(at[0] + 0.3);
    pts.splice(k + 1, 0, p);
  });
  select({ kind: "place", name, owner, k: k + 1 });
}
export function removePlacePoint(name, owner, k) {
  if (placesOf(state.scene, owner)[name].points.length <= 1) return status(`${name}${ownerName(owner)} has one point left: the app needs it`, false);
  change(`took out a point of ${name}${ownerName(owner)}`, (s) => { placesOf(s, owner)[name].points.splice(k, 1); });
  select({ kind: "place", name, owner, k: Math.max(0, k - 1) });
}

// ── The walking network: points (nodes: the scene's own, or on a thing: they move with it) and the links between them
// (edges); people walk along the links, and a spot says which point they come from ──
/** Who has the walking point: a layout index, null (the scene's own), undefined (nobody). */
export function nodeOwner(name) {
  const i = (state.scene.layout || []).findIndex((it) => it.nodes?.[name] !== undefined);
  if (i >= 0) return i;
  return state.scene.paths?.nodes?.[name] !== undefined ? null : undefined;
}
export const nodeNames = () => Object.keys(resolveScene(state.scene).nodes);
/** Moved with the gizmo: { x, z } in the scene's numbers. */
/** A walking point moved to x, z (and y, its height: not given, it stays). Saved as [x, z, y]. */
export function moveNode(name, { x, y, z }) {
  const o = nodeOwner(name);
  if (o === undefined) return;
  change(`moved walking point ${name}`, (s) => {
    if (o === null) s.paths.nodes[name] = [r3(x), r3(z), r3(y ?? s.paths.nodes[name]?.[2] ?? 0) || 0];
    else { const it = s.layout[o], l = toItem(it, x, 0, z, 0); it.nodes[name] = [l.x, l.z]; }
  });
}
/** A name no walking point has yet: p1, p2… */
export function freeNodeName() {
  const taken = new Set(nodeNames());
  let n = 1;
  while (taken.has(`p${n}`)) n++;
  return `p${n}`;
}
/** A new walking point at [x, z] (the scene's own), linked to another one (from), if given. */
// :building: a walking point (or a spot) on the floor being worked on: at its height, unless it says its own ([x, z, y])
const pointAt = (at) => [r2(at[0]), r2(at[1]), r2(at[2] ?? floorView().y) || 0];   // (always [x, z, y]: where it is, how high)
/** The walking points on the floor being worked on (their height near its own): { name: [x, z, y?] }. */
export function nodesHere(nodes) {
  const y = floorView().y;
  return Object.fromEntries(Object.entries(nodes).filter(([, n]) => Math.abs((n[2] ?? 0) - y) < 1.2));
}
export function addNode(at, from = null) {
  const name = freeNodeName();
  change(from ? `a walking point from ${from}` : `a walking point`, (s) => {
    const paths = (s.paths ??= {});
    (paths.nodes ??= {})[name] = pointAt(at);
    if (from) (paths.edges ??= []).push([from, name]);
  });
  select({ kind: "node", name });
}
/** A new walking point at [x, z], linked to from (if given) → its name (it isn't picked: the tool goes on). */
export function addNodeFrom(at, from = null) {
  const name = freeNodeName();
  change(from ? `a walking point from ${from}` : `a walking point`, (s) => {
    const paths = (s.paths ??= {});
    (paths.nodes ??= {})[name] = pointAt(at);
    if (from) (paths.edges ??= []).push(newLink(from, name));
  });
  return name;
}
/** The walking point (or a place on the network) within d of [x, z], or null. */
export function nodeNear([x, z], d = 0.15) {
  const nodes = nodesHere(resolveScene(state.scene).nodes);   // (:building: not one right above or below, on another floor)
  let best = null, bd = d;
  for (const [n, [nx, nz]] of Object.entries(nodes)) { const k = Math.hypot(nx - x, nz - z); if (k < bd) { best = n; bd = k; } }
  return best;
}
const linked = (edges, a, b) => (edges || []).some(([p, q]) => (p === a && q === b) || (p === b && q === a));
// ── :compass: Checking the network: a walk from a point to another (by walking, running, cycling, driving), there and back;
// every point that can't be reached from the rest ──
/** The walking point nearest x, z on the floor worked on (or null). */
export function nodeAt([x, z]) {
  const nodes = nodesHere(resolveScene(state.scene).nodes);
  let best = null, bd = 1.5;
  for (const [n, [nx, nz]] of Object.entries(nodes)) { const d = Math.hypot(nx - x, nz - z); if (d < bd) { bd = d; best = n; } }
  return best;
}
/** The walk from a to b: { there: [names] | null, back: [names] | null, length (m) }. */
export function checkWalk(a, b, by = "walk") {
  const d = resolveScene(state.scene), g = walkGraph(d.nodes, d.edges);
  const there = g.route(a, b, { strict: true, by }), back = g.route(b, a, { strict: true, by });
  let length = 0;
  if (there) for (let k = 1; k < there.length; k++) { const p = d.nodes[there[k - 1]], q = d.nodes[there[k]]; length += Math.hypot(q[0] - p[0], q[1] - p[1], (q[2] ?? 0) - (p[2] ?? 0)); }
  return { there, back, length, nodes: d.nodes };
}
/** :stethoscope: The whole network: the points that can't be reached from the biggest group of them (walking), and the one-way
 *  links that lead somewhere there's no way back from. → { groups, alone: [names], noWayBack: [[a, b]] } */
export function checkNetwork(by = "walk") {
  const d = resolveScene(state.scene), names = Object.keys(d.nodes), next = {};
  for (const [a, b, m] of d.edges) {
    if (m?.use ? !m.use.includes(by) : by === "drive") continue;
    (next[a] ??= new Set()).add(b);
    if (!m?.oneWay) (next[b] ??= new Set()).add(a);
  }
  // the groups, linked either way (a one-way link still joins them)
  const both = {};
  for (const [a, b, m] of d.edges) { if (m?.use ? !m.use.includes(by) : by === "drive") continue; (both[a] ??= new Set()).add(b); (both[b] ??= new Set()).add(a); }
  const seen = new Set(), groups = [];
  for (const n of names) {
    if (seen.has(n)) continue;
    const g = [], stack = [n];
    seen.add(n);
    while (stack.length) { const u = stack.pop(); g.push(u); for (const v of both[u] || []) if (!seen.has(v)) { seen.add(v); stack.push(v); } }
    groups.push(g);
  }
  groups.sort((p, q) => q.length - p.length);
  const alone = groups.slice(1).flat();
  const g = walkGraph(d.nodes, d.edges), noWayBack = [];
  for (const [a, b, m] of d.edges) if (m?.oneWay && (!m.use || m.use.includes(by)) && !g.route(b, a, { strict: true, by })) noWayBack.push([a, b]);
  return { groups: groups.length, alone, noWayBack, nodes: d.nodes };
}

// :link: what a new link is (the • and :link: tools' settings): one way or both, and who goes along it (null: people)
const PEOPLE = ["walk", "run", "cycle"];
export function newLink(a, b) {
  const meta = {};
  if (state.linkOneWay) meta.oneWay = true;
  const use = state.linkUse;
  if (use && !(use.length === PEOPLE.length && PEOPLE.every((u) => use.includes(u)))) meta.use = [...use];
  return Object.keys(meta).length ? [a, b, meta] : [a, b];
}
export function linkNodes(a, b) {
  if (a === b) return status("A point can't be linked to itself", false);
  if (linked(state.scene.paths?.edges, a, b)) return status(`${a} and ${b} are linked already`, false);
  change(`linked ${a} and ${b}`, (s) => { ((s.paths ??= {}).edges ??= []).push(newLink(a, b)); });
}
/** Who goes along a link (what it says, else people: walking, running, cycling). */
export function linkUse(edges, a, b) {
  const e = (edges || []).find(([p, q]) => (p === a && q === b) || (p === b && q === a));
  return e?.[2]?.use || PEOPLE;
}
/** Who goes along it: a list of walk, run, cycle, drive (people's: none said). Its way stays. */
export function setLinkUse(a, b, use) {
  if (!use.length) return status("Someone has to be able to go along it", false);
  change(`${a} – ${b}: who goes along it`, (s) => {
    const k = s.paths.edges.findIndex(([p, q]) => (p === a && q === b) || (p === b && q === a));
    if (k < 0) return;
    const [p, q, meta = {}] = s.paths.edges[k], { use: _, ...rest } = meta;
    const m = use.length === PEOPLE.length && PEOPLE.every((u) => use.includes(u)) ? rest : { ...rest, use: LANE_ORDER.filter((u) => use.includes(u)) };
    s.paths.edges[k] = Object.keys(m).length ? [p, q, m] : [p, q];
  });
}
const LANE_ORDER = ["walk", "run", "cycle", "drive"];
/** Which way a link goes, seen from here: "both", "out" (only from here to there), "in" (only from there to here). */
export function linkWay(edges, here, there) {
  const e = (edges || []).find(([p, q]) => (p === here && q === there) || (p === there && q === here));
  if (!e?.[2]?.oneWay) return "both";
  return e[0] === here ? "out" : "in";
}
/** A link one way or both: "both", "out" (here → there only), "in" (there → here only). Who goes along it stays. */
export function setLinkWay(here, there, way) {
  change(way === "both" ? `${here} – ${there}: both ways` : way === "out" ? `${here} → ${there}: one way` : `${there} → ${here}: one way`, (s) => {
    const k = s.paths.edges.findIndex(([p, q]) => (p === here && q === there) || (p === there && q === here));
    if (k < 0) return;
    const { oneWay, ...rest } = s.paths.edges[k][2] || {};
    const meta = way === "both" ? rest : { ...rest, oneWay: true };
    const [a, b] = way === "in" ? [there, here] : [here, there];
    s.paths.edges[k] = Object.keys(meta).length ? [a, b, meta] : [a, b];
  });
}
export function unlinkNodes(a, b) {
  change(`unlinked ${a} and ${b}`, (s) => { s.paths.edges = s.paths.edges.filter(([p, q]) => !((p === a && q === b) || (p === b && q === a))); });
}
// the spots that come from a walking point (theirs, and the things')
const spotsFrom = (s, name) => [...Object.entries(s.spots || {}), ...(s.layout || []).flatMap((it) => Object.entries(it.spots || {}))].filter(([, sp]) => sp.node === name).map(([k]) => k);
/** A new name: its links and the spots that come from it follow. */
export function renameNode(name, to) {
  if (to === name) return;
  if (!/^[A-Za-z][\w-]*$/.test(to) || nodeNames().includes(to)) return status(`"${to}": a walking point's name is letters and numbers, and one no other has`, false);
  const o = nodeOwner(name);
  change(`renamed walking point ${name} to ${to}`, (s) => {
    const holder = o === null ? s.paths : s.layout[o];
    holder.nodes = Object.fromEntries(Object.entries(holder.nodes).map(([k, v]) => [k === name ? to : k, v]));
    if (s.paths?.edges) s.paths.edges = s.paths.edges.map((e) => e.map((n) => (n === name ? to : n)));
    for (const sp of [...Object.values(s.spots || {}), ...(s.layout || []).flatMap((it) => Object.values(it.spots || {}))]) if (sp.node === name) sp.node = to;
  });
  select({ kind: "node", name: to });
}
export function removeNode(name) {
  const used = spotsFrom(state.scene, name), o = nodeOwner(name);
  if (used.length) return status(`${used.join(", ")} come${used.length > 1 ? "" : "s"} from ${name}: give ${used.length > 1 ? "them" : "it"} another walking point first`, false);
  if (o !== null) return status(`${name} is ${state.scene.layout[o].name}'s: it goes with it`, false);
  select(null);
  change(`deleted walking point ${name}`, (s) => {
    delete s.paths.nodes[name];
    if (s.paths.edges) s.paths.edges = s.paths.edges.filter(([p, q]) => p !== name && q !== name);
  });
}

// ── New spots and places, and taking them out ──
const unused = (taken, base) => { let k = base, n = 1; while (taken.has(k)) k = `${base}${++n}`; return k; };
/** A new spot of the scene's own at [x, z]; node: the walking point they come from (else the nearest one, if any). */
export function addSpot(at, node = null) {
  const d = resolveScene(state.scene), name = unused(new Set(Object.keys(d.spots)), "spot");
  const here = nodesHere(d.nodes), y = r3(at[2] ?? floorView().y);   // (:building: on this floor, from a walking point on it)
  const from = node ?? (Object.keys(here).length ? walkGraph(here, d.edges.filter(([a, b]) => here[a] && here[b])).nearest(at[0], at[1]) : null);
  change(`a new spot ${name}`, (s) => { (s.spots ??= {})[name] = { at: [r3(at[0]), r3(at[1])], ...(Math.abs(y) > 0.005 ? { y } : {}), ...(from ? { node: from } : {}) }; });
  select({ kind: "spot", name });
}
// who uses a spot: the routes' steps that stay there, the timeline's clips that go there
function spotUsers(s, name) {
  const out = [];
  for (const key of [...Object.keys(CAST_ROUTES), ...(s.locals || []).map((_, i) => `local:${i}`)]) {
    (routeOf(s, key) || []).forEach((st, j) => { if (st.spot === name) out.push(`${key.startsWith("local:") ? localLabel(s.locals[Number(key.slice(6))], Number(key.slice(6))) : key} step ${j + 1}`); });
  }
  (s.timeline?.tracks || []).forEach((tr) => (tr.clips || []).forEach((k) => { if (k.go === name) out.push(`the timeline (${tr.target})`); }));
  return out;
}
export function removeSpot(name) {
  const o = ownerOf("spot", name), used = spotUsers(state.scene, name);
  if (!o) return;
  if (used.length) return status(`${used.join(", ")} stay${used.length > 1 ? "" : "s"} at ${name}: give ${used.length > 1 ? "them" : "it"} another spot first`, false);
  select(null);
  change(`deleted spot ${name}`, (s) => {
    const holder = o.item === null ? s : s.layout[o.item];
    delete holder.spots[name];
    if (!Object.keys(holder.spots).length) delete holder.spots;
  });
}
/** A new place of the scene's own at { x, y, z }. */
export function addPlace(at) {
  const name = unused(new Set(Object.keys(resolveScene(state.scene).places)), "place");
  change(`a new place ${name}`, (s) => { (s.places ??= {})[name] = [r3(at.x), r3(at.y || 0), r3(at.z)]; });
  select({ kind: "place", name });
}
/** A place out (the scene's own and the things'), and its links on the walking network. */
export function removePlace(name) {
  const d = resolveScene(state.scene), from = Object.entries(d.spots).filter(([, sp]) => sp.node === name).map(([k]) => k);
  if (from.length) return status(`${from.join(", ")} come${from.length > 1 ? "" : "s"} from ${name}: give ${from.length > 1 ? "them" : "it"} another walking point first`, false);
  select(null);
  change(`deleted place ${name}`, (s) => {
    for (const holder of [s, ...(s.layout || [])]) if (holder.places?.[name] !== undefined) { delete holder.places[name]; if (!Object.keys(holder.places).length) delete holder.places; }
    if (s.paths?.edges) s.paths.edges = s.paths.edges.filter((e) => !e.includes(name));
  });
}

// ── Parenting (Blender's Ctrl P / Alt P): a spot, a place or a walking point onto a placed thing (in its numbers from
// then on: it moves and turns with it) or back to the scene's own, staying where it is ──
const MARK_KEY = { spot: "spots", node: "nodes", place: "places" };
const MARK_WORD = { spot: "spot", node: "walking point", place: "place" };
// who holds a spot, a place or a walking point: a layout index, null (the scene's own), undefined (nobody)
function markHolder(s, kind, name) {
  const key = MARK_KEY[kind], i = (s.layout || []).findIndex((it) => it[key]?.[name] !== undefined);
  if (i >= 0) return i;
  const own = kind === "node" ? s.paths?.nodes : s[key];
  return own?.[name] !== undefined ? null : undefined;
}
// the scene's own of a kind (walking points: in paths)
const ownOf = (s, kind, make) => (kind === "node" ? (make ? ((s.paths ??= {}).nodes ??= {}) : s.paths?.nodes) : make ? (s[MARK_KEY[kind]] ??= {}) : s[MARK_KEY[kind]]);
/** Is it a spot, a place or a walking point (what Ctrl P can put on a thing)? */
export const isMark = (sel) => !!MARK_KEY[sel?.kind] && sel.k === undefined;
/** Onto placed thing `to` (a layout index; null: the scene's own again), staying where it is. → did it? */
export function setMarkOwner(kind, name, to, s0 = state.scene) {
  const from = markHolder(s0, kind, name), key = MARK_KEY[kind];
  if (from === undefined || from === to) return false;
  if ((s0.layout || []).filter((it) => it.places?.[name] !== undefined).length + (s0.places?.[name] !== undefined ? 1 : 0) > 1)
    return status(`${name} has points on several things: move its points one thing at a time`, false), false;
  const target = to === null ? ownOf(s0, kind) : s0.layout[to][key];
  if (target?.[name] !== undefined) return status(`${to === null ? "The scene" : label(s0.layout[to])} has a ${MARK_WORD[kind]} ${name} already`, false), false;
  change(to === null ? `took ${MARK_WORD[kind]} ${name} off ${label(s0.layout[from])}` : `put ${MARK_WORD[kind]} ${name} on ${label(s0.layout[to])}`, (s) => {
    const a = from === null ? null : s.layout[from], b = to === null ? null : s.layout[to];
    const holder = a ? a[key] : ownOf(s, kind), v = reframe(key, holder[name], a, b);
    delete holder[name];
    if (!Object.keys(holder).length) { if (a) delete a[key]; else if (kind === "node") delete s.paths.nodes; else delete s[key]; }
    (b ? (b[key] ??= {}) : ownOf(s, kind, true))[name] = v;
  });
  return true;
}
/** Ctrl P: what's picked onto (into) the active one: spots, places and walking points onto a placed thing; parts and groups into a group. */
export function parentPicked(list, active) {
  if (active?.kind === "item") {
    const marks = list.filter(isMark), things = list.filter((s) => s.kind === "item");
    if (!marks.length) return status(things.length ? "A placed thing can't go on another one (yet): spots, places and walking points can" : "Pick spots, places or walking points, then (Shift-click) the thing they go on last", false);
    batch(() => `put ${marks.length > 1 ? `${marks.length} spots and places` : marks[0].name} on ${label(state.scene.layout[active.i])}`, () => { for (const m of marks) setMarkOwner(m.kind, m.name, active.i); });
    return;
  }
  if (active?.kind === "group") {
    const parts = list.filter((s) => s.kind === "part"), groups = list.filter((s) => s.kind === "group");
    if (!parts.length && !groups.length) return status("Pick parts or groups, then (Shift-click) the group they go in last", false);
    batch(() => `put ${parts.length + groups.length > 1 ? `${parts.length + groups.length} things` : parts.length ? partLabel(state.scene.parts[parts[0].i], parts[0].i) : groups[0].name} in ${active.name}`, () => {
      for (const p of parts) setPartGroup(p.i, active.name);
      for (const g of groups) setGroupParent(g.name, active.name);
    });
    return;
  }
  status("Ctrl P: pick what goes on it first, then (Shift-click) a placed thing (for spots, places, walking points) or a group (for parts) last", false);
}
/** Alt P: what's picked off what it's on: spots, places and walking points the scene's own again; parts and groups out of their group. */
export function unparentPicked(list) {
  const marks = list.filter((s) => isMark(s) && markHolder(state.scene, s.kind, s.name) !== null);
  const parts = list.filter((s) => s.kind === "part" && state.scene.parts?.[s.i]?.in), groups = list.filter((s) => s.kind === "group" && state.scene.groups?.[s.name]?.in);
  const n = marks.length + parts.length + groups.length;
  if (!n) return status("Nothing picked is on anything", false);
  batch(n > 1 ? `took ${n} things off what they were on` : "took it off what it was on", () => {
    for (const m of marks) setMarkOwner(m.kind, m.name, null);
    for (const p of parts) setPartGroup(p.i, null);
    for (const g of groups) setGroupParent(g.name, null);
  });
}

/** A new name for a spot: the steps that stay there and the timeline's clips that go there follow. */
export function renameSpot(name, to) {
  if (to === name) return;
  if (!/^[A-Za-z][\w-]*$/.test(to) || resolveScene(state.scene).spots[to]) return status(`"${to}": a spot's name is letters and numbers, and one no other has`, false);
  const o = ownerOf("spot", name);
  if (!o) return;
  change(`renamed spot ${name} to ${to}`, (s) => {
    const holder = o.item === null ? s : s.layout[o.item];
    holder.spots = Object.fromEntries(Object.entries(holder.spots).map(([k, v]) => [k === name ? to : k, v]));
    for (const list of [s.steps, s.steps2, s.solo, ...(s.locals || []).map((l) => l.steps)]) for (const st of list || []) if (st.spot === name) st.spot = to;
    for (const tr of s.timeline?.tracks || []) for (const k of tr.clips || []) if (k.go === name) k.go = to;
  });
  select({ kind: "spot", name: to });
}
/** A spot's other settings (pose, node, act…). */
export function setSpot(name, patch) {
  const o = ownerOf("spot", name);
  if (!o) return;
  change(`spot ${name}`, (s) => {
    const sp = o.item === null ? s.spots[name] : s.layout[o.item].spots[name];
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete sp[k]; else sp[k] = v; }
  });
}

// ── Walls and rooms (an interior's plan: engine/scene/rooms.js builds it) ──
// A wall goes from a to b ([x, z]); "ext" = outside, full height (folds down when it faces the camera; outside walls go
// round clockwise, the outside on the left of a → b), "int" = inside, cut low. Openings are measured along it from a.
const r2 = (v) => Math.round(v * 100) / 100;
export const wallLength = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01;

// ── :building: Floors (levels: engine/scene/data.js) ──
// What's drawn goes on the floor being worked on (state.level); the ground floor's things have no level.
const sameFloor = (x, id) => (x.level ?? null) === (id ?? null);
/** x, on the floor being worked on (it says so, unless that's the ground floor). */
function onFloor(x) {
  const id = currentLevel();
  if (id != null) x.level = id;
  return x;
}
/** The floor being worked on: its id, or null for the ground floor (and for one that isn't there any more). */
export function currentLevel() {
  const id = state.level;
  if (id == null || !(state.scene?.levels || []).some((l) => l.id === id)) return null;
  return id === levelOf(state.scene, null).id ? null : id;   // (the ground floor's things say no floor)
}
/** The scene's floors, lowest first, each with what's on it: [{ id, label, y, h, count, ground }]. */
export function floorsOf(s = state.scene) {
  const ground = levelOf(s, null).id;
  return levelsOf(s).map((l) => {
    const mine = (x) => (x.level ?? ground) === l.id;
    const count = Object.values(s?.rooms || {}).filter(mine).length + ["walls", "slabs", "roofs", "stairs"].reduce((n, k) => n + (s?.[k] || []).filter(mine).length, 0);
    return { ...l, y: l.y ?? 0, count, ground: l.id === ground };
  });
}
/** Where this floor is seen from: its own height, and what's above cut away (just under the next floor's slab). */
export function floorView(id = state.level, s = state.scene) {
  const list = levelsOf(s), here = levelOf(s, id), y = here.y ?? 0;
  const next = list.find((l) => (l.y ?? 0) > y + 0.01);
  return { y, cut: next ? (next.y ?? 0) - 0.5 : null, level: here.id, ground: levelOf(s, null).id, levels: list.map((l) => ({ id: l.id, y: l.y ?? 0 })) };
}
const levelId = (label) => {
  const base = label.toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : "")).replace(/^[^a-z]+/, "") || "floor";
  const ids = new Set((state.scene.levels || []).map((l) => l.id));
  let id = base;
  for (let n = 2; ids.has(id); n++) id = `${base}${n}`;
  return id;
};
/** A new floor, above or below the others (h: its height: wallStyle's outside walls, 2.6 m): it's the one worked on. */
export function addFloor(where = "above", label) {
  const list = floorsOf(), h = state.scene.wallStyle?.extH ?? 2.6;
  const y = where === "above" ? Math.round((list.at(-1).y + (list.at(-1).h ?? h) + 0.3) * 100) / 100 : Math.round((list[0].y - h - 0.3) * 100) / 100;
  const name = label || (where === "above" ? "Upstairs" : "Downstairs"), id = levelId(name);
  change(`a floor: ${name}`, (s) => {
    s.levels ??= [{ ...GROUND_LEVEL }];   // (the ground floor: where everything was)
    s.levels.push({ id, label: name, y });
    s.levels.sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
  });
  state.level = id;
}
/** ⧉ A floor copied onto a new one above (or below) the others: its walls, rooms (their ids new), landings, fences. */
export function copyFloor(id, where = "above") {
  const list = floorsOf(), from = list.find((f) => f.id === id);
  if (!from) return;
  const h = state.scene.wallStyle?.extH ?? 2.6;
  const y = where === "above" ? Math.round((list.at(-1).y + (list.at(-1).h ?? h) + 0.3) * 100) / 100 : Math.round((list[0].y - h - 0.3) * 100) / 100;
  const name = `${from.label} (copy)`, to = levelId(where === "above" ? "Upstairs" : "Downstairs");
  const mine = (x) => (from.ground ? x.level == null : x.level === id);   // (the ground floor's things say no floor)
  const copy = (x) => { const c = JSON.parse(JSON.stringify(x)); c.level = to; return c; };
  change(`copied ${from.label} ${where === "above" ? "above" : "below"}`, (s) => {
    s.levels ??= [{ ...GROUND_LEVEL }];
    s.levels.push({ id: to, label: name, y, ...(from.h ? { h: from.h } : {}) });
    s.levels.sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
    for (const k of ["walls", "slabs", ...ownedWith("level").map((K) => K.field)]) if (s[k]) s[k].push(...s[k].filter(mine).map(copy));
    const ids = new Set(Object.keys(s.rooms || {}));
    for (const [rid, r] of Object.entries(s.rooms || {})) {
      if (!mine(r)) continue;
      let nid = `${rid}2`;
      for (let k = 3; ids.has(nid); k++) nid = `${rid}${k}`;
      ids.add(nid);
      s.rooms[nid] = copy(r);
    }
  });
  state.level = to;
}
/** A floor's name, height or wall height changed. */
export function setFloor(id, patch) {
  change(`changed a floor`, (s) => {
    s.levels ??= [{ ...GROUND_LEVEL }];
    const l = s.levels.find((x) => x.id === id);
    if (!l) return;
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete l[k]; else l[k] = v; }
    s.levels.sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
  });
}
/** A floor gone: only an empty one (what's on it: delete it, or move it to another floor, first). */
export function removeFloor(id) {
  const f = floorsOf().find((x) => x.id === id);
  if (!f) return;
  if (f.ground) return status("The ground floor stays (it's where everything without a floor is)", false);
  if (f.count) return status(`${f.label} has ${f.count} things on it: move them to another floor or delete them first`, false);
  change(`deleted a floor: ${f.label}`, (s) => {
    s.levels = s.levels.filter((x) => x.id !== id);
    if (s.levels.length <= 1 && (s.levels[0]?.y ?? 0) === 0) delete s.levels;   // (back to just the ground floor)
  });
  if (state.level === id) state.level = null;
}
/** Something of the plan, onto another floor (where it is on the plan stays): { kind: "wall" | "room" | …, i | id }. */
export function moveToFloor(sel, id) {
  const ground = levelOf(state.scene, null).id, to = id === ground ? null : id;
  change(`moved to another floor`, (s) => {
    const x = sel.kind === "room" ? s.rooms[sel.id] : s[{ wall: "walls", roof: "roofs", stairs: "stairs", slab: "slabs", road: "roads", ...ARCH, ...Object.fromEntries(ownedWith("level").map((K) => [K.kind, K.field])) }[sel.kind]]?.[sel.i];
    if (!x) return;
    if (to == null) delete x.level; else x.level = to;
  });
}

export function addWall(a, b, kind = "int") {
  if (near(a, b)) return;
  let i;
  change(`a new wall`, (s) => { i = (s.walls ??= []).push(onFloor({ a: [r2(a[0]), r2(a[1])], b: [r2(b[0]), r2(b[1])], kind, openings: [] })) - 1; });
  select({ kind: "wall", i });
}
/** One end moved: the ends of other walls that met it there (a corner, on the same floor) move with it. */
export function moveWallEnd(i, end, to) {
  const w0 = state.scene.walls[i], old = w0[end], at = [r2(to[0]), r2(to[1])];
  change(`moved a wall's end`, (s) => {
    for (const w of s.walls) if (sameFloor(w, w0.level)) for (const e of ["a", "b"]) if (near(w[e], old)) w[e] = [...at];
  });
}
export function moveWall(i, dx, dz) {
  change(`moved a wall`, (s) => { const w = s.walls[i]; w.a = [r2(w.a[0] + dx), r2(w.a[1] + dz)]; w.b = [r2(w.b[0] + dx), r2(w.b[1] + dz)]; });
}
export function setWall(i, patch, what = "changed a wall") {
  change(what, (s) => { const w = s.walls[i]; for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete w[k]; else w[k] = v; } });
}
/** :building: How high a wall goes: "auto" (its floor's: up to the floor above), a floor's id (up to it), or "own" (h metres). */
export function setWallHeight(i, how, h) {
  if (how === "auto") setWall(i, { h: undefined, to: undefined }, "a wall: as high as its floor");
  else if (how === "own") setWall(i, { h: Math.max(0.3, Math.round(h * 100) / 100), to: undefined }, "a wall: its own height");
  else setWall(i, { to: how, h: undefined }, "a wall: up to a floor");
}
/**
 * :brick-wall: How a wall is shown (show: "auto" | "full" | "cutaway" | "cut", cutH: where it's cut), for one wall (i) or for
 * many: "int" (the inside walls), "ext" (the outside ones) or "all", on the floor being worked on. "auto" and an empty
 * cut are taken out of the file (the usual).
 */
export function setWallShow(which, patch) {
  const here = (w) => (w.level ?? null) === currentLevel();
  change(typeof which === "number" ? "how a wall is shown" : `how ${which === "all" ? "every wall" : which === "ext" ? "the outside walls" : "the inside walls"} are shown`, (s) => {
    const list = typeof which === "number" ? [s.walls[which]] : s.walls.filter((w) => here(w) && (which === "all" || w.kind === which));
    for (const w of list) for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === "" || (k === "show" && v === "auto")) delete w[k]; else w[k] = v;
    }
  });
}
/** b → a instead of a → b (an outside wall: which side is out); its doors and windows stay where they are. */
export function flipWall(i) {
  change(`flipped a wall`, (s) => {
    const w = s.walls[i], len = wallLength(w);
    [w.a, w.b] = [w.b, w.a];
    w.openings = (w.openings || []).map((o) => ({ ...o, from: r2(len - o.to), to: r2(len - o.from) })).sort((p, q) => p.from - q.from);
  });
}
export function removeWall(i) {
  select(null);
  change(`deleted a wall`, (s) => { s.walls.splice(i, 1); });
}
/** A door (90 cm) or a window (1.2 m, sill at 90 cm) in the middle of the wall. */
export function addOpening(i, type) {
  const w = state.scene.walls[i], len = wallLength(w), width = Math.min(type === "door" ? 0.9 : type === "arch" ? 1.1 : 1.2, len - 0.1);
  const o = { from: r2(len / 2 - width / 2), to: r2(len / 2 + width / 2), type };
  if (type === "window") o.sill = 0.9;
  if (type === "door") o.style = "single";   // (a new door: a door in it)
  change(`a ${type}`, (s) => { const ws = s.walls[i]; (ws.openings ??= []).push(o); ws.openings.sort((p, q) => p.from - q.from); });
}
export function setOpening(i, j, patch) {
  change(`changed a ${state.scene.walls[i].openings[j].type}`, (s) => {
    const o = s.walls[i].openings[j];
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete o[k]; else o[k] = v; }
    if (o.type !== "window") delete o.sill;
    if (o.type === "door") delete o.top;
  });
}
export function removeOpening(i, j) {
  change(`took out a ${state.scene.walls[i].openings[j].type}`, (s) => { s.walls[i].openings.splice(j, 1); });
}

export function freeRoomId(base = "room") {
  const ids = new Set(Object.keys(state.scene.rooms || {}));
  if (!ids.has(base)) return base;
  let n = 2;
  while (ids.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}
/** A room from two opposite corners; withWalls: inside walls round it too (where there isn't one already). */
export function addRoom(p, q, withWalls = false) {
  const x = r2(Math.min(p[0], q[0])), z = r2(Math.min(p[1], q[1])), w = r2(Math.abs(q[0] - p[0])), d = r2(Math.abs(q[1] - p[1]));
  if (w < 0.2 || d < 0.2) return;
  const id = freeRoomId();
  const sides = [[[x, z], [x + w, z]], [[x + w, z], [x + w, z + d]], [[x + w, z + d], [x, z + d]], [[x, z + d], [x, z]]].map((e) => e.map((pt) => pt.map(r2)));
  change(withWalls ? `a new room and its walls` : `a new room`, (s) => {
    (s.rooms ??= {})[id] = onFloor({ label: "Room", rect: [x, z, w, d], floor: "#D8B48A" });
    const here = (s.walls || []).filter((w) => sameFloor(w, currentLevel()));   // (a wall on another floor isn't in the way)
    if (withWalls) for (const [a, b] of sides) if (!covered(here, a, b)) (s.walls ??= []).push(onFloor({ a, b, kind: "int", openings: [] }));
  });
  select({ kind: "room", id });
}
// is a → b already (mostly) along a wall that's there?
function covered(walls, a, b) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
  return walls.some((w) => {
    const off = (pt) => Math.abs((pt[0] - a[0]) * uz - (pt[1] - a[1]) * ux);   // (how far off the line)
    if (off(w.a) > 0.05 || off(w.b) > 0.05) return false;
    const t = (pt) => (pt[0] - a[0]) * ux + (pt[1] - a[1]) * uz, [t0, t1] = [t(w.a), t(w.b)].sort((m, n) => m - n);
    return Math.min(t1, len) - Math.max(t0, 0) > len * 0.5;
  });
}
/** A door or a window where the wall was clicked (along: metres from a), as wide as usual, kept inside the wall. */
export function addOpeningAt(i, type, along) {
  const w = state.scene.walls[i], len = wallLength(w), width = Math.min(type === "door" ? 0.9 : type === "arch" ? 1.1 : 1.2, len - 0.1);
  const from = r2(Math.max(0.05, Math.min(len - width - 0.05, along - width / 2)));
  const o = { from, to: r2(from + width), type };
  if (type === "window") o.sill = 0.9;
  if (type === "door") o.style = "single";
  let j;
  change(`a ${type}`, (s) => { const ws = s.walls[i]; (ws.openings ??= []).push(o); ws.openings.sort((p, q) => p.from - q.from); j = ws.openings.indexOf(o); });
  select({ kind: "wall", i, opening: j });
}
/** A door or a window dragged: its middle as near the point [x, z] as the wall lets it (as wide as it was). */
export function moveOpening(i, j, [x, z]) {
  const w = state.scene.walls[i], o = w.openings[j], len = wallLength(w), width = o.to - o.from;
  const along = ((x - w.a[0]) * (w.b[0] - w.a[0]) + (z - w.a[1]) * (w.b[1] - w.a[1])) / len;
  const from = r2(Math.max(0, Math.min(len - width, along - width / 2)));
  setOpening(i, j, { from, to: r2(from + width) });
}
/** A wall in two (at: metres from a; the middle if not given): its doors and windows go with their half. */
export function splitWall(i, at) {
  const w = state.scene.walls[i], len = wallLength(w), t = Math.max(0.1, Math.min(len - 0.1, at ?? len / 2));
  const cut = (o) => o.from < t && o.to > t;
  if ((w.openings || []).some(cut)) return status("A door or a window is where it would be cut: move it first", false);
  const m = [r2(w.a[0] + ((w.b[0] - w.a[0]) * t) / len), r2(w.a[1] + ((w.b[1] - w.a[1]) * t) / len)];
  change(`split a wall`, (s) => {
    const ws = s.walls[i], ops = ws.openings || [];
    s.walls.splice(i, 1,
      { ...clone(ws), b: m, openings: ops.filter((o) => o.to <= t).map(clone) },
      { ...clone(ws), a: m, openings: ops.filter((o) => o.from >= t).map((o) => ({ ...clone(o), from: r2(o.from - t), to: r2(o.to - t) })) });
  });
  select({ kind: "wall", i });
}

// ── Roofs (a rectangle: gable, hip or flat, on the outside walls' tops) and stairs (a straight flight from its foot) ──
/** A roof over the rectangle from two opposite corners. */
// ── :road: Roads: a line of points (engine/scene/roads.js), of a kind, as wide as it says at each point ──
export function addRoad(points, kind = state.roadKind || "walkway") {
  const y = floorView().y;
  let i;
  change(`a road`, (s) => { i = (s.roads ??= []).push(onFloor({ kind, points: points.map((p) => (Math.abs(y) > 0.005 && !s.ground ? [r2(p[0]), r2(p[1]), r2(y)] : [r2(p[0]), r2(p[1])])) })) - 1; });
  select({ kind: "road", i });
}
export function setRoad(i, patch, what = "changed a road") {
  change(what, (s) => { const r = s.roads[i]; for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete r[k]; else r[k] = v; } });
}
/** The whole road moved by dx, dz. */
export function moveRoad(i, dx, dz) {
  change(`moved a road`, (s) => { s.roads[i].points = s.roads[i].points.map(([x, z, ...y]) => [r2(x + dx), r2(z + dz), ...y]); });
}
/** One of its points moved to { x, z } and, if it says, y: how high it is there (a road climbs or goes down: it slopes
 *  from one point to the next). y: null: on the ground again (an island's hills, or its floor). */
export function moveRoadPoint(i, k, { x, y, z }) {
  change(`moved a road's point`, (s) => {
    const p = s.roads[i].points[k], h = y === null ? undefined : y ?? p[2];
    s.roads[i].points[k] = h === undefined ? [r2(x), r2(z)] : [r2(x), r2(z), r2(h)];
  });
}
/** How wide it is at one point (k), or everywhere (k null: one width, the points' own ones gone). */
export function setRoadWidth(i, k, w) {
  if (!(w > 0)) return;
  change(`a road's width`, (s) => {
    const r = s.roads[i];
    if (k == null) { r.width = r2(w); delete r.widths; return; }
    const base = r.width ?? roadKindWidth(r.kind);
    r.widths = r.points.map((_, j) => (j === k ? r2(w) : r.widths?.[j] ?? base));
  });
}
const roadKindWidth = (kind) => ({ walkway: 1, path: 1.3, road: 3.2, street: 5 })[kind] ?? 1;
/** A point more at its end, 2 m on the way it goes (or, k: a point in the middle of k → k + 1). */
export function addRoadPoint(i, k = null) {
  change(`a point on a road`, (s) => {
    const r = s.roads[i], P = r.points;
    if (k == null) { const a = P.at(-2), b = P.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; P.push([r2(b[0] + ((b[0] - a[0]) / l) * 2), r2(b[1] + ((b[1] - a[1]) / l) * 2), ...b.slice(2)]); if (r.widths) r.widths.push(r.widths.at(-1)); }
    else { const a = P[k], b = P[k + 1]; P.splice(k + 1, 0, [r2((a[0] + b[0]) / 2), r2((a[1] + b[1]) / 2), ...a.slice(2)]); if (r.widths) r.widths.splice(k + 1, 0, (r.widths[k] + r.widths[k + 1]) / 2); }
  });
}
export function removeRoadPoint(i, k) {
  if (state.scene.roads[i].points.length <= 2) return status("A road has two points at least", false);
  select({ kind: "road", i });
  change(`took a point off a road`, (s) => { const r = s.roads[i]; r.points.splice(k, 1); r.widths?.splice(k, 1); });
}
/** :road: A road's lanes: its own (a list of { at, kerb, use, way }), or null: its kind's usual ones again. */
export function setRoadLanes(i, lanes) {
  change(lanes ? "a road's lanes" : "a road: the usual lanes", (s) => { if (lanes) s.roads[i].lanes = lanes; else delete s.roads[i].lanes; });
}
/** Where people cross it (m along it), or null: one at each end again (with sidewalks either side). */
export function setRoadCrossings(i, list) {
  change(list ? "a road's crossings" : "a road: a crossing at each end", (s) => {
    if (list) s.roads[i].crossings = [...list].map((d) => Math.round(d * 100) / 100).sort((a, b) => a - b); else delete s.roads[i].crossings;
  });
}
/** Which side cars keep to in this scene: "right" (the usual) or "left". */
export function setDriveOn(side) {
  change(`cars keep to the ${side}`, (s) => { if (side === "left") s.driveOn = "left"; else delete s.driveOn; });
}
export function removeRoad(i) {
  select(null);
  change(`deleted a road`, (s) => { s.roads.splice(i, 1); if (!s.roads.length) delete s.roads; });
}

// ── things plugins put in scenes (core/plugins.js: a field's items, as fences): what their kind says is enough to add
// one on the floor in view, move it, drag its points, take it out; the plugin's own frontend does the rest (its inspector)
const ownedOf = (s, sel) => { const K = ownedKind(sel?.kind); return K ? { K, list: s[K.field], x: s[K.field]?.[sel.i] } : null; };
/** A new one (a plugin's tool: ed.add): on the floor in view; its points at that floor's height when there's no ground. → its index. */
export function addOwned(kind, item, what = `a ${kind}`) {
  const K = ownedKind(kind);
  if (!K) return -1;
  const y = floorView().y;
  let i;
  change(what, (s) => {
    const x = JSON.parse(JSON.stringify(item));
    if (K.points && Array.isArray(x.points)) x.points = x.points.map((p) => (Math.abs(y) > 0.005 && !s.ground && p[2] === undefined ? [r2(p[0]), r2(p[1]), r2(y)] : [r2(p[0]), r2(p[1]), ...p.slice(2)]));
    i = (s[K.field] ??= []).push(K.level ? onFloor(x) : x) - 1;
  });
  select({ kind, i });
  return i;
}
/** All of it moved by dx, dz (its points). */
export function moveOwned(sel, dx, dz) {
  change(`moved a ${sel.kind}`, (s) => { const o = ownedOf(s, sel); if (o?.x?.points) o.x.points = o.x.points.map(([x, z, ...y]) => [r2(x + dx), r2(z + dz), ...y]); });
}
/** One of its points, to x, z (its height kept). */
export function moveOwnedPoint(sel, { x, z }) {
  change(`moved a ${sel.kind}'s point`, (s) => { const o = ownedOf(s, sel), p = o?.x?.points?.[sel.k]; if (p) o.x.points[sel.k] = [r2(x), r2(z), ...p.slice(2)]; });
}
export function removeOwned(sel) {
  select(null);
  change(`deleted a ${sel.kind}`, (s) => { const o = ownedOf(s, sel); if (!o?.list) return; o.list.splice(sel.i, 1); if (!o.list.length) delete s[o.K.field]; });
}
/** The kinds plugins own that are on floors, in the Plan… (core/plugins.js). */
const ownedWith = (flag) => ownedKinds().filter((k) => k[flag]);

// ── :construction: Structure and outdoors: columns, beams, terraces, pools, garden beds (engine/scene/outdoor.js) ──
export const ARCH = { column: "columns", beam: "beams", terrace: "terraces", pool: "pools", bed: "beds" };
const ARCH_NAME = { column: "a column", beam: "a beam", terrace: "a terrace", pool: "a pool", bed: "a garden bed" };
export function addColumn(at) {
  let i;
  change(`a column`, (s) => { i = (s.columns ??= []).push(onFloor({ at: [r2(at[0]), r2(at[1])] })) - 1; });
  select({ kind: "column", i });
}
export function addBeam(a, b) {
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.1) return;
  let i;
  change(`a beam`, (s) => { i = (s.beams ??= []).push(onFloor({ a: [r2(a[0]), r2(a[1])], b: [r2(b[0]), r2(b[1])] })) - 1; });
  select({ kind: "beam", i });
}
/** A terrace, a pool or a garden bed over an outline. */
export function addOutline(kind, points) {
  const pts = points.map((p) => [r2(p[0]), r2(p[1])]);
  if (pts.length < 3 || polygonArea(pts) < 0.1) return;
  let i;
  change(ARCH_NAME[kind], (s) => { i = (s[ARCH[kind]] ??= []).push(onFloor({ points: pts })) - 1; });
  select({ kind, i });
}
export function setArch(kind, i, patch, what = `changed ${ARCH_NAME[kind]}`) {
  change(what, (s) => { const x = s[ARCH[kind]][i]; for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete x[k]; else x[k] = v; } });
}
/** Moved whole by dx, dz (or one of its outline's corners, k, to x, z). */
export function moveArch(kind, i, { dx, dz, k, x, z }) {
  change(`moved ${ARCH_NAME[kind]}`, (s) => {
    const o = s[ARCH[kind]][i], sh = (p) => [r2(p[0] + dx), r2(p[1] + dz)];
    if (k !== undefined) { o.points[k] = [r2(x), r2(z)]; return; }
    if (o.at) o.at = sh(o.at);
    if (o.a) { o.a = sh(o.a); o.b = sh(o.b); }
    if (o.points) o.points = o.points.map(sh);
  });
}
export function removeArch(kind, i) {
  select(null);
  change(`deleted ${ARCH_NAME[kind]}`, (s) => { const k = ARCH[kind]; s[k].splice(i, 1); if (!s[k].length) delete s[k]; });
}

// ── Slabs: a floor with no room (a landing, a terrace): rect [x, z, w, d], its colour, its floor ──
export function addSlab(p, q) {
  const x = r2(Math.min(p[0], q[0])), z = r2(Math.min(p[1], q[1])), w = r2(Math.abs(q[0] - p[0])), d = r2(Math.abs(q[1] - p[1]));
  if (w < 0.2 || d < 0.2) return;
  let i;
  change(`a floor (no room)`, (s) => { i = (s.slabs ??= []).push(onFloor({ rect: [x, z, w, d] })) - 1; });
  select({ kind: "slab", i });
}
export function setSlab(i, patch, what = "changed a floor (no room)") {
  change(what, (s) => { const r = s.slabs[i]; for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete r[k]; else r[k] = v; } });
}
/** Moved with the gizmo: its middle is now at x, z. */
export function moveSlab(i, x, z) {
  change(`moved a floor (no room)`, (s) => { const r = s.slabs[i].rect; s.slabs[i].rect = [r2(x - r[2] / 2), r2(z - r[3] / 2), r[2], r[3]]; });
}
export function removeSlab(i) {
  select(null);
  change(`deleted a floor (no room)`, (s) => { s.slabs.splice(i, 1); if (!s.slabs.length) delete s.slabs; });
}
export function addRoof(p, q) {
  const x = r2(Math.min(p[0], q[0])), z = r2(Math.min(p[1], q[1])), w = r2(Math.abs(q[0] - p[0])), d = r2(Math.abs(q[1] - p[1]));
  if (w < 0.3 || d < 0.3) return;
  let i;
  change(`a roof`, (s) => { i = (s.roofs ??= []).push(onFloor({ rect: [x, z, w, d], style: "gable" })) - 1; });
  select({ kind: "roof", i });
}
export function setRoof(i, patch, what = "changed a roof") {
  change(what, (s) => { const r = s.roofs[i]; for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete r[k]; else r[k] = v; } });
}
/** Moved with the gizmo: its middle is now at x, z (an auto roof stays on its walls). What's on it moves with it. */
export function moveRoof(i, x, z) {
  const r0 = state.scene.roofs[i];
  if (r0.auto) return status("An automatic roof sits on its floor's outside walls: move the walls", false);
  change(`moved a roof`, (s) => {
    const r = s.roofs[i], pts = r.points || [[r.rect[0], r.rect[1]], [r.rect[0] + r.rect[2], r.rect[1] + r.rect[3]]];
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), dx = x - (Math.min(...xs) + Math.max(...xs)) / 2, dz = z - (Math.min(...zs) + Math.max(...zs)) / 2;
    if (r.points) r.points = r.points.map(([px, pz]) => [r2(px + dx), r2(pz + dz)]);
    else r.rect = [r2(r.rect[0] + dx), r2(r.rect[1] + dz), r.rect[2], r.rect[3]];
    for (const k of ["windows", "dormers", "chimneys"]) for (const o of r[k] || []) o.at = [r2(o.at[0] + dx), r2(o.at[1] + dz)];
  });
}
/** :house: A roof over an outline (corner by corner), hip if it's right-angled, else flat. */
export function addRoofShape(points) {
  const pts = points.map((p) => [r2(p[0]), r2(p[1])]);
  if (pts.length < 3 || polygonArea(pts) < 0.2) return;
  let i;
  change(`a roof`, (s) => { i = (s.roofs ??= []).push(onFloor({ points: pts, style: "hip" })) - 1; });
  select({ kind: "roof", i });
}
/** :house: A roof over the top floor's outside walls: it follows them. */
export function addAutoRoof() {
  let i;
  change(`a roof over the top floor`, (s) => { i = (s.roofs ??= []).push({ auto: true, style: "hip" }) - 1; });
  select({ kind: "roof", i });
}
/** On a roof: a roof window, a dormer or a chimney (kind: "windows" | "dormers" | "chimneys"), at [x, z]. */
export function addOnRoof(i, kind, at) {
  change(`a ${kind === "windows" ? "roof window" : kind === "dormers" ? "dormer" : "chimney"}`, (s) => { (s.roofs[i][kind] ??= []).push({ at: [r2(at[0]), r2(at[1])] }); });
}
export function setOnRoof(i, kind, j, patch) {
  change(`changed a roof's ${kind}`, (s) => { const o = s.roofs[i][kind][j]; for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete o[k]; else o[k] = v; } });
}
export function removeOnRoof(i, kind, j) {
  change(`took a roof's ${kind} away`, (s) => { s.roofs[i][kind].splice(j, 1); if (!s.roofs[i][kind].length) delete s.roofs[i][kind]; });
}
export function removeRoof(i) {
  select(null);
  change(`deleted a roof`, (s) => { s.roofs.splice(i, 1); if (!s.roofs.length) delete s.roofs; });
}
/** Stairs whose foot is at [x, z], going up one storey (13 steps, 3 m long). */
export function addStairs(at) {
  let i;
  // (up to the floor above, if there's one: they follow it; else as high as a floor, about 18 cm a step)
  const y = floorView().y, above = levelsOf(state.scene).find((l) => (l.y ?? 0) > y + 0.01 && (state.scene.levels || []).length);
  change(`stairs`, (s) => { i = (s.stairs ??= []).push(onFloor({ at: [r2(at[0]), r2(at[1])], width: 0.9, length: 3, ...(above ? { to: above.id } : {}) })) - 1; });
  select({ kind: "stairs", i });
}
export function setStairs(i, patch, what = "changed the stairs") {
  change(what, (s) => { const st = s.stairs[i]; for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete st[k]; else st[k] = v; } });
}
export function moveStairs(i, { x, z, turn }) {
  change(`moved the stairs`, (s) => { const st = s.stairs[i]; st.at = [r2(x), r2(z)]; if (Math.abs(turn) > 1e-3) st.turn = Math.round(turn * 1000) / 1000; else delete st.turn; });
}
export function removeStairs(i) {
  select(null);
  change(`deleted the stairs`, (s) => { s.stairs.splice(i, 1); if (!s.stairs.length) delete s.stairs; });
}
export function setRoom(id, patch, what = `changed ${id}`) {
  change(what, (s) => {
    const r = s.rooms[id];
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "" || v === false) delete r[k]; else r[k] = v; }
  });
}
/** Moved with the gizmo: its middle is now at x, z. */
// :magnet: Rooms line up: an edge near another room's (or a landing's, or a wall's end), on the same floor, goes onto it
const SNAP_EDGE = 0.25;
function edgeLines(s, level, except) {
  const xs = [], zs = [], here = (o) => (o.level ?? null) === (level ?? null);
  for (const [id, r] of Object.entries(s.rooms || {})) if (id !== except && here(r)) for (const [x, z] of roomPoints(r)) { xs.push(x); zs.push(z); }   // (its corners: any shape)
  for (const sl of s.slabs || []) if (here(sl)) { xs.push(sl.rect[0], sl.rect[0] + sl.rect[2]); zs.push(sl.rect[1], sl.rect[1] + sl.rect[3]); }
  for (const w of s.walls || []) if (here(w)) for (const e of [w.a, w.b]) { xs.push(e[0]); zs.push(e[1]); }
  return { xs, zs };
}
// how far to move v so it lands on the nearest line (within SNAP_EDGE), else null
const pull = (v, lines) => { let best = null; for (const l of lines) if (Math.abs(l - v) <= SNAP_EDGE && (best === null || Math.abs(l - v) < Math.abs(best))) best = l - v; return best; };
/** Where a point goes when drawing a room: onto the other rooms' edges, each way on its own (else as it is). */
export function snapToRooms([x, z], level = currentLevel()) {
  const { xs, zs } = edgeLines(state.scene, level, null), dx = pull(x, xs), dz = pull(z, zs);
  return [r2(x + (dx ?? 0)), r2(z + (dz ?? 0))];
}
export function moveRoom(id, x, z) {
  if (state.scene.rooms[id]?.points) return moveRoomShape(id, x, z);
  change(`moved ${id}`, (s) => {
    const r = s.rooms[id].rect, { xs, zs } = edgeLines(s, s.rooms[id].level, id);
    let x0 = x - r[2] / 2, z0 = z - r[3] / 2;
    // (whichever of its edges is nearest another's: the room moves onto it)
    const dx = [pull(x0, xs), pull(x0 + r[2], xs)].filter((d) => d !== null).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    const dz = [pull(z0, zs), pull(z0 + r[3], zs)].filter((d) => d !== null).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    x0 += dx ?? 0; z0 += dz ?? 0;
    s.rooms[id].rect = [r2(x0), r2(z0), r[2], r[3]];
  });
}
// ── :ruler: Measurements on the plan: from a to b, on the floor worked on ──
export function addDim(a, b) {
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.02) return;
  change(`a measurement`, (s) => { (s.dims ??= []).push(onFloor({ a: [r2(a[0]), r2(a[1])], b: [r2(b[0]), r2(b[1])] })); });
}
export function removeDim(i) {
  change(`took a measurement away`, (s) => { s.dims.splice(i, 1); if (!s.dims.length) delete s.dims; });
}

// ── ⇋ Mirroring the scene: everything in it, left–right ("x") or front–back ("z"), round the middle of its plan ──
export function mirrorScene(axis) {
  const s0 = state.scene, xs = [], zs = [];
  for (const w of s0.walls || []) xs.push(w.a[0], w.b[0]), zs.push(w.a[1], w.b[1]);
  for (const r of Object.values(s0.rooms || {})) for (const [x, z] of roomPoints(r)) xs.push(x), zs.push(z);
  for (const it of s0.layout || []) xs.push(it.x || 0), zs.push(it.z || 0);
  if (!xs.length) return status("Nothing to mirror yet", false);
  const c = axis === "x" ? (Math.min(...xs) + Math.max(...xs)) / 2 : (Math.min(...zs) + Math.max(...zs)) / 2;
  const fx = (x) => (axis === "x" ? r3(2 * c - x) : x), fz = (z) => (axis === "z" ? r3(2 * c - z) : z);
  const pt = ([x, z, ...rest]) => [fx(x), fz(z), ...rest];          // ([x, z] or [x, z, y])
  const pt3 = ([x, y, z, ...rest]) => [fx(x), y, fz(z), ...rest];   // ([x, y, z])
  const turn = (t = 0) => r3(axis === "x" ? -t : Math.PI - t);      // (which way something faces: radians)
  const deg = (d = 0) => r3(axis === "x" ? -d : 180 - d);           // (the same, degrees)
  const place = (v) => (Array.isArray(v) ? (v.length === 3 ? pt3(v) : pt(v)) : v && typeof v === "object"
    ? { ...v, ...(v.at ? { at: v.at.length === 3 ? pt3(v.at) : pt(v.at) } : {}), ...(v.points ? { points: v.points.map(place) } : {}) } : v);
  change(axis === "x" ? "mirrored it left–right" : "mirrored it front–back", (s) => {
    for (const w of s.walls || []) {   // (b → a: an outside wall still goes round the right way, its openings along it follow)
      const a = pt(w.b), b = pt(w.a), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      w.a = a; w.b = b;
      for (const o of w.openings || []) [o.from, o.to] = [r3(len - o.to), r3(len - o.from)];
    }
    for (const r of Object.values(s.rooms || {})) {
      if (r.points) r.points = r.points.map(pt).reverse();
      else { const [x, z, w, d] = r.rect; r.rect = [axis === "x" ? r3(2 * c - x - w) : x, axis === "z" ? r3(2 * c - z - d) : z, w, d]; }
    }
    for (const k of ["slabs", "roofs"]) for (const r of s[k] || []) {
      if (r.points) r.points = r.points.map(pt).reverse();
      else if (r.rect) { const [x, z, w, d] = r.rect; r.rect = [axis === "x" ? r3(2 * c - x - w) : x, axis === "z" ? r3(2 * c - z - d) : z, w, d]; }
      for (const q of ["windows", "dormers", "chimneys"]) for (const o of r[q] || []) o.at = pt(o.at);
      if (r.dir != null) r.dir = deg(r.dir);
    }
    for (const st of s.stairs || []) { st.at = pt(st.at); st.turn = turn(st.turn); }
    for (const rd of s.roads || []) { rd.points = rd.points.map(pt); for (const l of rd.lanes || []) l.at = -(l.at ?? 0); }
    for (const K of ownedWith("points")) for (const f of s[K.field] || []) if (Array.isArray(f.points)) f.points = f.points.map(pt);   // (a plugin's: fences…)
    for (const c of s.columns || []) c.at = pt(c.at);
    for (const b of s.beams || []) { b.a = pt(b.a); b.b = pt(b.b); }
    for (const k of ["terraces", "pools", "beds"]) for (const t of s[k] || []) t.points = t.points.map(pt).reverse();
    for (const d of s.dims || []) { d.a = pt(d.a); d.b = pt(d.b); }
    for (const it of s.layout || []) { if (axis === "x") it.x = fx(it.x || 0); else it.z = fz(it.z || 0); it.turn = turn(it.turn); }
    for (const p of s.parts || []) if (p.at) { p.at = pt3(p.at); if (p.rot) p.rot = [p.rot[0], deg(p.rot[1]), p.rot[2]]; }
    for (const sp of Object.values(s.spots || {})) { if (sp.at) sp.at = pt(sp.at); if (sp.face != null) sp.face = turn(sp.face); }
    for (const [k, n] of Object.entries(s.paths?.nodes || {})) s.paths.nodes[k] = pt(n);
    for (const [k, v] of Object.entries(s.places || {})) s.places[k] = place(v);
    for (const l of s.lights || []) { if (l.at) l.at = pt3(l.at); if (l.look) l.look = pt3(l.look); }
    for (const cam of s.cameras || []) { if (cam.at) cam.at = pt3(cam.at); if (cam.look) cam.look = pt3(cam.look); }
    if (s.view?.center) s.view.center = pt(s.view.center);
  });
}

// ── :brick-wall: Rooms of any shape: an outline (points), drawn point by point, found inside walls, moved whole or a corner at a time ──
const boxOfPts = (pts) => { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); return [Math.min(...xs), Math.min(...zs), Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)]; };
/** A room from its outline (and walls round it: the sides that have none). A plain rectangle is kept as one. */
export function addRoomShape(points, withWalls = false) {
  const pts = points.map((p) => [r2(p[0]), r2(p[1])]);
  if (pts.length < 3 || polygonArea(pts) < 0.05) return;
  const id = freeRoomId(), [x, z, w, d] = boxOfPts(pts);
  const square = pts.length === 4 && pts.every(([px, pz]) => (Math.abs(px - x) < 0.01 || Math.abs(px - x - w) < 0.01) && (Math.abs(pz - z) < 0.01 || Math.abs(pz - z - d) < 0.01));
  change(withWalls ? `a new room and its walls` : `a new room`, (s) => {
    (s.rooms ??= {})[id] = onFloor(square ? { label: "Room", rect: [x, z, w, d], floor: "#D8B48A" } : { label: "Room", points: pts, floor: "#D8B48A" });
    if (withWalls) wallsRound(s, pts, currentLevel());
  });
  select({ kind: "room", id });
}
// walls along an outline, where there's none (on that floor)
function wallsRound(s, pts, level) {
  const here = (s.walls || []).filter((w) => (w.level ?? null) === (level ?? null));
  pts.forEach((p, k) => {
    const q = pts[(k + 1) % pts.length], a = [r2(p[0]), r2(p[1])], b = [r2(q[0]), r2(q[1])];
    if (!covered(here, a, b)) { const w = { a, b, kind: "int", openings: [] }; if (level != null) w.level = level; (s.walls ??= []).push(w); here.push(w); }
  });
}
/** Walls round a room that's there (where it has none). */
export function wallsRoundRoom(id) {
  const r = state.scene.rooms[id];
  if (!r) return;
  change(`walls round ${id}`, (s) => wallsRound(s, roomPoints(r), r.level ?? null));
}
/** :paint-bucket: The room inside the walls round x, z (on the floor worked on): made from them; none there: a word why. */
export function roomFromWalls([x, z]) {
  const pts = roomAround(state.scene, x, z, currentLevel());
  if (!pts) return status("No walls all round there: draw them, or a room point by point", false);
  addRoomShape(pts, false);
}
function moveRoomShape(id, x, z) {
  change(`moved ${id}`, (s) => {
    const r = s.rooms[id], [bx, bz, w, d] = boxOfPts(r.points), dx = x - (bx + w / 2), dz = z - (bz + d / 2);
    r.points = r.points.map(([px, pz]) => [r2(px + dx), r2(pz + dz)]);
  });
}
/** One corner of a room of any shape moved (onto the other rooms' edges, if it's near one). */
export function moveRoomPoint(id, k, { x, z }) {
  change(`moved a corner of ${id}`, (s) => {
    const r = s.rooms[id], { xs, zs } = edgeLines(s, r.level, id);
    r.points[k] = [r2(x + (pull(x, xs) ?? 0)), r2(z + (pull(z, zs) ?? 0))];
  });
}
/** One edge of a room dragged ("x0" | "x1" | "z0" | "z1": its left, right, near, far one) to { x, z }: the room grows or
 *  shrinks that way (at least 20 cm), the edge onto another room's if it's near. */
export function moveRoomEdge(id, edge, { x, z }) {
  if (state.scene.rooms[id]?.points) return;   // (a room of any shape: its corners instead)
  change(`stretched ${id}`, (s) => {
    const room = s.rooms[id], [x0, z0, w, d] = room.rect, { xs, zs } = edgeLines(s, room.level, id);
    const along = edge[0] === "x", v0 = along ? x : z, v = v0 + (pull(v0, along ? xs : zs) ?? 0);
    let a = along ? x0 : z0, b = along ? x0 + w : z0 + d;
    if (edge[1] === "0") a = Math.min(v, b - 0.2); else b = Math.max(v, a + 0.2);
    room.rect = along ? [r2(a), z0, r2(b - a), d] : [x0, r2(a), w, r2(b - a)];
  });
}
/** A new id (the app finds rooms by it): the things in it are told too. */
export function renameRoom(id, to) {
  if (!/^[a-z][A-Za-z0-9]*$/.test(to) || state.scene.rooms[to]) return status(`"${to}": a room's id is letters and numbers, starting with a small letter, and a new one`, false);
  change(`renamed ${id} to ${to}`, (s) => {
    s.rooms = Object.fromEntries(Object.entries(s.rooms).map(([k, v]) => [k === id ? to : k, v]));
    for (const it of s.layout || []) if (it.room === id) it.room = to;
  });
  select({ kind: "room", id: to });
}
export function removeRoom(id) {
  select(null);
  change(`deleted ${id}`, (s) => {
    delete s.rooms[id];
    for (const it of s.layout || []) if (it.room === id) delete it.room;
  });
}

// ── Routes: what someone does, step by step, on a loop (engine/scene/kit.js toStep) ──
// { go: [x, z], act?, y?, face? } walk (or run, swim… as act says) there · { stay: seconds, spot: name, act?, props? }
// (where they stay, which way they face, sitting or standing: the spot's, the same spots as the house's)
// A route's key: "steps" (the cast's first one), "steps2" (the second; else the first's, from halfway), "solo" (one
// there alone; else steps), "local:3" (locals[3]'s).
export const CAST_ROUTES = { steps: "the first one", steps2: "the second one", solo: "one alone" };
export function routeOf(s, key) {
  if (key?.startsWith("local:")) return s.locals?.[Number(key.slice(6))]?.steps;
  return CAST_ROUTES[key] ? s[key] : undefined;
}
const routeLabel = (key) => (key.startsWith("local:") ? `${localLabel(state.scene.locals[Number(key.slice(6))], Number(key.slice(6)))}'s route` : `the cast's ${key}`);
/** A stay's spot, as it is in the scene: { x, z, y, rot, face, pose, … } (resolveScene's), or null. */
export const stepSpot = (st, s = state.scene) => (st?.spot ? resolveScene(s).spots[st.spot] || null : null);
/** Where a step is: [x, z, y] (a stay: its spot's). */
export function stepPoint(st, s = state.scene) {
  if (st.go) return [...st.go, st.y || 0];
  const sp = stepSpot(st, s);
  return sp ? [sp.x, sp.z, sp.y || 0] : [0, 0, 0];
}
// a new spot of the scene's own, for a stay: { at, face?, pose?, y? } → its name (stand, stand2…)
function newSpot(s, sp, base = "stand") {
  const taken = new Set(Object.keys(resolveScene(s).spots));
  let k = base, n = 2;
  while (taken.has(k)) k = `${base}${n++}`;
  (s.spots ??= {})[k] = sp;
  return k;
}
function setRoute(s, key, list) {
  if (key.startsWith("local:")) { const l = s.locals[Number(key.slice(6))]; if (list) l.steps = list; else delete l.steps; }
  else if (list) s[key] = list; else delete s[key];
}
/**
 * A local's first route, from where they stand ([x, z]), on what the scene has: its spots (the nearest first, then the
 * nearest from there; a stay at each, walked to along the walking network, or straight there where it doesn't link
 * them), else its walking points (a round of them, along the network's lines), else null (nowhere to go).
 */
function localRound(s, [x, z]) {
  const data = resolveScene(s), graph = walkGraph(data.nodes, data.edges);
  const near = (list, at, xz) => list.reduce((b, it, i) => { const [px, pz] = xz(it), d = Math.hypot(px - at[0], pz - at[1]); return d < b.d ? { i, d } : b; }, { i: 0, d: Infinity }).i;
  const spots = Object.entries(data.spots).filter(([, sp]) => Number.isFinite(sp.x) && Number.isFinite(sp.z));
  if (spots.length) {
    const order = [];
    for (let at = [x, z]; spots.length;) { const [k, sp] = spots.splice(near(spots, at, ([, p]) => [p.x, p.z]), 1)[0]; order.push([k, sp]); at = [sp.x, sp.z]; }
    const linked = (a, b) => !!(data.nodes[a.node] && data.nodes[b.node] && graph.route(a.node, b.node, { strict: true }));
    return order.flatMap(([k, sp], i) => {
      const prev = order[(i - 1 + order.length) % order.length][1];
      return [...(order.length > 1 && !linked(prev, sp) ? [{ go: [r3(sp.x), r3(sp.z)] }] : []), { stay: sp.stay ?? 5, spot: k }];
    });
  }
  const nodes = Object.keys(data.nodes).filter((n) => data.edges.some((e) => e.includes(n)));
  if (nodes.length < 2) return null;
  // (the nearest point first, then the nearest one not been to yet, along the lines; and back to the first)
  const xz = (n) => data.nodes[n], left = [...nodes], path = [];
  let cur = left.splice(near(left, [x, z], xz), 1)[0];
  const first = cur;
  path.push(cur);
  const walk = (to) => { const r = graph.route(cur, to, { strict: true }); if (r) { path.push(...r.slice(1)); cur = to; } };
  while (left.length) walk(left.splice(near(left, xz(cur), xz), 1)[0]);
  walk(first);
  if (path.at(-1) === first && path.length > 1) path.pop();   // (the loop goes back to it)
  return path.map((n) => ({ go: [r3(xz(n)[0]), r3(xz(n)[1])] }));
}
/** A new route: the cast's starts standing in the middle (steps2: a copy of steps), a local's on the scene's spots. */
export function addRoute(key) {
  let list;
  if (key.startsWith("local:")) {
    const l = state.scene.locals[Number(key.slice(6))];
    list = localRound(state.scene, l.at || [0, 0]);
    if (!list) return status("No route: the scene has no spots or walking points yet (Paths: add a spot, or walking points)", false);
  }
  change(`a route: ${routeLabel(key)}`, (s) => {
    list ??= key !== "steps" && s.steps?.length ? clone(s.steps) : [{ stay: 9, spot: newSpot(s, { at: [key === "steps2" ? 0.35 : -0.35, 0.5], face: 3.142 }) }];
    setRoute(s, key, list);
  });
  select({ kind: "route", key, j: 0 });
}
export function removeRoute(key) {
  select(null);
  change(`took out ${routeLabel(key)}`, (s) => setRoute(s, key, null));
}
const changeStep = (key, what, fn) => change(`${routeLabel(key)}: ${what}`, (s) => fn(routeOf(s, key), s));
/** Moved (or turned: its face) with the gizmo: { x, y, z, turn } in the scene's numbers. A stay moves its spot. */
export function moveStep(key, j, { x, y, z, turn }) {
  const st0 = routeOf(state.scene, key)?.[j];
  if (st0 && !st0.go) {
    const o = ownerOf("spot", st0.spot);
    if (!o) return status(`step ${j + 1}: no spot called ${st0.spot}`, false);
    // (a spot that faces no way keeps it that way, unless it's turned)
    const turned = turn !== undefined && (stepSpot(st0)?.face !== null || Math.abs(turn) > 1e-3) ? turn : undefined;
    return changeStep(key, `moved step ${j + 1} (spot ${st0.spot})`, (_l, s) => writeSpot(s, o, st0.spot, { x, y, z, turn: turned }));
  }
  changeStep(key, `moved step ${j + 1}`, (list) => {
    const st = list[j];
    st.go = [r3(x), r3(z)];
    if (Math.abs(y) > 0.005) st.y = r3(y); else delete st.y;
    if (turn !== undefined && (st.face !== undefined || Math.abs(turn) > 1e-3)) st.face = r3(turn);
  });
}
/**
 * Some of a step's settings (undefined / "" = taken out; type: "go" | "stay" turns one into the other; spot: another
 * spot). A stay's pose and face are its spot's.
 */
export function setStep(key, j, patch) {
  const st0 = routeOf(state.scene, key)?.[j], o = st0?.spot ? ownerOf("spot", st0.spot) : null;
  changeStep(key, `step ${j + 1}`, (list, s) => {
    const st = list[j];
    if (patch.type === "go" && !st.go) { const [x, z, y] = stepPoint(st, s); list[j] = { go: [r3(x), r3(z)], ...(y ? { y: r3(y) } : {}) }; return; }
    if (patch.type === "stay" && st.go) {
      list[j] = { stay: 5, spot: newSpot(s, { at: st.go, ...(st.face !== undefined ? { face: st.face } : {}), ...(st.y ? { y: st.y } : {}) }) };
      return;
    }
    const sp = !st.go && o ? (o.item === null ? s.spots[st.spot] : s.layout[o.item].spots[st.spot]) : null;
    for (const [k, v] of Object.entries(patch)) {
      if (k === "type") continue;
      const into = sp && (k === "pose" || k === "face") ? sp : st;
      if (v === undefined || v === "" || v === null) delete into[k]; else into[k] = v;
    }
  });
}
/** A new step after step j (or at the end): a walk a little further, or a stay (a new spot) where the last one ended. */
export function addStep(key, type, j = null) {
  const list = routeOf(state.scene, key) || [], at = j ?? list.length - 1, from = list[at] ? stepPoint(list[at]) : [0, 0, 0];
  changeStep(key, `a new step`, (l, s) => {
    const st = type === "go"
      ? { go: [r3(from[0] + 0.5), r3(from[1])], ...(from[2] ? { y: from[2] } : {}) }
      : { stay: 5, spot: newSpot(s, { at: [r3(from[0]), r3(from[1])], ...(from[2] ? { y: from[2] } : {}) }) };
    l.splice(at + 1, 0, st);
  });
  select({ kind: "route", key, j: at + 1 });
}
export function removeStep(key, j) {
  if ((routeOf(state.scene, key) || []).length <= 1) return status("A route has one step at least: take the route out instead", false);
  changeStep(key, `took out step ${j + 1}`, (l) => l.splice(j, 1));
  select({ kind: "route", key, j: Math.max(0, j - 1) });
}
/** Step j one earlier (by = -1) or later (+1). */
export function shiftStep(key, j, by) {
  const n = (routeOf(state.scene, key) || []).length, k = j + by;
  if (k < 0 || k >= n) return;
  changeStep(key, `moved step ${j + 1} ${by < 0 ? "up" : "down"}`, (l) => { [l[j], l[k]] = [l[k], l[j]]; });
  select({ kind: "route", key, j: k });
}

// ── An asset of the library (its parts are like a scene's own: the same actions) ──
/** The same part on the other side (x → −x): a left leg from a right one; a mesh is mirrored too. */
export function mirrorPart(i) {
  const p = clone(state.scene.parts[i]);
  delete p.name;
  const at = atOf(p);
  p.at = [r3(-at[0]), at[1], at[2]];
  if (p.rot) p.rot = [p.rot[0], r1(-p.rot[1]), r1(-p.rot[2])].map((v) => (Object.is(v, -0) ? 0 : v));
  if (p.shape === "mesh") { if (p.flip) delete p.flip; else p.flip = true; }
  let j;
  change(`mirrored ${partLabel(state.scene.parts[i], i)}`, (s) => { j = s.parts.push(p) - 1; });
  select({ kind: "part", i: j });
}
/** Down (or up) so it stands on the floor (as if it isn't turned). */
export function floorPart(i) {
  const p = state.scene.parts[i];
  if (p.in) return status("It's in a group: move the group instead", false);
  setPart(i, { at: [atOf(p)[0], r3((p.size?.[1] ?? 0.3) / 2), atOf(p)[2]] }, `put ${partLabel(p, i)} on the floor`);
}
const settingId = (label) => label.trim().toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : "")).replace(/^[^a-z]+/, "");
/**
 * A part's colour as a setting each placed copy can change ("Fabric"): every part of that colour joins it. A part made
 * of a material with no colour of its own: the setting tints it (it starts in the material's colour), it alone.
 */
export function makeColorSetting(i, label) {
  const part = state.scene.parts[i], own = typeof part.color === "string" && part.color.startsWith("#");
  const color = own ? part.color : !part.color && part.material?.startsWith("@") ? MATERIALS[part.material.slice(1)]?.color : null;
  const id = settingId(label);
  if (!id || state.scene.params?.[id]) return status(`"${label}": a new name for a setting, please`, false);
  if (!color) return status("Give it a colour first", false);
  change(`colour setting ${label}`, (s) => {
    (s.params ??= {})[id] = { label: label.trim(), type: "color", default: color };
    if (own) { for (const p of s.parts) if (p.color === color) p.color = id; } else s.parts[i].color = id;
  });
}
/** A new setting with nothing using it yet ("color": a colour; "material": what it's made of): parts pick it then. */
export function addSetting(type, label) {
  const id = settingId(label);
  if (!id || state.scene.params?.[id]) return status(`"${label}": a new name for a setting, please`, false);
  change(`${type} setting ${label}`, (s) => {
    (s.params ??= {})[id] = { label: label.trim(), type, default: type === "color" ? "#C8B8A0" : `@${MATERIALS.linen ? "linen" : Object.keys(MATERIALS)[0]}` };
  });
}
// ── Materials (engine/core/materials.js): what a part is made of, "@oak"; or a setting of type "material" ──
// (its finish is the material's: the part's own goes; its own colour goes too, unless it's a setting: that tints it)
const madeOf = (t, material) => {
  t.material = material;
  for (const k of ["finish", "rough", "metal", "opacity", "emissive"]) delete t[k];
  if (typeof t.color === "string" && t.color.startsWith("#")) delete t.color;
};
/** Paint a part with a material of the library (its id): it's made of it. */
export function paintPart(i, id) {
  const p = state.scene.parts?.[i];
  if (!p || p.material === `@${id}`) return;
  if (["light", "character", "text", "picture"].includes(p.shape)) return status(`A ${p.shape} isn't made of anything`, false);
  change(`${partLabel(p, i)}: made of ${id}`, (s) => madeOf(s.parts[i], `@${id}`));
}
/** A part's material: "@oak", a material setting's name, or "" (none: a colour and a finish of its own again). */
export function setPartMaterial(i, value) {
  const p = state.scene.parts[i];
  if (!value) {
    const was = p.material?.startsWith("@") ? MATERIALS[p.material.slice(1)] : null;
    return change(`${partLabel(p, i)}: no material`, (s) => {
      const t = s.parts[i];
      delete t.material;
      if (t.color === undefined) t.color = was?.color || "#C8B8A0";
      if (was?.finish) t.finish = was.finish;
    });
  }
  change(`${partLabel(p, i)}: made of ${value.replace(/^@/, "")}`, (s) => madeOf(s.parts[i], value));
}
/** A part's material as a setting each placed copy can change ("Cover"): every part of that material joins it. */
export function makeMaterialSetting(i, label) {
  const material = state.scene.parts[i].material;
  const id = label.trim().toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : "")).replace(/^[^a-z]+/, "");
  if (!id || state.scene.params?.[id]) return status(`"${label}": a new name for a setting, please`, false);
  if (typeof material !== "string" || !material.startsWith("@")) return status("Give it a material first", false);
  change(`material setting ${label}`, (s) => {
    (s.params ??= {})[id] = { label: label.trim(), type: "material", default: material };
    for (const p of s.parts) if (p.material === material) p.material = id;
  });
}
/** A setting's label or default (undefined: left as it is). */
export function setSetting(id, patch) {
  change(`setting ${id}`, (s) => { const d = s.params[id]; for (const [k, v] of Object.entries(patch)) if (v !== undefined) d[k] = v; });
}
/** No longer a setting: its parts get its colour (or material) back. */
export function removeSetting(id) {
  change(`took out setting ${id}`, (s) => {
    const d = s.params[id];
    for (const p of s.parts || []) for (const k of ["color", "fg", "shirt", "material"]) if (p[k] === id) p[k] = d.default;
    delete s.params[id];
  });
}

// ── A character: { id, emoji, label, look } (a cast member's: also "book") ──
/** How a character is shown while you dress them (the character workshop's poses). */
export const CHAR_POSES = {
  stand: { label: ":person: Standing", act: "idle" }, wave: { label: ":hand: Waving", act: "wave" }, walk: { label: ":footprints: Walking", walk: true },
  dance: { label: ":music: Dancing", act: "dance" }, read: { label: ":book-open: Reading (a chair)", act: "read", pose: "chair" },
  type: { label: ":laptop: At a laptop", act: "type", pose: "chair" }, movie: { label: ":popcorn: On the sofa", act: "movie", pose: "sofa" },
  sleep: { label: ":bed: Asleep", act: "sleep", pose: "bed" }, cook: { label: ":cooking-pot: Cooking", act: "stir" }, toast: { label: ":wine: A drink in hand", act: "toast" },
  run: { label: ":rabbit: Running", act: "run" }, stretch: { label: ":person-standing: Stretching", act: "stretch" }, yoga: { label: ":person-standing: Yoga", act: "yoga" },
};
/** How the cat by an asset is shown (to see how big it is): the workshop's poses, and just sitting or lying there. */
export const REF_POSES = {
  stand: CHAR_POSES.stand, chair: { label: ":armchair: Sitting (a chair)", act: "idle", pose: "chair" },
  sofa: { label: ":sofa: Sitting (a sofa)", act: "idle", pose: "sofa" }, bed: { label: ":bed: Lying (a bed)", act: "idle", pose: "bed" },
  ...Object.fromEntries(Object.entries(CHAR_POSES).filter(([id]) => id !== "stand")),
};
/** What they wear, some of it: { animal, fur, top, topColor, pants, pantsColor, hat, acc } (a new animal: its first fur). */
export function setLook(patch, what) {
  const next = { ...state.scene.look, ...patch };
  if (patch.animal && !patch.fur && patch.animal !== state.scene.look?.animal) next.fur = animalOf(patch.animal).furs[0];
  change(what || `look: ${Object.keys(patch).join(", ")}`, (s) => { s.look = normalizeLook(next, s.id); });
}
/** :dices: Another outfit (the same animal). */
export function randomOutfit() {
  const l = randomLook(state.scene.look?.animal);
  setLook({ ...l, fur: state.scene.look?.fur || l.fur }, "a random outfit");
}

// ── A scene's timeline (engine/scene/timeline.js): { length, loop, tracks: [people's clips, things' keys, the camera's] } ──
// The picked one: { kind: "track", t } | { kind: "clip", t, i } | { kind: "tkey", t, i } (t: the track's number).
// An asset: the same, on the animation being shown (store.js tlOf).
/** A timeline for the scene (20 s, looping): then tracks. */
export function addTimeline() {
  change("a timeline", (s) => { s.timeline = { length: 20, loop: true, tracks: [] }; });
}
export function setTimeline(patch, what = "the timeline") {
  change(what, (s) => { const tl = tlOf(s); for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete tl[k]; else tl[k] = v; } });
}
/** No timeline any more (the scene lives on its own again); an asset: the animation being shown goes. */
export function removeTimeline() {
  if (state.doc === "asset") return removeAnimation(state.anim);
  select(null);
  change("took out the timeline", (s) => { delete s.timeline; });
}
/** Who or what a track can be: the cast, the locals, the named things (parts, groups, placed things), the camera. */
export function trackTargets(s = state.scene) {
  // an asset's animation: its named parts and groups
  if (state.doc === "asset") return [...new Set([...Object.keys(s.groups || {}), ...(s.parts || []).map((p) => p.name)].filter(Boolean))].map((n) => ({ target: n, label: n, person: false }));
  const cast = (state.config?.cast || []).slice(0, 2).map((c, n) => ({ target: `cast:${n}`, label: `${badgeText(c)} ${c.label}`.trim(), person: true }));
  const locals = (s.locals || []).map((l, i) => ({ target: `local:${l.name || i}`, label: l.name || `local ${i + 1}`, person: true }));
  const things = [...new Set([...(s.layout || []).map((it) => it.name), ...Object.keys(s.groups || {}), ...(s.parts || []).map((p) => p.name), ...(s.lights || []).map((l) => l.name)].filter(Boolean))]
    .map((n) => ({ target: n, label: n, person: false }));
  const cams = camerasOf(s).map((c) => ({ target: c.name, label: `camera ${c.name}`, person: false, camera: true }));
  if (!cams.length) cams.push({ target: "camera", label: "The camera", person: false, camera: true });   // (an older timeline's)
  return [...(s.rooms ? [] : cast), ...locals, ...things.filter((x) => !cams.some((c) => c.target === x.target)), ...cams,
    ...(camerasOf(s).length > 1 ? [{ target: "cuts", label: "Cuts", person: false, cuts: true }] : []),
    { target: "look", label: "The look", person: false, look: true }];   // (:cloud-sun: its sky, HDRI, fog, night: LOOK_PROPS)
}
/** A new track: someone's (clips), a thing's (keys of one of its settings: prop), the camera's (keys). */
export function addTrack(target, prop = "turnY") {
  const person = /^(cast|local):/.test(target);
  const camera = target === "camera" || target === "cuts" || camerasOf(state.scene).some((c) => c.name === target);
  const tr = person ? { target, clips: [] } : camera ? { target, keys: [] } : { target, prop, keys: [] };
  if (target.startsWith("cast:")) tr.from = castStart(null, Number(target.slice(5)));
  let t;
  change(`a track: ${target}`, (s) => { t = (tlOf(s).tracks ??= []).push(tr) - 1; });
  select({ kind: "track", t });
}
export function setTrack(t, patch, what = "a track") {
  change(what, (s) => { const tr = tlOf(s).tracks[t]; for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete tr[k]; else tr[k] = v; } });
}
export function removeTrack(t) {
  select(null);
  change(`took out a track`, (s) => { tlOf(s).tracks.splice(t, 1); });
}
const rt = (v) => Math.round(v * 100) / 100;
/** A clip at a moment: someone does something there for 2 s (go: they go somewhere, a little further on). */
export function addClip(t, at, type = "act") {
  const tr = tlOf(state.scene).tracks[t], start = personStart(state.scene, tr);
  const clip = type === "go" ? { at: rt(at), go: [r3(start[0] + 0.6), r3(start[1])] } : { at: rt(at), act: "wave", for: 2 };
  let i;
  change(`a clip at ${clip.at} s`, (s) => { i = (tlOf(s).tracks[t].clips ??= []).push(clip) - 1; });
  select({ kind: "clip", t, i });
}
export function setClip(t, i, patch, what = "a clip") {
  change(what, (s) => {
    const k = tlOf(s).tracks[t].clips[i];
    for (const [key, v] of Object.entries(patch)) { if (v === undefined || v === "") delete k[key]; else k[key] = v; }
    if (k.go !== undefined) { delete k.act; delete k.for; delete k.pose; delete k.props; } else delete k.as;
  });
}
/** A clip to a go (they walk somewhere: where they are, a little further on) or an act (they do something there). */
export function setClipType(t, i, type) {
  const k = tlOf(state.scene).tracks[t].clips[i];
  if (type === "go" && k.go === undefined) setClip(t, i, { go: [r3(personStart(state.scene, tlOf(state.scene).tracks[t])[0] + 0.6), r3(personStart(state.scene, tlOf(state.scene).tracks[t])[1])] }, "now a walk");
  if (type === "act" && k.go !== undefined) setClip(t, i, { go: undefined, act: "wave", for: 2 }, "now something to do");
}
export function removeClip(t, i) {
  select({ kind: "track", t });
  change(`took out a clip`, (s) => { tlOf(s).tracks[t].clips.splice(i, 1); });
}
/** Where someone is at 0: the cast's track's from, a local's own place. */
export function personStart(s, tr) {
  if (!tr) return [0, 0];
  if (tr.target.startsWith("cast:")) return castStart(tr, Number(tr.target.slice(5)));
  const key = tr.target.slice(6), i = (s.locals || []).findIndex((l, j) => l.name === key || String(j) === key);
  return s.locals?.[i]?.at || [0, 0];
}
/** A key at a moment: value (a thing's setting, the camera's { at, look }). */
export function addTlKey(t, at, value) {
  let i;
  change(`a key at ${rt(at)} s`, (s) => {
    const keys = (tlOf(s).tracks[t].keys ??= []);
    const same = keys.findIndex((k) => Math.abs(k[0] - at) < 0.02);
    if (same >= 0) { keys[same][1] = value; i = same; } else i = keys.push([rt(at), value]) - 1;
  });
  select({ kind: "tkey", t, i });
}
/** The name a picked thing goes by on the timeline (a placed thing, a part, a group), or null (no name: it can't have keys). */
export function targetName(sel, s = state.scene) {
  if (sel?.kind === "item") return s.layout?.[sel.i]?.name || null;
  if (sel?.kind === "part") return s.parts?.[sel.i]?.name || null;
  if (sel?.kind === "group") return sel.name;
  if (sel?.kind === "light") return s.lights?.[sel.i]?.name || null;
  return null;
}
/** Keys at a moment for a named thing: values { x: 1.2, turnY: 90… } (each setting its own track: made if it isn't there). */
export function keyThing(target, values, at) {
  if (!tlOf(state.scene)) return status(state.doc === "asset" ? "No animation shown: pick or make one first (:clapperboard: Animation)" : "No timeline yet: :clapperboard: Timeline, then ＋ Timeline", false);
  change(`keyed ${target} at ${rt(at)} s`, (s) => {
    const tracks = (tlOf(s).tracks ??= []);
    for (const [prop, v] of Object.entries(values)) {
      let tr = tracks.find((x) => x.target === target && x.prop === prop);
      if (!tr) tracks.push((tr = { target, prop, keys: [] }));
      const same = tr.keys.findIndex((k) => Math.abs(k[0] - at) < 0.02);
      if (same >= 0) tr.keys[same][1] = v; else tr.keys.push([rt(at), v]);
    }
  });
}
export function setTlKey(t, i, at, value, what = "a key") {
  change(what, (s) => { const k = tlOf(s).tracks[t].keys; k[i] = k[i]?.length > 2 ? [rt(at), value, k[i][2]] : [rt(at), value]; });   // (its ease kept)
}
/** How a key leaves for the next one (engine/scene/keys.js): "smooth" (the default: not written), "linear", "in",
 *  "out", "hold", or a bezier [x1, y1, x2, y2]. */
export function setTlKeyEase(t, i, ease) {
  const label = Array.isArray(ease) ? "a bezier" : EASE_KINDS.find((e) => e[0] === ease)?.[1].toLowerCase() || ease;
  change(`the key leaves: ${label}`, (s) => {
    const k = tlOf(s).tracks[t].keys[i];
    if (!ease || ease === "smooth") k.length = 2; else k[2] = Array.isArray(ease) ? ease.map((x) => Math.round(x * 1000) / 1000) : ease;
  });
}
/** Keys moved together in time (an aggregate row's moment: every key of a thing's tracks at it): [{ t, i }], by seconds. */
export function shiftTlKeys(members, by, what = `keys moved by ${rt(by)} s`) {
  if (!members.length || !by) return;
  change(what, (s) => { for (const { t, i } of members) { const k = tlOf(s).tracks[t]?.keys?.[i]; if (k) k[0] = rt(Math.max(0, k[0] + by)); } });
}
/** Keys put at new moments (a selection dragged or stretched): [{ t, i, at }], one step. */
export function retimeTlKeys(list, what = `${list.length} keys moved`) {
  if (!list.length) return;
  change(what, (s) => { for (const { t, i, at } of list) { const k = tlOf(s).tracks[t]?.keys?.[i]; if (k) k[0] = rt(Math.max(0, at)); } });
}
// copied keys (Ctrl C), for Ctrl V at the playhead: each by its track's target and prop, its time from the first one's
let keyClip = [];
/** Ctrl C on picked keys: [{ t, i }]. */
export function copyTlKeys(list) {
  const tracks = tlOf(state.scene)?.tracks || [];
  const ks = list.map(({ t, i }) => ({ tr: tracks[t], k: tracks[t]?.keys?.[i] })).filter((x) => x.k);
  if (!ks.length) return;
  const first = Math.min(...ks.map((x) => x.k[0]));
  keyClip = ks.map(({ tr, k }) => ({ target: tr.target, prop: tr.prop, rel: k[0] - first, key: clone(k) }));
  status(`Copied ${ks.length} key${ks.length > 1 ? "s" : ""}: Ctrl V puts them at the playhead`);
}
export const hasKeyClip = () => keyClip.length > 0;
/** Ctrl V: the copied keys from the playhead on, each on its own track (the same thing and number); a key already at
 *  that moment is replaced. Tracks that aren't in this timeline: left out (said). The pasted keys are picked. */
export function pasteTlKeys(at) {
  if (!keyClip.length || !tlOf(state.scene)) return;
  const made = [];
  let missing = 0;
  change(`pasted ${keyClip.length} key${keyClip.length > 1 ? "s" : ""} at ${rt(at)} s`, (s) => {
    const tracks = tlOf(s).tracks || [];
    for (const c of keyClip) {
      const t = tracks.findIndex((tr) => tr.target === c.target && tr.prop === c.prop && Array.isArray(tr.keys));
      if (t < 0) { missing++; continue; }
      const when = rt(at + c.rel), keys = tracks[t].keys, k = [when, ...clone(c.key).slice(1)];
      const same = keys.findIndex((x) => Math.abs(x[0] - when) < 0.02);
      if (same >= 0) keys[same] = k; else keys.push(k);
      made.push({ kind: "tkey", t, i: same >= 0 ? same : keys.length - 1 });
    }
  });
  pickMany(made);
  if (missing) status(`${missing} of the copied keys have no track here (${[...new Set(keyClip.map((c) => c.target))].join(", ")}): left out`, false);
}
// ── markers: named moments (timeline.markers: [{ at, name }]): on the ruler, snapped to; pages play from, to and wait
// for them by name (world.timeline) ──
/** A name no other marker has: "marker", "marker 2"… */
function markerName(s, base = "marker") {
  const have = new Set((tlOf(s)?.markers || []).map((m) => m.name));
  if (!have.has(base)) return base;
  for (let n = 2; ; n++) if (!have.has(`${base} ${n}`)) return `${base} ${n}`;
}
/** A marker at a moment (picked, to name it). */
export function addMarker(at) {
  let i;
  const name = markerName(state.scene);
  change(`a marker "${name}" at ${rt(at)} s`, (s) => { i = (tlOf(s).markers ??= []).push({ at: rt(at), name }) - 1; });
  select({ kind: "marker", i });
}
/** A marker's moment or name ({ at, name }); a name another marker has: not taken (said). */
export function setMarker(i, patch, what = "a marker") {
  const ms = tlOf(state.scene)?.markers || [];
  if (patch.name !== undefined) {
    const name = String(patch.name).trim();
    if (!name) return status("A marker needs a name: a page finds it by its name", false);
    if (ms.some((m, j) => j !== i && m.name === name)) return status(`There's a marker "${name}" already: a page finds a marker by its name`, false);
    patch = { ...patch, name };
  }
  change(what, (s) => { const m = tlOf(s).markers[i]; if (patch.at !== undefined) m.at = rt(Math.max(0, patch.at)); if (patch.name !== undefined) m.name = patch.name; });
}
export function removeMarker(i) {
  select(null);
  change("took out a marker", (s) => { const tl = tlOf(s); tl.markers.splice(i, 1); if (!tl.markers.length) delete tl.markers; });
}
/** Takes out keys (an aggregate row's moment): [{ t, i }]. */
export function removeTlKeys(members) {
  select(null);
  change(`took out ${members.length} keys`, (s) => {
    const by = new Map();
    for (const { t, i } of members) by.set(t, [...(by.get(t) || []), i]);
    for (const [t, is] of by) for (const i of is.sort((a, b) => b - a)) tlOf(s).tracks[t].keys.splice(i, 1);
  });
}
export function removeTlKey(t, i) {
  select({ kind: "track", t });
  change(`took out a key`, (s) => { tlOf(s).tracks[t].keys.splice(i, 1); });
}
/** Every clip's [start, end] (the timeline's seconds) for someone's track, as it will play. */
export function clipSpans(s, tr) {
  const tl = tlOf(s);
  return personSteps(tr, { start: personStart(s, tr), length: tl.length || 10, loop: tl.loop !== false, data: resolveScene(s) }).spans;
}

// ── An asset's animations (engine/scene/animations.js): animations: { name: { length, loop, end, tracks, motions } },
// default: the one it plays where it's placed. state.anim: the one shown and edited (null: still) ──
const ANIM_NAME = /^[A-Za-z][\w-]*$/;
/** Show (and edit) one of them, or still (null). */
export function showAnimation(name) {
  state.anim = name && state.scene.animations?.[name] ? name : null;
  state.tl.t = 0;
  state.playing = false;
  if (["track", "clip", "tkey"].includes(state.sel?.kind)) select(null);
  state.bottom = state.anim ? "timeline" : state.bottom;
  state.version++;
}
const freeAnimName = (base = "move") => { let n = 1; while (state.scene.animations?.[`${base}${n}`]) n++; return `${base}${n}`; };
/** A new animation (2 s, once): then keys on the timeline. The first one is what it plays where it's placed. */
export function addAnimation(name = freeAnimName()) {
  if (!ANIM_NAME.test(name) || name === "still" || state.scene.animations?.[name]) return status(`"${name}": an animation's name is letters and numbers, and one it doesn't have yet`, false);
  change(`an animation: ${name}`, (s) => {
    const first = !s.animations || !Object.keys(s.animations).length;
    (s.animations ??= {})[name] = { length: 2, loop: false, tracks: [] };
    if (first && s.motions?.length) { s.animations.moving = { loop: true, motions: s.motions }; delete s.motions; s.default ??= "moving"; }   // (an older one: its motions too)
  });
  showAnimation(name);
}
export function setAnimation(name, patch, what = `the animation ${name}`) {
  change(what, (s) => { const a = s.animations[name]; for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete a[k]; else a[k] = v; } });
}
export function renameAnimation(name, to) {
  if (to === name) return;
  if (!ANIM_NAME.test(to) || to === "still" || state.scene.animations?.[to]) return status(`"${to}": letters and numbers, and a name it doesn't have yet`, false);
  change(`renamed ${name} to ${to}`, (s) => {
    s.animations = Object.fromEntries(Object.entries(s.animations).map(([k, v]) => [k === name ? to : k, v]));
    if (s.default === name) s.default = to;
  });
  if (state.anim === name) state.anim = to;
}
export function removeAnimation(name) {
  if (!name) return;
  if (state.anim === name) { state.anim = null; select(null); }
  change(`took out the animation ${name}`, (s) => {
    delete s.animations[name];
    if (s.default === name) delete s.default;
    if (!Object.keys(s.animations).length) delete s.animations;
  });
}
export function copyAnimation(name) {
  const to = freeAnimName(name.replace(/\d+$/, ""));
  change(`copied ${name}`, (s) => { s.animations[to] = clone(s.animations[name]); });
  showAnimation(to);
}
/** What it plays where it's placed (unless the place says otherwise): a name, or still. */
export function setDefaultAnimation(name) {
  change(name ? `plays ${name} where it's placed` : "still where it's placed", (s) => { if (name) s.default = name; else delete s.default; });
}
/** A motion in an animation (what turns or sways on its own), or one changed / taken out. */
export function addMotion(name, m) {
  change(`a motion in ${name}`, (s) => { (s.animations[name].motions ??= []).push(m); });
}
export function setMotion(name, j, patch, what = "a motion") {
  change(what, (s) => { const m = s.animations[name].motions[j]; for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete m[k]; else m[k] = v; } });
}
export function removeMotion(name, j) {
  change("took out a motion", (s) => { const a = s.animations[name]; a.motions.splice(j, 1); if (!a.motions.length) delete a.motions; });
}

// ── An animation (:music: Moves): { id, emoji, label, pose (what it starts from), loop (seconds), keys: [{ at, arm: [their
// right, their left], … }], waves: [{ joint, amp, period, phase }], holds } (engine/content/moves/README.md). M.key: the picked key ──
const mr1 = (v) => Math.round(v * 10) / 10;
const roundCh = (name, v) => { const f = CHANNELS[name].move ? r3 : mr1; return Array.isArray(v) ? v.map(f) : f(v); };
const poseIn = (mv, at) => playMove({ ...clone(mv), keys: [...mv.keys].sort((a, b) => a.at - b.at) }, basePose(mv.pose || "stand"), at, 0);
/** What a joint shows at a moment of the animation (a key's "following" value). */
export const channelAt = (mv, name, at) => channelOf(poseIn(mv, at), name, basePose(mv.pose || "stand"));
// a joint the animation doesn't move yet: every key gets what it shows now (else setting it in one key would hold it
// there all the time)
function ensureChannel(s, name) {
  if (s.keys.some((k) => k[name] !== undefined)) return;
  const values = s.keys.map((k) => roundCh(name, channelAt(s, name, k.at)));
  s.keys.forEach((k, i) => { k[name] = values[i]; });
}
const sortKeys = (s, keep) => { s.keys.sort((a, b) => a.at - b.at); return keep ? s.keys.indexOf(keep) : null; };
/** A key at tt (what plays there, for every joint the animation already moves: nothing jumps); one there already: picked. */
export function addMoveKey(tt) {
  const mv = state.scene, same = mv.keys.findIndex((k) => Math.abs(k.at - tt) < 0.02);
  M.playing = false;
  if (same >= 0) { M.key = same; return same; }
  const k = { at: r3(tt) };
  for (const name of new Set(mv.keys.flatMap((x) => Object.keys(x)).filter((n) => CHANNELS[n]))) k[name] = roundCh(name, channelAt(mv, name, tt));
  change(`a key at ${k.at} s`, (s) => { s.keys.push(k); M.key = sortKeys(s, s.keys.at(-1)); });
  return M.key;
}
/** Change the picked key: fn(key, ensure(name)) (ensure: a joint not moved yet gets its values in every key first). */
export function editMoveKey(fn, what) {
  if (M.key === null || !state.scene.keys[M.key]) return;
  change(what, (s) => {
    const k = s.keys[M.key];
    fn(k, (name) => ensureChannel(s, name));
    M.key = sortKeys(s, k);
  });
}
/** A joint of the picked key: value (a pair: j = 0 their right, 1 their left). */
export function setMoveChannel(name, j, v) {
  editMoveKey((k, ensure) => { ensure(name); if (j >= 0) k[name][j] = v; else k[name] = v; }, `${name} in key ${M.key + 1}`);
}
/** Ticked: this key sets the joint (from what it shows now); not: it follows the keys around it. */
export function toggleMoveChannel(name, on) {
  const now = roundCh(name, channelAt(state.scene, name, state.scene.keys[M.key].at));
  editMoveKey((k, ensure) => { if (on) { ensure(name); k[name] ??= now; } else delete k[name]; }, `${name} ${on ? "set" : "freed"} in key ${M.key + 1}`);
}
// ── a joint's own track (one number of the skeleton, its keys only): its key moved in time, a key of it alone, out ──
// (a key with nothing left to set goes; one at the same moment (±5 ms) is shared)
const keyAtTime = (s, at) => s.keys.find((k) => Math.abs(k.at - at) < 0.005);
const setsNothing = (k) => !Object.keys(k).some((n) => CHANNELS[n]);
// a key's curve of a joint (its ease, handles): taken out (none left: no curve at all)
function dropCurve(k, name) {
  if (!k.curve?.[name]) return;
  delete k.curve[name];
  if (!Object.keys(k.curve).length) delete k.curve;
}
/** Joint `name`'s key in key i, moved to time `at` (the rest of key i stays where it is). */
export function moveChannelKey(name, i, at) {
  const mv = state.scene, from = mv.keys[i];
  if (!from || from[name] === undefined) return;
  at = Math.max(0, Math.min(mv.loop - 0.01, r3(at)));
  if (Math.abs(at - from.at) < 0.005) return;
  change(`${name}: its key to ${at} s`, (s) => {
    const k = s.keys[i], v = k[name], curve = k.curve?.[name];
    delete k[name];
    dropCurve(k, name);
    if (setsNothing(k)) s.keys.splice(i, 1);
    let to = keyAtTime(s, at);
    if (!to) { to = { at }; s.keys.push(to); }
    to[name] = v;
    if (curve) (to.curve ??= {})[name] = curve;   // (its curve goes with it)
    M.key = sortKeys(s, to);
  });
}
/** A key of joint `name` alone at time `at` (as it is there now). */
export function addChannelKey(name, at) {
  const mv = state.scene;
  at = Math.max(0, Math.min(mv.loop - 0.01, r3(at)));
  const v = roundCh(name, channelAt(mv, name, at));
  M.playing = false;
  change(`${name}: a key at ${at} s`, (s) => {
    let to = keyAtTime(s, at);
    if (!to) { to = { at }; s.keys.push(to); }
    to[name] ??= v;
    M.key = sortKeys(s, to);
  });
}
/** Joint `name` at time `at` is v (a pair: j 0 their right, 1 their left): in the key there, or a key of it alone. */
export function setChannelAt(name, j, v, at) {
  const mv = state.scene;
  at = Math.max(0, Math.min(mv.loop - 0.01, r3(at)));
  const now = roundCh(name, channelAt(mv, name, at));
  M.playing = false;
  change(`${name} at ${at} s`, (s) => {
    ensureChannel(s, name);
    let to = keyAtTime(s, at);
    if (!to) { to = { at }; s.keys.push(to); }
    to[name] ??= now;
    if (j >= 0) to[name][j] = v; else to[name] = v;
    M.key = sortKeys(s, to);
  });
}
/** Joint `name` out of key i (it follows the keys around it there); the key goes if it sets nothing else. */
export function removeChannelKey(name, i) {
  const k = state.scene.keys[i];
  if (!k || k[name] === undefined) return;
  change(`${name}: freed at ${k.at} s`, (s) => {
    delete s.keys[i][name];
    dropCurve(s.keys[i], name);
    if (setsNothing(s.keys[i])) { s.keys.splice(i, 1); M.key = null; }
  });
}
// ── a joint's curve (the :audio-waveform: Curves view): how it goes on from a key to the next, and a bezier's handles ──
const trackOf = (s, name) => s.keys.filter((k) => k[name] !== undefined).sort((a, b) => a.at - b.at);
// a ball joint's numbers go together (one joint, one way of going on): the shoulder's forward, out and twist
const curveGroup = (name) => { const c = CHANNELS[name], b = c && SKELETONS.body?.bones.find((x) => x.id === c.bone);
  return b?.ball ? Object.keys(CHANNELS).filter((n) => CHANNELS[n].bone === b.id && CHANNELS[n].turn) : [name]; };
// a key's handle of a joint ("in" | "out") as auto would have it, to start a bezier from (a pair: each side)
function autoHandle(ks, n, name, which, L) {
  const pair = CHANNELS[name].pair, hs = pair ? [0, 1].map((j) => handleOf(ks, n, name, j, which, L)) : [handleOf(ks, n, name, -1, which, L)];
  return [r3(hs[0][0]), pair ? hs.map(([, v]) => roundCh(name, v)) : roundCh(name, hs[0][1])];
}
// a key's curve of a joint, tidied: what's as it would be anyway (left: as the key before leaves; right: as the key
// says) goes, and handles only where that side is a bezier
function tidyCurve(s, k, name) {
  const c = k.curve?.[name];
  if (!c) return;
  if (c.ease !== undefined) { c.right ??= c.ease; delete c.ease; }   // (the old one-for-both: its leaving side)
  const ks = trackOf(s, name), n = ks.indexOf(k), prev = ks[(n - 1 + ks.length) % ks.length];
  if (c.right !== "bezier") delete c.out;
  if ((c.left ?? curveOf(prev, name)) !== "bezier") delete c.in;
  if (c.right === (k.ease ?? "smooth")) delete c.right;
  if (prev !== k && c.left === curveOf(prev, name)) delete c.left;
  if (!Object.keys(c).length) dropCurve(k, name);
}
/**
 * Joint `name` at key i: how it leaves (side "right"), arrives (side "left"), or both: hold (leaving only), linear,
 * smooth, auto, bezier (that side's handle, as auto would have it, to drag).
 */
export function setChannelCurve(name0, i, ease, side = "both") {
  if (state.scene.keys[i]?.[name0] === undefined) return;
  const what = side === "left" ? "arrives" : side === "right" ? "leaves" : "goes";
  change(`${name0}: ${what} ${ease} at ${state.scene.keys[i].at} s`, (s) => {
    for (const name of curveGroup(name0)) {
      const k = s.keys[i];
      if (k[name] === undefined) continue;
      const ks = trackOf(s, name), n = ks.indexOf(k), L = s.loop || 2;
      const c = (k.curve ??= {})[name] ??= {};
      if (c.ease !== undefined) { c.right ??= c.ease; delete c.ease; }
      if (side !== "left") { c.right = ease; if (ease === "bezier") c.out ??= autoHandle(ks, n, name, "out", L); }
      if (side !== "right" && ease !== "hold") { c.left = ease; if (ease === "bezier") c.in ??= autoHandle(ks, n, name, "in", L); }
      tidyCurve(s, k, name);
    }
  });
}
/** Every key of joint `name`: both sides ease. */
export function setChannelCurveAll(name0, ease) {
  change(`${name0}: ${ease} at every key`, (s) => {
    for (const name of curveGroup(name0)) {
      const ks = trackOf(s, name), L = s.loop || 2;
      ks.forEach((k, n) => {
        const c = (k.curve ??= {})[name] ??= {};
        delete c.ease;
        c.right = ease;
        if (ease !== "hold") c.left = ease; else delete c.left;
        if (ease === "bezier") { c.out ??= autoHandle(ks, n, name, "out", L); c.in ??= autoHandle(ks, n, name, "in", L); }
      });
      for (const k of ks) tidyCurve(s, k, name);
    }
  });
}
/** A bezier's handle of joint `name` at key i: which "in" | "out", side j (−1: not a pair), to [seconds, value] from the key. */
export function setChannelHandle(name, i, which, j, [dt, dv]) {
  change(`${name}: a handle at ${state.scene.keys[i].at} s`, (s) => {
    const c = (s.keys[i].curve ??= {})[name] ??= {}, pair = CHANNELS[name].pair;
    const old = c[which] || [0, pair ? [0, 0] : 0];
    const v = pair ? [...(Array.isArray(old[1]) ? old[1] : [old[1], old[1]])] : dv;
    if (pair) v[j] = roundCh(name, dv);
    c[which] = [r3(dt), pair ? v : roundCh(name, dv)];
  });
}
export function setMoveKeyAt(at) {
  editMoveKey((k) => { k.at = Math.max(0, Math.min(state.scene.loop - 0.01, r3(at))); }, `key ${M.key + 1} moved to ${r3(at)} s`);
}
/** ⧉ copy to the playhead (or a quarter of the loop later), ⇋ mirror (right :arrow-left-right: left), :trash: delete. */
export function moveKeyOp(op) {
  const i = M.key, mv = state.scene;
  if (i === null || !mv.keys[i]) return;
  if (op === "del") { M.key = null; return change(`deleted key ${i + 1}`, (s) => { s.keys.splice(i, 1); }); }
  if (op === "mirror") return editMoveKey((k) => {
    for (const name of Object.keys(k)) { if (CHANNELS[name]?.pair) k[name] = [k[name][1], k[name][0]]; else if (CHANNELS[name]?.flip) k[name] = -k[name]; }
    for (const [name, c] of Object.entries(k.curve || {})) for (const w of ["in", "out"]) {
      if (!c[w]) continue;
      if (CHANNELS[name]?.pair && Array.isArray(c[w][1])) c[w][1] = [c[w][1][1], c[w][1][0]];
      else if (CHANNELS[name]?.flip) c[w][1] = -c[w][1];
    }
  }, `mirrored key ${i + 1}`);
  if (op === "copy") {
    let tt = M.t;
    if (Math.abs(tt - mv.keys[i].at) < 0.05) tt = (mv.keys[i].at + mv.loop / 4) % mv.loop;
    const c = { ...clone(mv.keys[i]), at: r3(tt) };
    change(`copied key ${i + 1} to ${c.at} s`, (s) => { s.keys.push(c); M.key = sortKeys(s, s.keys.at(-1)); });
  }
}
/** One round's length: the keys stretch with it. */
export function setMoveLoop(L) {
  L = Math.max(0.2, Math.min(60, L || state.scene.loop));
  const f = L / state.scene.loop;
  change(`loop ${r3(L)} s`, (s) => { for (const k of s.keys) k.at = r3(k.at * f); s.loop = r3(L); });
  M.t = Math.min(M.t * f, L);
}
/** How the picked key goes on to the next: "smooth" (the default), "linear" (steady), "hold" (stays, then jumps). */
export function setMoveKeyEase(ease) {
  editMoveKey((k) => { if (!ease || ease === "smooth") delete k.ease; else k.ease = ease; }, `key ${M.key + 1}: ${ease || "smooth"}`);
}
/** Waves: a sway added on top of the keys ({ joint, amp: degrees (a pair: [their right, their left]), period: s, phase: 0 … 1 }). */
export function addMoveWave(joint = "head.turn") {
  const c = CHANNELS[joint];
  change(`a wave on ${joint}`, (s) => { (s.waves ??= []).push({ joint, amp: c?.pair ? [10, 10] : 10, period: s.loop || 2 }); });
}
export function setMoveWave(i, patch) {
  change(`wave ${i + 1}`, (s) => {
    const w = s.waves[i];
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "" || (k === "phase" && !v)) delete w[k]; else w[k] = v; }
    if (patch.joint) { const pair = CHANNELS[patch.joint]?.pair, a = [].concat(w.amp); w.amp = pair ? [a[0], a[1] ?? a[0]] : a[0]; }
  });
}
export function removeMoveWave(i) {
  change(`took out wave ${i + 1}`, (s) => { s.waves.splice(i, 1); if (!s.waves.length) delete s.waves; });
}
/** What they hold doing it (a book…: engine/characters/character.js HOLDS). */
export function toggleMoveHold(name, on) {
  change(`${on ? "holds" : "lets go of"} the ${name}`, (s) => {
    const h = new Set(s.holds || []);
    if (on) h.add(name); else h.delete(name);
    if (h.size) s.holds = [...h]; else delete s.holds;
  });
}

/** A top-level setting of the scene (label, about…). */
/** The file's badge: { emoji } | { icon } | {} (none: its kind's icon). Its older emoji goes. */
export function setBadge(badge) {
  const b = badgeOf({ badge });
  change(b ? "its badge" : "no badge", (s) => { delete s.emoji; if (b) s.badge = b; else delete s.badge; });
}
export function setSceneProp(key, value) {
  change(`scene ${key}`, (s) => { if (value === "" || value === undefined) delete s[key]; else s[key] = value; });
}

// ── The stage: the cameras ([{ name, at, look, fov, main }]), the sun and the sky (lighting), the scene's own lights ──
// A camera's keys: a track of its name ({ at, look, fov }); the cuts: a track "cuts" ([t, a camera's name]: from then on,
// that one is seen through). An older file's one camera ({ camera }) becomes cameras[0], "camera", the first time one changes.
const v3 = (v) => v.map((x) => Math.round(x * 100) / 100);
const camsIn = (s) => {
  if (!s.cameras && s.camera?.at) { s.cameras = [{ name: "camera", ...s.camera }]; delete s.camera; }
  return (s.cameras ??= []);
};
const freeCameraName = (s) => { const names = new Set([...camerasOf(s).map((c) => c.name), ...trackTargets(s).map((x) => x.target)]); let n = 1; while (names.has(`camera${n}`)) n++; return `camera${n}`; };
/** A new camera where the view is ({ at, look }), picked. The first one is the main one. */
export function addCamera(pose) {
  if (!pose) return;
  let i;
  change(camerasOf(state.scene).length ? "another camera (from the view)" : "a camera (from the view)", (s) => {
    const cs = camsIn(s);
    i = cs.push({ name: freeCameraName(s), at: v3(pose.at), look: v3(pose.look) }) - 1;
  });
  select({ kind: "camera", i });
}
/** Camera i changed: patch ({ name, at, look, fov, main }; undefined / "": left out). A new name: its track and cuts follow. */
export function setCamera(i, patch, what) {
  const was = camerasOf(state.scene)[i]?.name;
  change(what || `changed ${was || "the camera"}`, (s) => {
    const c = camsIn(s)[i];
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete c[k]; else c[k] = Array.isArray(v) ? v3(v) : v; }
    if ("name" in patch && c.name && c.name !== was) {
      renameTarget(s, was, c.name);
      for (const k of trackFor(s.timeline, "cuts")?.keys || []) if (k[1] === was) k[1] = c.name;
    }
  });
}
/** Camera i (or a new one, if there's none) where the view is (Ctrl Alt 0 or Ctrl Alt Numpad 0), as wide as it was. */
export function cameraFromView(pose, i = state.sel?.kind === "camera" ? state.sel.i : null) {
  if (!pose) return;
  if (i === null || !camerasOf(state.scene)[i]) return addCamera(pose);
  setCamera(i, { at: pose.at, look: pose.look }, `${camerasOf(state.scene)[i].name}: from the view`);
}
/** The one seen through (unless the cuts say otherwise): the scene's main camera. */
export function setMainCamera(i) {
  change(`${camerasOf(state.scene)[i].name}: the main camera`, (s) => camsIn(s).forEach((c, j) => { if (j === i) c.main = true; else delete c.main; }));
}
export function copyCamera(i) {
  let j;
  change(`copied ${camerasOf(state.scene)[i].name}`, (s) => {
    const cs = camsIn(s), c = clone(cs[i]);
    delete c.main;
    c.name = freeCameraName(s);
    c.at = [r2(c.at[0] + 0.5), c.at[1], c.at[2]];
    j = cs.push(c) - 1;
  });
  select({ kind: "camera", i: j });
}
/** Camera i taken out: its track and the cuts to it too. */
export function removeCamera(i) {
  const name = camerasOf(state.scene)[i]?.name;
  select(null);
  change(`deleted ${name}`, (s) => {
    const cs = camsIn(s);
    cs.splice(i, 1);
    if (!cs.length) delete s.cameras;
    const tl = s.timeline;
    if (!tl?.tracks) return;
    tl.tracks = tl.tracks.filter((tr) => tr.target !== name);
    const cuts = trackFor(tl, "cuts");
    if (cuts) cuts.keys = cuts.keys.filter((k) => k[1] !== name);
  });
}
/** A key of camera name's track at a moment: { at, look, fov? } (its track made if it isn't there). */
export function keyCamera(name, value, at) {
  if (!tlOf(state.scene)) return status("No timeline yet: :clapperboard: Timeline, then ＋ Timeline", false);
  if (!name || !value) return;
  change(`keyed ${name} at ${rt(at)} s`, (s) => {
    camsIn(s);
    const tracks = (tlOf(s).tracks ??= []);
    let tr = tracks.find((x) => x.target === name && !x.prop);   // (not one of its filters' tracks)
    if (!tr) tracks.push((tr = { target: name, keys: [] }));
    // (all of its settings, every key: the timeline blends each from one key to the next)
    const v = { at: v3(value.at), look: v3(value.look), ...Object.fromEntries(Object.keys(CAMERA_SETTINGS).map((k) => [k, Math.round((value[k] ?? CAMERA_SETTINGS[k]) * 1000) / 1000])) };
    const same = tr.keys.findIndex((k) => Math.abs(k[0] - at) < 0.02);
    if (same >= 0) tr.keys[same][1] = v; else tr.keys.push([rt(at), v]);
  });
}
/** A cut at a moment: from then on, camera name is seen through. */
export function cutTo(name, at) {
  if (!tlOf(state.scene)) return status("No timeline yet: :clapperboard: Timeline, then ＋ Timeline", false);
  change(`cut to ${name} at ${rt(at)} s`, (s) => {
    camsIn(s);
    const tracks = (tlOf(s).tracks ??= []);
    let tr = tracks.find((x) => x.target === "cuts");
    if (!tr) tracks.push((tr = { target: "cuts", keys: [] }));
    const same = tr.keys.findIndex((k) => Math.abs(k[0] - at) < 0.02);
    if (same >= 0) tr.keys[same][1] = name; else tr.keys.push([rt(at), name]);
  });
}
/** The sun or the sky: lighting.sun / lighting.sky patched (undefined: back as usual). */
export function setLighting(which, patch, what = `the ${which}`) {
  change(what, (s) => {
    const L = (s.lighting ??= {}), o = (L[which] ??= {});
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete o[k]; else o[k] = Array.isArray(v) ? v3(v) : v; }
    if (!Object.keys(o).length) delete L[which];
    if (!Object.keys(L).length) delete s.lighting;
  });
}
// ── :cloud-sun: The scene's look (engine/scene/look.js): its sky, the HDRI's light all round, fog, night ──
/**
 * look[part] patched (part: "sky" | "environment" | "fog" | "night"; a key undefined or "": gone; patch null: the whole
 * part gone). What's left empty goes, the look too.
 */
export function setSceneLook(part, patch, what = `the look's ${part}`) {
  change(what, (s) => {
    const L = (s.look ??= {});
    if (patch === null) delete L[part];
    else {
      const o = (L[part] ??= {});
      for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete o[k]; else o[k] = typeof v === "number" ? Math.round(v * 1000) / 1000 : v; }
      if (!Object.keys(o).length) delete L[part];
    }
    if (!Object.keys(L).length) delete s.look;
  });
}
/** One of the look's own values (dark, quality): value undefined → gone (what's left empty goes, the look too). */
export function setLookValue(key, value, what = `the look's ${key}`) {
  change(what, (s) => {
    const L = (s.look ??= {});
    if (value === undefined || value === null || value === "") delete L[key];
    else L[key] = typeof value === "number" ? Math.round(value * 1000) / 1000 : value;
    if (!Object.keys(L).length) delete s.look;
  });
}
/**
 * A look to start from (engine LOOK_PRESETS, or the project's content/looks/): its sky, HDRI, fog, night, shadows, lamps
 * and dark written into the scene, its sun and sky light too (the scene's quality stays). The view's night preview goes
 * to its dark.
 */
export function applyLookPreset(preset) {
  let dark = 0;
  change(`the look: ${preset.label || preset.id}`, (s) => {
    const { look, lighting } = presetPatch(s, preset);
    s.look = look;
    if (lighting) s.lighting = lighting; else delete s.lighting;
    dark = look.dark ?? 0;
  });
  state.lit.night = dark;
}
/**
 * :cloud-rain: The weather (engine WEATHERS): its clouds (a sky that can have them: a physical one, if it had none or
 * one colour), its fog (none: none), the sun's and the sky's power and colour; look.weather says which. One undo step.
 */
export function setWeather(id) {
  const w = WEATHERS.find((x) => x.id === id);
  if (!w) return;
  change(`the weather: ${w.label.toLowerCase()}`, (s) => {
    const L = (s.look ??= {});
    if (!L.sky || L.sky.kind === "color") L.sky = { kind: "physical", haze: 0.3 };
    L.sky.clouds = w.clouds;
    if (w.fog) L.fog = { ...w.fog }; else delete L.fog;
    L.weather = w.id;
    const lit = (s.lighting ??= {});
    lit.sun = { ...lit.sun, ...w.sun };
    lit.sky = { ...lit.sky, ...w.sky };
  });
}
/** The scene's look and light saved as one of the project's (content/looks/<id>.json) → its { id, file }, or null. */
export async function saveLookPreset(label) {
  label = label?.trim();
  if (!label) return null;
  const id = label.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "look";
  try {
    const r = await api.saveLook(id, presetFrom(state.scene, { label }));
    status(`saved the look "${label}": ${r.file}`);
    return r;
  } catch (e) { status(`the look couldn't be saved: ${e.message}`, false); return null; }
}
/** A key of one of the look's numbers (prop: "fog.far"…, engine LOOK_PROPS) at a moment: a track { target: "look", prop }. */
export function keySceneLook(prop, value, at) {
  if (!tlOf(state.scene)) return status("No timeline yet: :clapperboard: Timeline, then ＋ Timeline", false);
  if (typeof value !== "number") return status(`${prop}: nothing to key (the look has none of it)`, false);
  change(`keyed the look's ${prop} at ${rt(at)} s`, (s) => {
    const tracks = (tlOf(s).tracks ??= []);
    let tr = tracks.find((x) => x.target === "look" && x.prop === prop);
    if (!tr) tracks.push((tr = { target: "look", prop, keys: [] }));
    const v = Math.round(value * 1000) / 1000, same = tr.keys.findIndex((k) => Math.abs(k[0] - at) < 0.02);
    if (same >= 0) tr.keys[same][1] = v; else tr.keys.push([rt(at), v]);
  });
}
// ── A camera's filters (engine/scene/filters.js): [{ kind, on, …its numbers }], one of each kind, in order ──
const filtersIn = (s, i) => { const c = camsIn(s)[i]; return c ? (c.filters ??= []) : null; };
const tidyFilters = (s, i) => { const c = camsIn(s)[i]; if (c && !c.filters?.length) delete c.filters; };
const filterName = (kind) => FILTERS[kind]?.label.replace(/^:[\w-]+:\s*/, "") || kind;
/** A filter on camera i (at the end of its list; the light ones are drawn first anyway). */
export function addFilter(i, kind) {
  if (!FILTERS[kind]) return;
  change(`${camerasOf(state.scene)[i]?.name}: ${filterName(kind).toLowerCase()}`, (s) => { const fs = filtersIn(s, i); if (fs && !fs.some((f) => f.kind === kind)) fs.push(newFilter(kind)); });
}
/** Camera i's filter of a kind changed: patch ({ on, focus, …its numbers, colours }; undefined: as usual). */
export function setFilter(i, kind, patch, what) {
  change(what || `${filterName(kind).toLowerCase()}: changed`, (s) => {
    const f = filtersIn(s, i)?.find((x) => x.kind === kind);
    if (!f) return;
    for (const [k, v] of Object.entries(patch)) {
      const d = FILTERS[kind].keys[k]?.value ?? FILTERS[kind].colors?.[k];
      if (v === undefined || v === "" || v === null || v === d || (k === "on" && v === true)) delete f[k];
      else f[k] = typeof v === "number" ? Math.round(v * 1000) / 1000 : v;
    }
  });
}
/** Camera i's filter taken off (and its keys). */
export function removeFilter(i, kind) {
  const name = camerasOf(state.scene)[i]?.name;
  change(`${name}: no ${filterName(kind).toLowerCase()}`, (s) => {
    const fs = filtersIn(s, i);
    if (fs) fs.splice(fs.findIndex((f) => f.kind === kind) >>> 0, 1);
    tidyFilters(s, i);
    const tl = s.timeline;
    if (tl?.tracks) tl.tracks = tl.tracks.filter((tr) => !(tr.target === name && FILTER_PROPS[tr.prop]?.kind === kind));
  });
}
/** Camera i's filter moved up (-1) or down (+1) its list. */
export function moveFilter(i, kind, by) {
  change(`${filterName(kind).toLowerCase()}: moved`, (s) => {
    const fs = filtersIn(s, i), a = fs?.findIndex((f) => f.kind === kind) ?? -1, b = a + by;
    if (a < 0 || b < 0 || b >= fs.length) return;
    [fs[a], fs[b]] = [fs[b], fs[a]];
  });
}
/** A key of a camera's filter's number (prop: "filter.bloom.power") at a moment: a track { target: its name, prop }. */
export function keyFilter(name, prop, value, at) {
  if (!tlOf(state.scene)) return status("No timeline yet: :clapperboard: Timeline, then ＋ Timeline", false);
  if (typeof value !== "number" || !FILTER_PROPS[prop]) return;
  change(`keyed ${name}'s ${FILTER_PROPS[prop].label.toLowerCase()} at ${rt(at)} s`, (s) => {
    const tracks = (tlOf(s).tracks ??= []);
    let tr = tracks.find((x) => x.target === name && x.prop === prop);
    if (!tr) tracks.push((tr = { target: name, prop, keys: [] }));
    const v = Math.round(value * 1000) / 1000, same = tr.keys.findIndex((k) => Math.abs(k[0] - at) < 0.02);
    if (same >= 0) tr.keys[same][1] = v; else tr.keys.push([rt(at), v]);
  });
}
const freeLightName = (s, base) => { const names = new Set([...(s.lights || []).map((l) => l.name), ...(s.parts || []).map((p) => p.name), ...(s.layout || []).map((it) => it.name)]); let n = 1; while (names.has(`${base}${n}`)) n++; return `${base}${n}`; };
// (a new light's name: light1, spot1, panel1, bounce1)
const LIGHT_NAME = { point: "light", spot: "spot", area: "panel", probe: "bounce" };
/**
 * A light at [x, y, z]: "point" | "spot" (shines at look) | "area" (a panel facing look) | "probe" (a room's bounce
 * light: a box round at, baked in the view).
 */
export function addLight(type, at, look) {
  let i;
  change(`a ${type === "area" ? "panel" : type === "probe" ? "bounce" : type} light`, (s) => {
    const l = { name: freeLightName(s, LIGHT_NAME[type] || "light"), type, at: v3(at) };
    if (type === "point" || type === "spot") Object.assign(l, { color: "#FFE2B0", power: type === "spot" ? 8 : 3, reach: 6 });
    if (type === "spot") Object.assign(l, { look: v3(look || [at[0], 0, at[2]]), angle: 35 });
    if (type === "area") Object.assign(l, { look: v3(look || [at[0], 0, at[2]]), color: "#FFF4E0", power: 4, width: 1, height: 1 });
    if (type === "probe") Object.assign(l, { size: [4, 2.6, 4], power: 1 });
    i = (s.lights ??= []).push(l) - 1;
  });
  select({ kind: "light", i });
}
/** A new light by the 3D cursor c ({ x, y, z }): a bulb 2 m over it, a spot shining down on it, a panel on the ceiling over it, a room's bounce light round it. */
export function addLightAt(type, c = { x: 0, y: 0, z: 0 }) {
  if (type === "spot") return addLight("spot", [c.x + 1, c.y + 3, c.z + 1], [c.x, c.y, c.z]);
  if (type === "area") return addLight("area", [c.x, c.y + 2.4, c.z], [c.x, c.y, c.z]);
  if (type === "probe") return addLight("probe", [c.x, c.y + 1.3, c.z]);
  return addLight("point", [c.x, c.y + 2, c.z]);
}
export function setLight(i, patch, what) {
  const l = state.scene.lights[i];
  change(what || `changed ${l.name || "a light"}`, (s) => {
    const t = s.lights[i], was = t.name;
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete t[k]; else t[k] = Array.isArray(v) ? v3(v) : v; }
    // (what its kind has, and only that)
    const type = t.type || "point";
    if (lightType(t).aims && !t.look) t.look = v3([t.at[0], 0, t.at[2]]);
    if (!lightType(t).aims) delete t.look;
    if (type !== "spot") { delete t.angle; delete t.soft; }
    if (type !== "area") { delete t.width; delete t.height; }
    if (type !== "probe") delete t.size; else if (!t.size) t.size = [4, 2.6, 4];
    if (type === "area" || type === "probe") delete t.reach;
    if (type === "probe") delete t.shadow;
    if (type === "probe") delete t.color;
    if ("name" in patch && was && t.name && was !== t.name) renameTarget(s, was, t.name);   // (its keys follow it)
  });
}
export function removeLight(i) {
  select(null);
  change(`deleted ${state.scene.lights[i].name || "a light"}`, (s) => { s.lights.splice(i, 1); if (!s.lights.length) delete s.lights; });
}
export function copyLight(i) {
  const l = clone(state.scene.lights[i]);
  l.at = [r2(l.at[0] + 0.5), l.at[1], l.at[2]];
  if (l.look) l.look = [r2(l.look[0] + 0.5), l.look[1], l.look[2]];
  let j;
  change(`copied ${l.name}`, (s) => { l.name = freeLightName(s, LIGHT_NAME[l.type] || "light"); j = s.lights.push(l) - 1; });
  select({ kind: "light", i: j });
}

// ── :earth: The ground (ground mode): none or one, its shape or its outline, its size, what it's made of, its painted
// areas, its heights (engine/scene/ground.js) ──
/** A ground the scene has (a plain disc, if it had none). */
const groundIn = (s) => (s.ground ??= { shape: "disc", color: "#8FBF6A" });
/** Change the ground's settings ({ key: value }, undefined: taken out); null: no ground at all. */
export function setGround(patch, what = "changed the ground") {
  change(patch === null ? "no ground" : what, (s) => {
    if (patch === null) { delete s.ground; return; }
    const g = groundIn(s);
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete g[k]; else g[k] = v; }
  });
}
/** Its outline, drawn point by point: the ground takes that shape. */
export const setOutline = (pts) => setGround({ shape: "outline", outline: pts.map(([x, z]) => [r2(x), r2(z)]) }, "drew the ground's outline");
/** A painted area (a material on part of the ground: sand, a path, a pond). */
export function addPaint(pts, material = "@sand") {
  change("a painted area", (s) => { (groundIn(s).paint ??= []).push({ points: pts.map(([x, z]) => [r2(x), r2(z)]), material }); });
}
export function setPaint(k, patch, what = "changed a painted area") {
  change(what, (s) => { const p = s.ground.paint[k]; for (const [key, v] of Object.entries(patch)) { if (v === undefined || v === "") delete p[key]; else p[key] = v; } });
}
export function removePaint(k) {
  change("deleted a painted area", (s) => { s.ground.paint.splice(k, 1); if (!s.ground.paint.length) delete s.ground.paint; });
}
/** Heights, after a stroke of the brush (sculpted in the view): { step, h } (none left: flat again). */
export function setRelief(relief, what = "sculpted the ground") {
  change(what, (s) => {
    const g = groundIn(s), h = Object.fromEntries(Object.entries(relief?.h || {}).map(([k, v]) => [k, Math.round(v * 1000) / 1000]).filter(([, v]) => v !== 0));
    if (Object.keys(h).length) g.relief = { step: relief.step || 0.25, h }; else delete g.relief;
  });
}
/** Every height back to 0. */
export const flattenGround = () => setRelief(null, "flattened the ground");
/** Enter (or a click on its first point): the outline or the painted area being drawn is done. */
export function finishShape() {
  const pts = state.draft;
  if (state.tool === "roomPoly") {   // (⬠ a room, point by point: three at least)
    if (!Array.isArray(pts?.[0]) || pts.length < 3) return false;
    addRoomShape(pts, state.roomWalls);
    state.draft = null;
    return true;
  }
  if (["terrace", "pool", "bed"].includes(state.tool)) {   // (:construction: an outline: three points at least)
    if (!Array.isArray(pts?.[0]) || pts.length < 3) return false;
    addOutline(state.tool, pts);
    state.draft = null;
    return true;
  }
  if (state.tool === "roofPoly") {   // (:house: a roof, corner by corner: three at least)
    if (!Array.isArray(pts?.[0]) || pts.length < 3) return false;
    addRoofShape(pts);
    state.draft = null;
    return true;
  }
  const T = toolEntry(state.tool);
  if (T) {   // (a plugin's tool, point by point: its done(ed, points) makes what it makes: docs/plugins.md)
    if (!Array.isArray(pts?.[0]) || pts.length < (T.min ?? 2)) return false;
    state.draft = null;
    T.done(editorApi, pts.map((p) => [r2(p[0]), r2(p[1])]));
    return true;
  }
  if (state.tool === "road") {   // (:road: a road: two points are enough)
    if (!Array.isArray(pts?.[0]) || pts.length < 2) return false;
    addRoad(pts);
    state.draft = null;
    return true;
  }
  if (!Array.isArray(pts?.[0]) || pts.length < 3) return false;
  if (state.tool === "outline") setOutline(pts); else if (state.tool === "paint") addPaint(pts);
  state.draft = null;
  return true;
}

// ── :workflow: A material's graph (engine/core/nodes.js): boxes joined left to right into its Output ──
/** The material's graph on (from its own colour into the output) or off (drawn as it is again). */
export function useMaterialNodes(on) {
  change(on ? "nodes: on" : "nodes: off", (s) => { if (on) s.nodes ??= starterNodes(); else delete s.nodes; });
}
const freeBoxId = (g, kind) => { const ids = new Set(g.boxes.map((b) => b.id)); let n = 1; while (ids.has(`${kind}${n}`)) n++; return `${kind}${n}`; };
/** A new box of a kind at [x, y] → its id (the graph made first, if there's none). */
export function addMaterialNode(kind, at) {
  let id;
  change(`a box: ${kind}`, (s) => {
    const g = (s.nodes ??= starterNodes());
    id = kind === "output" && g.boxes.some((b) => b.kind === "output") ? null : freeBoxId(g, kind);
    if (id) g.boxes.push({ id, kind, at: at.map((v) => Math.round(v)) });
  });
  return id;
}
/** Boxes moved: { id: [x, y] }. */
export function moveMaterialNodes(moved) {
  change("moved boxes", (s) => { for (const b of s.nodes?.boxes || []) if (moved[b.id]) b.at = moved[b.id].map((v) => Math.round(v)); });
}
/** from's out joined to to's in (what was joined to that in before: let go). */
export function linkMaterialNodes(from, out, to, inp) {
  if (from === to) return;
  change(`joined ${from} → ${to}`, (s) => {
    const g = s.nodes;
    if (!g) return;
    g.links = (g.links || []).filter((l) => !(l.to === to && l.in === inp));
    g.links.push({ from, out, to, in: inp });
  });
}
/** Boxes (by id) and links taken out (a box's links go with it; the output stays). */
export function removeMaterialNodes({ boxes = [], links = [] }) {
  change("took out", (s) => {
    const g = s.nodes;
    if (!g) return;
    const gone = new Set(boxes.filter((id) => g.boxes.find((b) => b.id === id)?.kind !== "output"));
    g.boxes = g.boxes.filter((b) => !gone.has(b.id));
    const same = (a, b) => a.from === b.from && a.out === b.out && a.to === b.to && a.in === b.in;
    g.links = (g.links || []).filter((l) => !gone.has(l.from) && !gone.has(l.to) && !links.some((x) => same(x, l)));
  });
}
/** A box's settings changed ({ key: value | undefined: its default }). */
export function setMaterialNode(id, patch) {
  change(`${id}: ${Object.keys(patch).join(", ")}`, (s) => {
    const b = s.nodes?.boxes.find((x) => x.id === id);
    if (!b) return;
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "" || Number.isNaN(v)) delete b[k]; else b[k] = v; }
  });
}
