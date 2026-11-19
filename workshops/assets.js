// The asset workshop (npm run dev → engine/workshops/assets.html): make the things of the asset library (engine/content/assets/) out of
// shapes, with the mouse. Pick a shape and click to put it down; click a part, then drag the arrows to move it,
// R to turn it, S to stretch it. Every change is saved in the asset's file at once (engine/server.mjs, POST /__set)
// and the page shows the working copy until the saved file comes back. engine/core/parts.js turns parts into 3D.
// An asset is a .json file (engine/content/assets/<id>.json); the few still written as code are .js (their build()).
// Mesh parts (shape: "mesh") have a shape of their own: :pencil: Edit shape (Tab) is the mesh editor: an outline for a
// turned or cut-out one (engine/workshops/outline.js), points and faces to model or sculpt for a poly one (engine/workshops/meshedit.js).
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { status, showError, hideError, connect, esc, vscode, dirOf, loadEngine, pic } from "./common.js";
import { badgeOf } from "../core/badge.js";
import { createMover, saveProps } from "./edit3d.js";
import { toParts } from "./convert.js";
import * as ME from "./meshedit.js";
import { createOutline } from "./outline.js";
import { rawGeometry, normalize, fitOf, triangulate } from "../core/mesh.js";

const $ = (s) => document.querySelector(s);
const KEY = "dev-assets";
const S = Object.assign({ asset: null, sel: null, mode: "translate", snap: true, person: true, grid: true,
  edit: false, emode: "face", sym: true, xray: false, brush: "pull", radius: 0.05, strength: 0.5 },
  (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
// a name as code likes it: "Big leaf" → bigLeaf
const idOf = (label, max = 30, or = "asset") => (label.normalize("NFD").replace(/[^\w\s]/g, "").trim().replace(/\s+(\w)/g, (_, c) => c.toUpperCase()).replace(/^\w/, (c) => c.toLowerCase()) || or).slice(0, max);

// ── Three.js: the stage ──
const canvas = $("#c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#FBF6EA");
scene.add(new THREE.HemisphereLight("#FFFFFF", "#D9CBB8", 1.6));
const sun = new THREE.DirectionalLight("#FFF1DC", 2.2);
sun.position.set(3, 6, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
scene.add(sun);
const back = new THREE.DirectionalLight("#DDE6FF", 0.8);
back.position.set(-3, 2, -3);
scene.add(back);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.12 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const helpers = new THREE.Group();
helpers.add(new THREE.GridHelper(6, 60, "#C9BCA4", "#E6DCC8"), new THREE.AxesHelper(0.6));
helpers.children[0].position.y = 0.001;
scene.add(helpers);

const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 100);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
// (a worn asset: close up on where it's worn)
function resetCam() {
  const at = worn() && model ? model.getWorldPosition(new THREE.Vector3()) : null;
  if (at) { camera.position.set(at.x + 0.8, at.y + 0.35, at.z + 1.2); controls.target.copy(at); }
  else { camera.position.set(2.3, 1.9, 3.6); controls.target.set(-0.25, 0.7, 0); }
  controls.update();
}
const worn = () => defNow()?.wear || null;
function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

const mover = createMover({ camera, dom: canvas, scene, orbit: controls, onDrag: dragged, onCommit: commitPart, step: 0.01 });
const box = new THREE.BoxHelper(undefined, "#E8B931");
box.visible = false;
scene.add(box);
(function tick() {
  requestAnimationFrame(tick);
  controls.update();
  if (box.visible) box.update();
  renderer.render(scene, camera);
})();

// ── The modules, fresh after each save ──
let L = null, P = null, M = null, K = null, version = 0;   // the engine: L = the library, P = parts, M = characters + looks, K = the islands' kit
const server = connect((file) => load(file));
async function load(why) {
  const v = ++version;
  let mods;
  try {
    const E = await loadEngine(v);
    mods = [E, E, E, E, E.islandKit];
  } catch (e) { return showError(`Couldn't load the asset library${why ? ` (after saving ${why})` : ""}`, e); }
  if (v !== version) return;
  [L, P] = mods;
  M = { C: mods[2], LK: mods[3] };
  K = mods[4];
  if (!L.LIBRARY_BY_ID[S.asset]) { S.asset = L.LIBRARY[0]?.id || null; S.sel = null; }
  panel();
  person();
  rebuild();
  hideError();
  status(true, why ? `Rebuilt ${new Date().toLocaleTimeString()} · ${why}` : "Ready");
}

// ── What's being edited: the asset's parts, colour settings and meshes (the last ones saved, until the file has them) ──
let pending = null;
const undoList = [];
const fileOf = (id) => `${dirOf("assets")}/${id}.${L?.LIBRARY_BY_ID[id]?.build ? "js" : "json"}`;
const nameOf = (id) => fileOf(id).slice(dirOf("assets").length + 1);
const defNow = () => L?.LIBRARY_BY_ID[S.asset] || null;
function data() {
  const d = defNow(), now = { parts: d?.parts || [], params: d?.params || {}, meshes: d?.meshes || {} };
  if (pending && pending.id === S.asset) {
    if (JSON.stringify(now) === JSON.stringify(pending.data)) pending = null;
    else return structuredClone(pending.data);
  }
  return structuredClone(now);
}
// what goes in the file (no meshes: no meshes line)
const fileProps = (d) => ({ parts: d.parts, params: d.params, meshes: Object.keys(d.meshes || {}).length ? d.meshes : null });
/** Save the asset (d); shared: { id, mesh } a shared mesh changed too (<meshes>/<id>.json). */
async function saveData(d, what, shared) {
  gcMeshes(d);
  const id = S.asset, before = data();
  const sharedBefore = shared ? structuredClone(sharedMesh(shared.id)) : null;
  if (!shared && JSON.stringify(before) === JSON.stringify(d)) return;
  pending = { id, data: structuredClone(d) };
  if (shared) pendingShared[shared.id] = structuredClone(shared.mesh);
  rebuild();                                     // at once, from the working copy
  undoList.push({ id, data: before, sel: S.sel, shared: shared ? { id: shared.id, mesh: sharedBefore } : null });
  if (undoList.length > 80) undoList.shift();
  $("#undo").disabled = false;
  try {
    if (shared) await saveProps(MESH_FILE(shared.id), meshProps(sharedBefore, shared.mesh));
    await saveProps(fileOf(id), fileProps(d), { atEnd: true });
    status(true, `Saved ${nameOf(id)}${shared ? ` and meshes/${shared.id}.json` : ""} · ${what}`);
  } catch (e) { showError(`Couldn't save ${nameOf(id)}`, e); }
}
async function doUndo() {
  const e = undoList.pop();
  $("#undo").disabled = !undoList.length;
  if (!e) return;
  if (S.asset !== e.id) { S.asset = e.id; S.edit = false; panel(); }
  S.sel = e.sel;
  save();
  pending = { id: e.id, data: e.data };
  if (e.shared) pendingShared[e.shared.id] = e.shared.mesh;
  rebuild();
  try {
    if (e.shared) await saveProps(MESH_FILE(e.shared.id), meshProps(sharedMesh(e.shared.id), e.shared.mesh));
    await saveProps(fileOf(e.id), fileProps(e.data), { atEnd: true });
    status(true, `Undone · ${nameOf(e.id)}`);
  } catch (err) { showError("Couldn't undo", err); }
}

// ── Meshes: the asset's own (meshes: { name: … }, a part's mesh: "name") and shared ones (mesh: "@name") ──
const MESH_FILE = (id) => `${dirOf("meshes")}/${id}.json`;
const pendingShared = {};                        // shared meshes saved here but not back from the file yet
const shapeOnly = (m) => { const { id, emoji, badge, label, ...rest } = m || {}; return rest; };
const sorted = (x) => JSON.stringify(x, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
function sharedMesh(id) {
  const file = P?.MESHES?.[id], mine = pendingShared[id];
  if (mine && file && sorted(shapeOnly(file)) === sorted(shapeOnly(mine))) delete pendingShared[id];
  return pendingShared[id] || file || null;
}
const meshData = (d, name) => (typeof name !== "string" ? null : name.startsWith("@") ? sharedMesh(name.slice(1)) : d.meshes?.[name] || null);
const usersOf = (d, name) => d.parts.filter((p) => p.shape === "mesh" && p.mesh === name).length;
function newMeshName(d, base) { let n = 1; while (d.meshes[`${base}${n}`]) n++; return `${base}${n}`; }
function gcMeshes(d) {                           // (a mesh no part uses any more goes)
  d.meshes ||= {};
  const used = new Set(d.parts.map((p) => p.mesh));
  for (const k of Object.keys(d.meshes)) if (!used.has(k)) delete d.meshes[k];
}
// a shared mesh's file: its shape's settings (the ones it no longer has: null, taken out)
function meshProps(old, now) {
  const a = shapeOnly(old), b = shapeOnly(now), out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = b[k] ?? null;
  return out;
}
const fitData = (m, flip) => { const g = rawGeometry(m, flip), f = fitOf(g); g.dispose(); return f; };
const KINDS = { lathe: ":spline: Turned", extrude: ":heart: Cut-out", poly: ":cuboid: Points and faces" };
/**
 * The mesh of a part changed from fit a to fit b (where its own box was: { c, e }): the part keeps how much it's
 * stretched and where its shape is, so it doesn't jump (it grows on the side that grew).
 */
function refit(part, a, b) {
  const k = [0, 1, 2].map((i) => (part.size?.[i] ?? 0.3) / Math.max(a.e[i], 1e-4));
  part.size = [0, 1, 2].map((i) => Math.max(0.001, r3(k[i] * Math.max(b.e[i], 1e-4))));
  const dv = new THREE.Vector3(...[0, 1, 2].map((i) => (b.c[i] - a.c[i]) * k[i]));
  if (part.rot) dv.applyEuler(new THREE.Euler(...part.rot.map(THREE.MathUtils.degToRad)));
  part.at = (part.at || [0, 0, 0]).map((v, i) => r3(v + dv.getComponent(i)));
}

// ── The asset in 3D ──
let model = null, meshes = [], camFor;
function rebuild() {
  stopEdit();
  if (model) {
    const holder = model.parent;
    holder?.remove(model);
    if (holder?.userData.wear) holder.parent?.remove(holder);
    model.traverse((o) => o.geometry?.dispose());
  }
  if (worn() && !buddyC) person();
  model = new THREE.Group();
  // worn: on the character, where it goes (with their colours); else on the floor
  if (worn() && buddyC) { const g = P.wearGroup(buddyC, worn()); g.userData.wear = true; g.add(model); } else scene.add(model);
  model.updateMatrixWorld(true);
  const def = defNow(), d = data();
  if (isCode(def)) return showCode(def);
  for (const id of Object.keys(pendingShared)) sharedMesh(id);   // (the ones the file has now: done)
  meshes = def && P ? P.buildParts(model, { ...def, ...d }, worn() && buddyC ? P.lookColors(buddyC.look) : {}, { shared: pendingShared, character: K?.someone(model) }) : [];
  if (camFor !== `${S.asset}:${worn()}`) { camFor = `${S.asset}:${worn()}`; resetCam(); }
  meshes.forEach((m, i) => { if (m) m.userData.built = { size: [...(d.parts[i].size || [0.3, 0.3, 0.3])], scale: m.scale.toArray() }; });
  if (S.sel != null && !meshes[S.sel]) S.sel = null;
  pick(S.sel);
  syncEdit();
  paramsPanel();
  assetInfo();
}
function pick(i) {
  if ((i ?? null) !== S.sel && S.edit) { S.edit = false; esel = new Set(); stopEdit(); }
  S.sel = i ?? null;
  save();
  const m = meshes[S.sel];
  if (m && !S.edit) {
    mover.attach(m, { move: true, lift: true, turn: true, tilt: true, size: true });
    mover.setMode(S.mode);
    box.setFromObject(m);
    box.visible = true;
  } else { mover.detach(); box.visible = false; }
  partPanel();
}

// ── An asset written as code: shown as it is; "Make it editable" turns it into shapes (engine/workshops/convert.js) ──
const isCode = (def) => def && !def.parts && def.build && K;
const codeCtx = (g) => ({
  light: (x, y, z, c, i, d) => { const l = new THREE.PointLight(c, i, d); l.position.set(x, y, z); g.add(l); return l; },
  glow: (m, day, night) => { m.emissiveIntensity = night; }, tick() {}, on() {},
});
function showCode(def) {
  try { K.buildAsset(model, codeCtx(model), def, K.paramsOf(def, {})); } catch (e) { showError(`${def.id}.js failed`, e); }
  meshes = [];
  pick(null);
  let r = null;
  try { r = toParts(def, (g, ctx, p) => K.buildAsset(g, ctx, def, p)); } catch (e) { r = { cant: [e.message], dropped: [], parts: [] }; }
  shown = "";
  const nMesh = Object.keys(r.meshes || {}).length;
  $("#partBox").innerHTML = `<div class="card"><b>This one is code</b> <span class="hint">(its <code>build()</code> in <a href="${vscode(server.root, fileOf(def.id), 1)}">${esc(def.id)}.js</a>)</span>
    ${r.cant.length
      ? `<p class="hint">It has things that aren't shapes (${esc([...new Set(r.cant)].join(", "))}), so it stays code: edit it in its file.</p>`
      : `<p class="hint">Make it editable here: its ${r.parts.length} shapes become parts you can move, stretch and colour${nMesh ? ` (${nMesh} of them meshes: their points and faces, for the mesh editor)` : ""}, saved in its file instead of the code.${r.dropped.length
        ? ` Its settings <b>${esc(r.dropped.join(", "))}</b> can't stay as they are: where it's placed it gets <b>Size</b>${r.stretch ? " and <b>Wider / Taller / Deeper</b>" : ""} instead.` : ""}
        Its colours stay settings. It becomes <code>${esc(def.id)}.json</code>. (Changed your mind? <code>git checkout ${dirOf("assets")}/${esc(def.id)}.js ${dirOf("assets")}/index.js</code> and delete the .json: the code is back.)</p>
        <div class="row"><button class="btn" id="makeEditable">:pencil: Make it editable here</button></div>`}</div>`;
  paramsPanel();
  assetInfo();
}
async function makeEditable() {
  const def = defNow();
  if (!isCode(def)) return;
  const r = toParts(def, (g, ctx, p) => K.buildAsset(g, ctx, def, p));
  if (r.cant.length) return;
  // what it says about itself (id, name, group, worn…), then what it's made of
  const about = Object.fromEntries(Object.entries(def).filter(([k, v]) => typeof v !== "function" && !["params", "parts", "meshes", "stretch"].includes(k)));
  const json = { ...about, params: r.params, ...(r.stretch ? { stretch: true } : {}), parts: r.parts, ...(Object.keys(r.meshes || {}).length ? { meshes: r.meshes } : {}) };
  try {
    const res = await fetch("/__json", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ file: fileOf(def.id), data: json }) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `failed (${res.status})`);
    status(true, `${def.id}.json: ${r.parts.length} parts, editable now`);
  } catch (e) { showError(`Couldn't make ${def.id} editable`, e); }
}

// ── Someone next to it, for size ──
// (a worn asset: they wear it, standing in the middle, without a hat or an extra of their own)
let buddy = null, buddyC = null;
function person() {
  if (buddy) { scene.remove(buddy); buddy.traverse((o) => o.geometry?.dispose()); buddy = null; buddyC = null; }
  if ((!S.person && !worn()) || !M) return;
  buddy = new THREE.Group();
  if (!worn()) { buddy.position.set(-1, 0, 0.1); buddy.rotation.y = 0.5; }
  try {
    buddyC = M.C.buildCharacter(buddy, "cat", M.LK.normalizeLook({ ...M.LK.defaultLook("cat"), hat: "none", acc: "none" }, "cat"));
    buddyC.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  } catch (e) { console.warn("no character for size:", e); }
  buddy.userData.overlay = true;
  scene.add(buddy);
}

// ── A part from where the gizmo left its mesh ──
const r3 = (v) => Math.round(v * 1000) / 1000;
const deg = (a) => Math.round(THREE.MathUtils.radToDeg(a) * 10) / 10;
function fromMesh(m, part) {
  const b = m.userData.built, snap = (v, s) => (S.snap ? Math.round(v / s) * s : v);
  const out = { ...part, at: m.position.toArray().map(r3), size: [0, 1, 2].map((k) => Math.max(0.005, r3(snap((b.size[k] * m.scale.getComponent(k)) / b.scale[k], 0.005)))) };
  const rot = [m.rotation.x, m.rotation.y, m.rotation.z].map(deg);
  if (rot.some((a) => a)) out.rot = rot; else delete out.rot;
  return out;
}
function dragged(m) {
  if (m === pivot) return movePoints();
  const part = fromMesh(m, data().parts[m.userData.part] || {});
  for (const f of ["size", "at", "rot"]) for (const k of [0, 1, 2]) {
    const el = $(`#partBox input[data-f="${f}"][data-k="${k}"]`);
    if (el) el.value = part[f]?.[k] ?? 0;
  }
  box.setFromObject(m);
}
function commitPart(m) {
  if (m === pivot) return commitPoly(`${{ translate: "moved", rotate: "turned", scale: "resized" }[mover.mode]} ${pivot.userData.start.ids.length} points`);
  const d = data(), i = m.userData.part;
  if (!d.parts[i]) return;
  d.parts[i] = fromMesh(m, d.parts[i]);
  saveData(d, `${{ translate: "moved", rotate: "turned", scale: "resized" }[mover.mode]} part ${i + 1}`);
}

// ── The side panel ──
// the palette: the plain shapes, then the mesh ones (made with the mesh editor), then the shared meshes
function shapes() {
  const shared = Object.values(P?.MESHES || {}).map((m) => ({ id: `@${m.id}`, badge: badgeOf(m) || { icon: "shapes" }, label: m.label || m.id, shared: m.id }));
  return [...(P?.SHAPES || []), ...ME.MESH_SHAPES, ...shared];
}
function panel() {
  $("#asset").innerHTML = (L?.LIBRARY || []).map((a) => `<option value="${a.id}" ${a.id === S.asset ? "selected" : ""}>${pic(a)} ${esc(a.label)}</option>`).join("");
  $("#palette").innerHTML = shapes().map((s) => `<button data-shape="${esc(s.id)}" class="${placing === s.id ? "on" : ""}" title="${esc(s.shared ? `${s.label}: a shared mesh (${dirOf("meshes")}/${s.shared}.json)` : s.hint ? `${s.label}: ${s.hint}` : s.label)}"><span>${pic(s, "box")}</span><small>${esc(s.label)}</small></button>`).join("");
  for (const id of ["snap", "person", "grid"]) $(`#${id}`).checked = S[id];
  helpers.visible = S.grid;
  mover.setSnap(S.snap && !ed);
  for (const b of document.querySelectorAll("#mode button")) b.classList.toggle("on", b.dataset.mode === S.mode);
}
function assetInfo() {
  const def = defNow();
  $("#emoji").value = badgeOf(def)?.emoji || "";
  $("#label").value = def?.label || "";
  $("#wear").innerHTML = `<option value="">:tree-palm: Not worn: placed on the islands</option>` + Object.entries(P?.WEAR || {}).map(([k, t]) => `<option value="${k}" ${def?.wear === k ? "selected" : ""}>${t}</option>`).join("");
  $("#assetInfo").innerHTML = def
    ? `${def.parts ? `${data().parts.length} parts` : "Code"} · <a href="${vscode(server.root, fileOf(def.id), 1)}">open ${esc(nameOf(def.id))}</a>. ${def.wear
      ? `In the wardrobe: <b>${esc(pic(def))} ${esc(def.label)}</b> with the ${def.wear === "head" ? "hats" : "extras"}. 0, 0, 0 is where it's worn; the cat wears it here as you make it.`
      : `Place it in the house (:house: build mode) or on an island (:brick-wall: the island builder).`}`
    : "No assets yet: make one with ＋ New asset.";
}
const SHAPE_NAMES = { box: "Box", cylinder: "Cylinder", ball: "Ball", dome: "Dome", ring: "Ring", wedge: "Wedge", light: "Light", text: "Text", character: "Someone" };
// what a text or a someone part has that can be a setting where it's placed (:settings:: { param: name } in the file)
const FIELDS = {
  text: { label: "Text", type: "text" },
  look: { label: "Look", type: "number", min: 0, max: 99, step: 1 },
  act: { label: "Doing", type: "select" },
  pose: { label: "Pose", type: "select", options: ["stand", "chair", "sofa"] },
};
const ACTS = () => [...new Set(["idle", "dance", "read", "wave", "toast", "sip", "play", "present", "stretch", "yoga", "eat", "type", "throw", "punch", ...(L?.LIBRARY_BY_ID.local?.params?.act?.options || [])])];
const isRef = (v) => v && typeof v === "object" && !Array.isArray(v) && "param" in v;
const COLOR_KEYS = ["color", "fg", "shirt"];
// a part's colour (or the letters', a shirt's): a colour, or the name of a colour setting
const hexOf = (d, part, k, or = "#C8B8A0") => (typeof part[k] !== "string" ? or : part[k].startsWith("#") ? part[k] : d.params[part[k]]?.default || or);
// the panel lines of a text or a someone part
function wordsPanel(d, part) {
  const val = (k) => (isRef(part[k]) ? d.params[part[k].param]?.default : part[k]);
  const row = (k, input) => `<div class="prm"><label>${FIELDS[k].label}${isRef(part[k]) ? ` <span class="hint">(:settings: ${esc(d.params[part[k].param]?.label || "")})</span>` : ""}</label>${input}<label class="check" title="A setting: it can be changed where it's placed (island builder, house)"><input type="checkbox" data-f="param" data-k2="${k}" ${isRef(part[k]) ? "checked" : ""}>:settings:</label></div>`;
  const select = (k, list) => `<select data-f="${k}">${list.map((o) => `<option ${o === val(k) ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  if (part.shape === "text") {
    return row("text", `<input type="text" data-f="text" value="${esc(val("text") ?? "")}">`)
      + `<div class="prm"><label>Letters</label><input type="color" data-f="fg" value="${hexOf(d, part, "fg", "#FFFFFF")}"><output></output></div>
      <p class="hint">The board is its <b>Colour</b> below. It glows a little in the evening.</p>`;
  }
  return row("look", `<input type="number" data-f="look" min="0" max="99" step="1" value="${Number(val("look")) || 0}">`)
    + row("act", select("act", ACTS())) + row("pose", select("pose", FIELDS.pose.options))
    + `<div class="prm"><label>Shirt</label><input type="color" data-f="shirt" value="${hexOf(d, part, "shirt", "#3D7DCA")}"><label class="check" title="Off: their own"><input type="checkbox" data-f="shirtOn" ${part.shirt ? "checked" : ""}>on</label></div>
    <p class="hint">A local (the look: try numbers). <b>Middle at</b> is where their feet are. They move in the island workshop.</p>`;
}
/** :settings: on: that thing of the part becomes a setting (a new one, named after it); off: back to its value. */
function toggleParam(d, part, k, on) {
  if (on) {
    let name = k, n = 2;
    while (d.params[name]) name = `${k}${n++}`;
    const F = FIELDS[k];
    d.params[name] = { label: F.label, type: F.type, default: part[k] ?? (F.type === "number" ? 0 : ""),
      ...(F.type === "select" ? { options: k === "act" ? ACTS() : F.options } : {}), ...(F.min != null ? { min: F.min, max: F.max, step: F.step } : {}) };
    part[k] = { param: name };
  } else if (isRef(part[k])) {
    const name = part[k].param;
    part[k] = d.params[name]?.default;
    if (!d.parts.some((p) => Object.values(p).some((v) => isRef(v) && v.param === name))) delete d.params[name];
  }
}
let shown = "";
function partPanel() {
  const d = data(), part = d.parts[S.sel];
  const key = JSON.stringify([S.asset, S.sel, part, d.params, part?.mesh && meshData(d, part.mesh), !!ed, ed && [S.emode, esel.size, S.sym, S.xray, S.brush, S.radius, S.strength]]);
  if (key === shown) return;                     // (unchanged: don't disturb what's being typed)
  shown = key;
  if (!part) {
    $("#partBox").innerHTML = `<p class="hint">${d.parts.length ? "Click a part to move, turn, stretch or colour it." : "No parts yet: pick a shape above and click the floor."}</p>`;
    return;
  }
  if (ed) return editPanel(d, part);
  const v = (f, k) => part[f]?.[k] ?? (f === "size" ? 0.3 : 0);
  const xyz = (f, label, step) => `<div class="xyz"><label>${label}</label>${[0, 1, 2].map((k) => `<input type="number" step="${step}" data-f="${f}" data-k="${k}" value="${v(f, k)}">`).join("")}</div>`;
  const range = (f, label, min, max, step, val) => `<div class="prm"><label>${label}</label><input type="range" data-f="${f}" min="${min}" max="${max}" step="${step}" value="${val}"><output>${val}</output></div>`;
  const fromLook = worn() && P.LOOK_COLORS[part.color];
  const linked = !part.color?.startsWith("#") && (d.params[part.color] || (fromLook && { label: fromLook }));
  const color = d.params[part.color]?.default || (fromLook && buddyC ? P.lookColors(buddyC.look)[part.color] : !linked && part.color) || "#C8B8A0";
  const opts = (list, val) => list.map(([k, t]) => `<option value="${esc(k)}" ${k === val ? "selected" : ""}>${esc(t)}</option>`).join("");
  const names = part.shape === "mesh" ? { mesh: "Mesh", ...SHAPE_NAMES } : SHAPE_NAMES;
  $("#partBox").innerHTML = `<div class="card">
    <div class="prm"><label>Part ${S.sel + 1}</label><select data-f="shape">${opts(Object.entries(names), part.shape || "box")}</select><output></output></div>
    ${part.shape === "mesh" ? meshCard(d, part) : ""}
    <div class="xyz"><span></span><span class="ax">x · width</span><span class="ax">y · height</span><span class="ax">z · depth</span></div>
    ${xyz("size", "Size (m)", 0.01)}${xyz("at", "Middle at", 0.01)}${xyz("rot", "Turned (°)", 15)}
    ${part.shape === "box" ? range("round", "Round edges", 0, 0.1, 0.005, part.round || 0) : ""}
    ${part.shape === "cylinder" ? range("top", "Top (0 = a cone)", 0, 1, 0.05, part.top ?? 1) + range("sides", "Sides", 3, 32, 1, part.sides || 24) : ""}
    ${part.shape === "ring" ? range("thick", "Thickness", 0.1, 1, 0.05, part.thick ?? 0.4) : ""}
    ${part.shape === "text" || part.shape === "character" ? wordsPanel(d, part) : ""}
    ${part.shape === "light" ? range("power", "Power", 0, 6, 0.1, part.power ?? 2) + range("reach", "Reach (m)", 0.5, 10, 0.1, part.reach ?? 3.5) + `<p class="hint">The light comes on in the evening on the islands. Elsewhere (a project's own scenes), its code can switch the named ones.</p>` : ""}
    ${part.shape === "character" ? "" : `<div class="prm"><label>${linked ? `Colour: ${esc(d.params[part.color].label)}` : "Colour"}</label><input type="color" data-f="color" value="${color}"><output></output></div>
    <div class="prm"><label>Colour setting</label><select data-f="link">${opts([["", "— its own colour"], ...Object.entries(d.params).map(([k, p]) => [k, p.label]), ...(worn() ? Object.entries(P.LOOK_COLORS) : []), ["+new", ":plus: Make this a setting…"]], linked ? part.color : "")}</select><output></output></div>
    <div class="prm"><label>Finish</label><select data-f="finish">${opts((P?.FINISHES || []).map((f) => [f, f]), part.finish || "matte")}</select><output></output></div>`}
    <div class="row"><button class="btn" data-op="copy">⧉ Copy</button><button class="btn" data-op="mirror">⇋ Mirror copy</button>${worn() ? "" : `<button class="btn" data-op="floor">⤓ On the floor</button>`}<button class="btn" data-op="del">:trash: Delete</button>${!["mesh", "light", "text", "character"].includes(part.shape) ? `<button class="btn" data-op="toMesh" title="Its points and faces, to model or sculpt">:hammer: Turn into a mesh</button>` : ""}</div>
  </div>`;
}
// a mesh part: which mesh, who else uses it, and the way into the mesh editor
function meshCard(d, part) {
  const md = meshData(d, part.mesh), shared = part.mesh?.startsWith("@"), n = usersOf(d, part.mesh);
  if (!md) return `<p class="hint">:warning: Its mesh <b>${esc(part.mesh)}</b> isn't there (a box stands in for it).</p>`;
  const size = md.kind === "poly" ? ` · ${md.verts.length / 3} points, ${md.faces.length} faces` : ` · ${md.points.length} points in its outline`;
  return `<div class="mesh">
    <p class="hint"><b>${KINDS[md.kind] || md.kind}</b> mesh ${shared
      ? `<b>${esc(md.label || part.mesh)}</b>, shared: <a href="${vscode(server.root, MESH_FILE(part.mesh.slice(1)), 1)}">meshes/${esc(part.mesh.slice(1))}.json</a> (changing it changes it in every asset)`
      : `<code>${esc(part.mesh)}</code>`}${size}${n > 1 ? ` · ${n} parts here are this mesh (copies): they change together` : ""}${part.flip ? " · this one mirrored" : ""}</p>
    <div class="row"><button class="btn on" data-op="edit">:pencil: Edit shape <kbd>Tab</kbd></button>${n > 1 || shared ? `<button class="btn" data-op="own" title="A copy of the mesh just for this part">⧉ Its own mesh</button>` : ""}${shared ? "" : `<button class="btn" data-op="share" title="Put it in ${esc(dirOf("meshes"))}/, for any asset (it shows in the palette)">:upload: Share</button>`}</div>
  </div>`;
}
// how many parts use a setting (a colour by its name; anything else as { param })
const usedBy = (d, k) => d.parts.filter((p) => COLOR_KEYS.some((c) => p[c] === k) || Object.values(p).some((v) => isRef(v) && v.param === k)).length;
function paramsPanel() {
  const d = data();
  if (isCode(defNow())) { $("#paramsBox").innerHTML = `<p class="hint">(Its settings are in its code.)</p>`; return; }
  // each setting's default, as the kind of thing it is
  const input = (p) => p.type === "color" ? `<input type="color" data-f="default" value="${p.default}">`
    : p.type === "bool" ? `<label class="check"><input type="checkbox" data-f="default" ${p.default ? "checked" : ""}>on</label>`
    : p.type === "select" ? `<select data-f="default">${(p.options || []).map((o) => `<option ${o === p.default ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
    : p.type === "number" ? `<input type="number" data-f="default" value="${p.default}" ${p.min != null ? `min="${p.min}"` : ""} ${p.max != null ? `max="${p.max}"` : ""} ${p.step != null ? `step="${p.step}"` : ""}>`
    : `<input type="text" data-f="default" value="${esc(p.default ?? "")}">`;
  $("#paramsBox").innerHTML = Object.entries(d.params).map(([k, p]) => `<div class="param" data-param="${esc(k)}">
      <input type="text" data-f="label" value="${esc(p.label || k)}" title="Its name in the island builder">${input(p)}<button class="step" data-op="unparam" title="Remove (its parts keep what it is now)">✕</button>
    </div>`).join("") + `<p class="hint">${Object.keys(d.params).length ? `Each one shows in the island builder's (and the house's) settings. ${Object.keys(d.params).map((k) => `${esc(d.params[k].label)}: ${usedBy(d, k)} part${usedBy(d, k) === 1 ? "" : "s"}`).join(" · ")}.` : "None yet. Click a part, then \"Colour setting → ＋ Make this a setting\": every part of that colour then changes together. A text or someone part: :settings: next to what should change."}</p>`;
}

// panel events
$("#asset").addEventListener("change", (e) => { S.asset = e.target.value; S.sel = null; S.edit = false; save(); person(); rebuild(); });
$("#wear").addEventListener("change", async (e) => {
  if (!defNow()) return;
  try { await saveProps(fileOf(S.asset), { wear: e.target.value || null }); status(true, `Saved ${nameOf(S.asset)} · ${e.target.value ? `worn: ${e.target.value}` : "not worn"}`); } catch (err) { showError("Couldn't save", err); }
});
for (const b of document.querySelectorAll("[data-step]")) b.addEventListener("click", () => {
  const list = L?.LIBRARY || [];
  if (!list.length) return;
  const i = (list.findIndex((a) => a.id === S.asset) + Number(b.dataset.step) + list.length) % list.length;
  S.asset = list[i].id; S.sel = null; S.edit = false; save(); panel(); person(); rebuild();
});
for (const f of ["emoji", "label"]) $(`#${f}`).addEventListener("change", async (e) => {
  const v = e.target.value.trim();
  if (!v || !defNow()) return;
  try { await saveProps(fileOf(S.asset), f === "emoji" ? { emoji: null, badge: v ? { emoji: v } : null } : { [f]: v }); status(true, `Saved ${nameOf(S.asset)} · its ${f === "emoji" ? "badge" : "name"}`); } catch (err) { showError("Couldn't save", err); }
});
$("#newAsset").addEventListener("click", async () => {
  const label = prompt("The new asset's name, e.g. Armchair:");
  if (!label) return;
  const id = idOf(label);
  const emoji = prompt("An emoji for it (or nothing: the asset icon):", "") || "";
  try {
    const r = await fetch("/__new", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "asset", id, ...(emoji ? { badge: { emoji } } : {}), label }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    S.asset = id; S.sel = null; S.edit = false; save();
    status(true, `New asset: ${dirOf("assets")}/${id}.json`);
  } catch (e) { showError("Couldn't make the asset", e); }
});
let placing = null;
$("#palette").addEventListener("click", (e) => {
  const b = e.target.closest("[data-shape]");
  if (!b) return;
  if (ed) toggleEdit(false);
  placing = placing === b.dataset.shape ? null : b.dataset.shape;
  if (placing) mover.detach(); else pick(S.sel);
  for (const x of document.querySelectorAll("#palette button")) x.classList.toggle("on", x.dataset.shape === placing);
  hint();
});
const hint = () => { $("#addHint").innerHTML = placing ? `Click the floor or a part to put a <b>${esc(shapes().find((s) => s.id === placing)?.label.toLowerCase() || "shape")}</b> there (hold <kbd>Shift</kbd> to put several). <kbd>Esc</kbd>: stop.` : "Pick a shape, then click the floor or another part to put it there. After the light: words, someone, and meshes (<kbd>Tab</kbd> edits a mesh's shape)."; };
$("#mode").addEventListener("click", (e) => {
  const b = e.target.closest("[data-mode]");
  if (b) setMode(b.dataset.mode);
});
function setMode(m) {
  S.mode = m; save();
  mover.setMode(m);
  for (const b of document.querySelectorAll("#mode button")) b.classList.toggle("on", b.dataset.mode === m);
}
document.querySelector("aside").addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "snap") { S.snap = t.checked; save(); mover.setSnap(S.snap && !ed); }
  if (t.id === "person") { S.person = t.checked; save(); person(); rebuild(); }
  if (t.id === "grid") { S.grid = t.checked; save(); helpers.visible = S.grid; }
});
$("#undo").addEventListener("click", doUndo);
$("#resetCam").addEventListener("click", resetCam);

// the part's settings
// (saved when let go: sliders and the colour picker are not redrawn while they're being used)
const RANGES = ["round", "top", "sides", "thick", "power", "reach"];
$("#partBox").addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.ef) return editInput(t, false);
  if (RANGES.includes(t.dataset.f)) t.nextElementSibling.textContent = t.value;
});
$("#partBox").addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.ef) return editInput(t, true);
  const f = t.dataset.f;
  if (f) setPart(f, t.type === "checkbox" ? t.checked : t.value, t.dataset.k2 ?? Number(t.dataset.k));
});
function setPart(f, value, k) {
  const d = data(), part = d.parts[S.sel];
  if (!part) return;
  if (f === "size" || f === "at" || f === "rot") {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    part[f] = [0, 1, 2].map((j) => (j === k ? (f === "size" ? Math.max(0.005, r3(n)) : r3(n)) : part[f]?.[j] ?? (f === "size" ? 0.3 : 0)));
    if (f === "rot" && !part.rot.some((a) => a)) delete part.rot;
  } else if (RANGES.includes(f)) {
    part[f] = Number(value);
    if ((f === "round" && !part[f]) || (f === "top" && part[f] === 1) || (f === "sides" && part[f] === 24) || (f === "thick" && part[f] === 0.4)) delete part[f];
  } else if (f === "text" || f === "look" || f === "act" || f === "pose") {
    const v = f === "look" ? Math.max(0, Math.round(Number(value) || 0)) : value;
    if (isRef(part[f]) && d.params[part[f].param]) d.params[part[f].param].default = v; else part[f] = v;
  } else if (f === "fg" || f === "shirt") {
    if (typeof part[f] === "string" && !part[f].startsWith("#") && d.params[part[f]]) d.params[part[f]].default = value; else part[f] = value;
  } else if (f === "shirtOn") {
    if (value) part.shirt ||= "#3D7DCA"; else { delete part.shirt; delete part.ownShirt; }
  } else if (f === "param") {
    toggleParam(d, part, k, value);
  } else if (f === "shape") {
    if (value === "mesh") return;
    part.shape = value;
    for (const x of ["round", "top", "sides", "thick", "mesh", "flip", "text", "fg", "look", "act", "pose", "shirt", "ownShirt"]) delete part[x];
    const start = P.SHAPES.find((s) => s.part.shape === value)?.part;   // (a text or someone: what a new one has)
    if (value === "text" || value === "character") for (const [x, v] of Object.entries(start || {})) if (!["shape", "size"].includes(x)) part[x] ??= structuredClone(v);
  } else if (f === "finish") {
    if (value === "matte") delete part.finish; else part.finish = value;
  } else if (f === "color") {
    if (!part.color?.startsWith("#") && d.params[part.color]) d.params[part.color].default = value;   // a setting: its colour
    else if (P.LOOK_COLORS[part.color]) part.color = value;                                           // (no longer the look's)
    else part.color = value;
  } else if (f === "link") {
    if (value === "+new") return newParam(d, part);
    const now = d.params[part.color]?.default || (P.LOOK_COLORS[part.color] && buddyC ? P.lookColors(buddyC.look)[part.color] : part.color);
    part.color = value || now;
  }
  saveData(d, `${f} of part ${S.sel + 1}`);
}
function newParam(d, part) {
  const label = prompt("A name for this colour, as the island builder will show it (e.g. Fabric):");
  if (!label) return partPanel();
  const key = idOf(label, 24, "color");
  if (d.params[key]) { alert(`There's already a colour called ${key}.`); return partPanel(); }
  const hex = part.color?.startsWith("#") ? part.color : "#C8B8A0";
  d.params[key] = { label, type: "color", default: hex };
  let n = 0;
  for (const p of d.parts) if (p.color === hex) { p.color = key; n++; }
  if (!n) part.color = key;
  saveData(d, `new colour setting ${label} (${Math.max(n, 1)} parts)`);
}
$("#paramsBox").addEventListener("change", (e) => {
  const row = e.target.closest("[data-param]");
  if (!row) return;
  const d = data(), p = d.params[row.dataset.param];
  if (!p) return;
  if (e.target.dataset.f === "label" && e.target.value.trim()) p.label = e.target.value.trim();
  if (e.target.dataset.f === "default") p.default = p.type === "bool" ? e.target.checked : p.type === "number" ? Number(e.target.value) : e.target.value;
  saveData(d, `setting ${p.label}`);
});
$("#paramsBox").addEventListener("click", (e) => {
  if (e.target.dataset.op !== "unparam") return;
  const k = e.target.closest("[data-param]").dataset.param, d = data(), p = d.params[k];
  for (const part of d.parts) {
    for (const c of COLOR_KEYS) if (part[c] === k) part[c] = p.default;
    for (const [x, v] of Object.entries(part)) if (isRef(v) && v.param === k) part[x] = p.default;
  }
  delete d.params[k];
  saveData(d, `removed the setting ${p.label}`);
});
$("#partBox").addEventListener("click", (e) => {
  if (e.target.id === "makeEditable") return makeEditable();
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.eop) return editOp(b.dataset.eop);
  if (b.dataset.emode) return setEmode(b.dataset.emode);
  if (b.dataset.brush) { S.brush = b.dataset.brush; save(); return partPanel(); }
  if (b.dataset.op) partOp(b.dataset.op);
});
function partOp(op) {
  const d = data(), part = d.parts[S.sel];
  if (!part) return;
  const i = S.sel;
  if (op === "edit") return toggleEdit(true);
  if (op === "toMesh") return toMesh();
  if (op === "own") return ownMesh();
  if (op === "share") return shareMesh();
  if (op === "del") { d.parts.splice(i, 1); S.sel = null; return saveData(d, `deleted part ${i + 1}`); }
  if (op === "copy" || op === "mirror") {
    const c = structuredClone(part);
    if (op === "copy") c.at = [r3(c.at[0] + 0.05), c.at[1], r3(c.at[2] + 0.05)];
    else {
      c.at = [r3(-c.at[0]), c.at[1], c.at[2]];
      if (c.rot) c.rot = [c.rot[0], r3(-c.rot[1]), r3(-c.rot[2])];
      if (c.shape === "mesh") { if (c.flip) delete c.flip; else c.flip = true; }   // (its shape mirrored too: a left hand from a right one)
    }
    d.parts.push(c);
    S.sel = d.parts.length - 1;
    return saveData(d, op === "copy" ? `copied part ${i + 1}` : `mirrored part ${i + 1}`);
  }
  if (op === "floor") {
    const m = meshes[i];
    if (!m) return;
    const low = new THREE.Box3().setFromObject(m).min.y;
    part.at = [part.at[0], r3(part.at[1] - low), part.at[2]];
    return saveData(d, `part ${i + 1} on the floor`);
  }
}
addEventListener("keydown", (e) => {
  if (e.target.matches?.("input, select, textarea")) return;
  if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); return doUndo(); }
  if (e.key === "Tab") {
    const part = data().parts[S.sel];
    if (part?.shape === "mesh" || ed) { e.preventDefault(); toggleEdit(!ed); }
    return;
  }
  if (ed) return editKey(e);
  if ((e.ctrlKey || e.metaKey) && e.key === "d") { e.preventDefault(); return partOp("copy"); }
  if (e.key === "Escape") { placing = null; panel(); hint(); return pick(null); }
  if (e.key === "Delete" || e.key === "Backspace") return partOp("del");
  if (e.key === "m") return partOp("mirror");
  if (e.key === "f" && S.sel != null) return frame();
  if (S.sel != null && ["w", "r", "s"].includes(e.key) && !e.ctrlKey && !e.metaKey) setMode({ w: "translate", r: "rotate", s: "scale" }[e.key]);
});

// ── Clicks in 3D: put a new shape down, or pick a part (editing a mesh: its points, edges or faces) ──
let down = null;
canvas.addEventListener("pointerdown", (e) => {
  down = [e.clientX, e.clientY];
  if (!ed?.P || e.button !== 0) return;
  // (before the camera sees it: a brush stroke or a box doesn't turn the view)
  if (S.emode === "sculpt") { if (strokeStart(e)) { controls.enabled = false; down = null; } return; }
  if (e.ctrlKey || e.metaKey) { controls.enabled = false; boxSel = { x: e.clientX, y: e.clientY, add: e.shiftKey }; down = null; drawBox(e); }
}, { capture: true });
canvas.addEventListener("pointerup", (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
  if (!placing && mover.busy()) return;          // the end of a drag, not a click
  if (ed) { if (ed.P && S.emode !== "sculpt") select(pickElement(e), e.shiftKey); return; }
  const hit = rayAt(e).intersectObjects([...meshes.filter(Boolean), floor, ...(worn() && buddy ? [buddy] : [])], true).find((h) => h.object.isMesh);
  if (placing) return hit && place(hit, e.shiftKey);
  pick(partOf(hit?.object));
});
addEventListener("pointermove", (e) => {
  if (stroke) strokeMove(e);
  else if (boxSel) drawBox(e);
  else if (ed?.P && S.emode === "sculpt" && e.target === canvas) brushAt(e);
});
addEventListener("pointerup", (e) => {
  if (stroke) strokeEnd();
  if (boxSel) boxEnd(e);
  controls.enabled = true;
});
// which part an object belongs to (a someone is many meshes)
function partOf(o) {
  for (let x = o; x; x = x.parent) if (meshes.includes(x)) return x.userData.part;
  return null;
}
function rayAt(e) {
  const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  return ray;
}
// a new shape where clicked: resting on the floor, or on the face of the part that was clicked
function place(hit, more) {
  if (!defNow()) return showError("No asset to put it in", "Make one first with ＋ New asset.");
  if (isCode(defNow())) return showError("This one is code", "Make it editable first (the button in the panel), then add shapes to it.");
  const shape = shapes().find((s) => s.id === placing);
  if (!shape) return;
  // a mesh: a new one of the asset's (or a shared one), the part as big as the mesh is
  let part, mesh = null;
  if (shape.mesh || shape.shared) {
    mesh = shape.shared ? sharedMesh(shape.shared) : shape.mesh();
    part = { shape: "mesh", mesh: shape.shared ? `@${shape.shared}` : null, size: fitData(mesh, false).e.map((v) => Math.max(0.005, r3(v))) };
  } else part = structuredClone(shape.part);
  if (worn()) part.size = part.size.map((v) => r3(v / 4));   // (things worn are small)
  // in the asset's own numbers (a worn one sits on the character, maybe bigger: the head is 1.35 ×)
  model.updateMatrixWorld(true);
  const inv = model.matrixWorld.clone().invert();
  const nWorld = hit.object === floor ? new THREE.Vector3(0, 1, 0) : hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  const n = nWorld.transformDirection(inv);
  const half = new THREE.Vector3(...part.size).multiplyScalar(0.5);
  const c = hit.point.clone().applyMatrix4(inv).add(new THREE.Vector3(n.x * half.x, n.y * half.y, n.z * half.z));
  const snap = (v) => r3(S.snap ? Math.round(v / 0.01) * 0.01 : v);
  part.at = [snap(c.x), snap(hit.object === floor && !worn() ? Math.max(c.y, half.y) : c.y), snap(c.z)];
  if (part.shape === "character") part.at[1] = r3(part.at[1] - half.y);   // (their feet)
  const d = data();
  if (mesh && !shape.shared) { part.mesh = newMeshName(d, shape.id); d.meshes[part.mesh] = mesh; }
  if (!["text", "character", "light"].includes(part.shape)) part.color = d.parts[S.sel]?.color || "#C8B8A0";   // the colour of the part picked last (a board, a light: its own)
  d.parts.push(part);
  S.sel = d.parts.length - 1;
  if (!more) { placing = null; panel(); hint(); }
  saveData(d, `added a ${shape.label.toLowerCase()}`);
}

// ── Meshes: made from a shape, shared, imported ──
/** The selected part (a box, a ball…) → a mesh part with the same shape, as points and faces to model. */
function toMesh() {
  const d = data(), part = d.parts[S.sel];
  if (!part || part.shape === "mesh" || part.shape === "light") return;
  const made = P.partMesh({ ...part, round: 0 }, "#FFFFFF");   // (a box: a clean cube, 6 faces; Smooth all rounds it)
  const g = made.geometry.clone().scale(made.scale.x, made.scale.y, made.scale.z);   // (in metres)
  if (!made.geometry.userData.shared) made.geometry.dispose();
  const mesh = ME.toData(ME.fromGeometry(g));
  g.dispose();
  const { shape, round, top, sides, thick, ...rest } = part;
  const name = newMeshName(d, shape);
  const next = { shape: "mesh", mesh: name, ...rest };
  refit(next, { c: [0, 0, 0], e: [...(part.size || [0.3, 0.3, 0.3])] }, fitData(mesh, false));
  d.meshes[name] = mesh;
  d.parts[S.sel] = next;
  saveData(d, `part ${S.sel + 1} is a mesh now`);
}
/** A copy of its mesh, just for this part (a copy of a copy, or a shared one: change it here only). */
function ownMesh() {
  const d = data(), part = d.parts[S.sel], md = part && meshData(d, part.mesh);
  if (!md) return;
  const name = newMeshName(d, part.mesh.startsWith("@") ? part.mesh.slice(1) : part.mesh.replace(/\d+$/, ""));
  d.meshes[name] = structuredClone(shapeOnly(md));
  part.mesh = name;
  saveData(d, `part ${S.sel + 1} has its own mesh`);
}
/** Its mesh → <meshes>/<name>.json, for any asset (the parts here use it from there). */
async function shareMesh() {
  const d = data(), part = d.parts[S.sel], md = part && d.meshes[part.mesh];
  if (!md) return;
  const label = prompt("A name for the shared mesh (it shows in the palette, for every asset), e.g. Leaf:");
  if (!label) return;
  const id = idOf(label, 30, "mesh");
  if (P.MESHES[id]) return alert(`There's already a shared mesh called ${id}.`);
  try {
    const r = await fetch("/__new", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "mesh", id, label }) });
    const res = await r.json();
    if (!r.ok) throw new Error(res.error);
    pendingShared[id] = { id, label, ...md };
    await saveProps(MESH_FILE(id), meshProps({ kind: "poly", verts: [], faces: [] }, md));
  } catch (e) { return showError("Couldn't share the mesh", e); }
  const was = part.mesh;
  for (const p of d.parts) if (p.mesh === was) p.mesh = `@${id}`;
  saveData(d, `shared its mesh: meshes/${id}.json`);
}
// :download: a model from another program (Blender…): .glb / .gltf (one file) or .obj; a part per colour
$("#importBtn").addEventListener("click", () => { if (!defNow() || isCode(defNow())) return showError("No asset to put it in", "Pick (or make) an asset made of shapes first."); $("#importFile").click(); });
$("#importFile").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (file) try { await importModel(file); } catch (err) { showError(`Couldn't import ${file.name}`, err); }
});
async function importModel(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  let root;
  if (ext === "obj") {
    const { OBJLoader } = await import("three/addons/loaders/OBJLoader.js");
    root = new OBJLoader().parse(await file.text());
  } else if (ext === "glb" || ext === "gltf") {
    const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
    root = (await new GLTFLoader().parseAsync(ext === "glb" ? await file.arrayBuffer() : await file.text(), "")).scene;
  } else throw new Error("Only .glb, .gltf (in one file) and .obj");
  root.updateMatrixWorld(true);
  const groups = new Map();                      // colour → its pieces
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
  if (!groups.size) throw new Error("There's no mesh in it.");
  const join = (list) => list.reduce((a, b) => { const o = a.v.length; return { v: [...a.v, ...b.v], f: [...a.f, ...b.f.map((f) => f.map((i) => i + o))] }; }, { v: [], f: [] });
  const all = [...groups.values()].map(join), faces = all.reduce((n, p) => n + p.f.length, 0);
  if (faces > 20000) throw new Error(`It has ${faces} faces: too many for the house (keep it under 20000: Decimate it in Blender first).`);
  if (faces > 5000 && !confirm(`It has ${faces} faces: that's a lot for the house (and for its file). Import it anyway?`)) return;
  const bb = new THREE.Box3();
  for (const p of all) for (const v of p.v) bb.expandByPoint(new THREE.Vector3(...v));
  const h = bb.max.y - bb.min.y || 1, as = h >= 0.03 && h <= 3 ? Math.round(h * 100) : 50;
  const cm = Number(prompt(`How tall should it be, in cm? (${file.name} says ${Math.round(h * 1000) / 10})`, as));
  if (!(cm > 0)) return;
  const s = cm / 100 / h, c = bb.getCenter(new THREE.Vector3());
  const d = data(), base = idOf(file.name.replace(/\.\w+$/, ""), 20, "model");
  [...groups.keys()].forEach((hex, k) => {
    const p = all[k];
    p.v = p.v.map(([x, y, z]) => [(x - c.x) * s, (y - bb.min.y) * s, (z - c.z) * s]);
    const mesh = ME.toData(p), fit = fitData(mesh, false), name = newMeshName(d, base);
    d.meshes[name] = mesh;
    d.parts.push({ shape: "mesh", mesh: name, size: fit.e.map((v) => Math.max(0.001, r3(v))), at: fit.c.map(r3), color: hex });
  });
  S.sel = d.parts.length - 1;
  saveData(d, `imported ${file.name} (${groups.size} part${groups.size > 1 ? "s" : ""}, ${faces} faces)`);
}

// ── :pencil: Edit shape: the mesh editor, on the selected mesh part ──
// While editing, the mesh is shown as it is in the part (stretched, turned): ed.T takes the mesh's own numbers to
// the world. A poly mesh: its points and faces; a turned or cut-out one: its outline (in a panel over the view).
// Each change saves (and undoes) like any other; the parts using the mesh keep their stretch (refit).
let ed = null;                // { name, kind, data, mesh, parts, T, Tinv, P (poly: the working copy), tw (twins), E (edges), root }
let esel = new Set();         // what's selected: points (numbers), edges ("a_b"), faces (numbers)
let pivot = null;             // what the arrows move, in the middle of the selected points
const ekey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
function toggleEdit(on = !S.edit) {
  const part = data().parts[S.sel];
  S.edit = !!on && part?.shape === "mesh";
  if (!S.edit) esel = new Set();
  save();
  rebuild();
  if (ed) frame();
}
/** The camera on the part (editing: on what's selected, if anything), from where it looks now. F. */
function frame() {
  const b = new THREE.Box3(), ids = selectedPoints();
  if (ed?.P && ids.length > 1) for (const i of ids) b.expandByPoint(new THREE.Vector3(...ed.P.v[i]).applyMatrix4(ed.T));
  else if (meshes[S.sel]) b.setFromObject(meshes[S.sel]);
  if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3()), r = Math.max(b.getSize(new THREE.Vector3()).length() / 2, 0.03);
  const dir = camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(c);
  camera.position.copy(c).addScaledVector(dir, (r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.25);
  controls.update();
}
function syncEdit() {
  const d = data(), part = d.parts[S.sel], m = meshes[S.sel], md = part?.shape === "mesh" ? meshData(d, part.mesh) : null;
  if (!S.edit || !md || !m) { if (S.edit) { S.edit = false; save(); } hideOutline(); return; }
  model.updateMatrixWorld(true);
  const fit = m.userData.fit;
  const N = new THREE.Matrix4().makeScale(...fit.e.map((v) => 1 / Math.max(v, 1e-4))).multiply(new THREE.Matrix4().makeTranslation(...fit.c.map((v) => -v)));
  const T = m.matrixWorld.clone().multiply(N).multiply(new THREE.Matrix4().makeScale(part.flip ? -1 : 1, 1, 1));
  ed = { name: part.mesh, kind: md.kind, data: md, mesh: m, parts: d.parts, T, Tinv: T.clone().invert() };
  mover.detach(); box.visible = false; mover.setSnap(false);
  // (its own material: lines show on it; X-ray: see through it)
  m.material = m.material.clone();
  Object.assign(m.material, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  if (S.xray && md.kind === "poly") Object.assign(m.material, { transparent: true, opacity: 0.45, depthWrite: false });
  if (md.kind === "poly") {
    ed.P = ME.fromData(md);
    ed.tw = ME.twins(ed.P);
    ed.E = ME.edges(ed.P);
    ed.Ekeys = new Set(ed.E.map(([a, b]) => ekey(a, b)));
    const n = ed.P.v.length, nf = ed.P.f.length;
    esel = new Set([...esel].filter((x) => (S.emode === "point" ? x < n : S.emode === "face" ? x < nf : ed.Ekeys.has(x))));
    ed.root = new THREE.Group();
    ed.root.matrixAutoUpdate = false;
    ed.root.matrix.copy(T);
    ed.root.userData.overlay = true;
    scene.add(ed.root);
    overlay();
    attachPivot();
    hideOutline();
  } else showOutline(md);
  partPanel();
}
function stopEdit() {
  if (!ed) return;
  if (ed.root) { scene.remove(ed.root); ed.root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
  detachPivot();
  ed = null;
  stroke = null;
  mover.setSnap(S.snap);
}
// the mesh as it is now (a poly one: the working copy) → every part that is it, at once (not saved yet)
const polyNow = () => ({ ...ed.data, verts: ed.P.v.flat(), faces: ed.P.f });
function live(md = polyNow()) {
  meshes.forEach((m, i) => {
    const part = ed.parts[i];
    if (part?.shape !== "mesh" || part.mesh !== ed.name || !m.userData.fit) return;
    const g = normalize(rawGeometry(md, !!part.flip), m.userData.fit);
    m.geometry.dispose();
    m.geometry = g;
  });
}
/** Save the mesh's new shape (and refit every part that is it). */
function commitMesh(md, what) {
  const d = data(), name = ed.name, before = ed.data;
  for (const part of d.parts) if (part.shape === "mesh" && part.mesh === name) refit(part, fitData(before, !!part.flip), fitData(md, !!part.flip));
  if (name.startsWith("@")) return saveData(d, `${what} (shared mesh)`, { id: name.slice(1), mesh: { id: before.id, ...(badgeOf(before) ? { badge: badgeOf(before) } : {}), label: before.label, ...shapeOnly(md) } });
  d.meshes[name] = shapeOnly(md);
  saveData(d, what);
}
function commitPoly(what, P = ed.P) {
  const C = ME.compact(P), at = (i) => C.map.get(i);
  if (S.emode === "point") esel = new Set([...esel].map(at).filter((i) => i !== undefined));
  if (S.emode === "edge") esel = new Set([...esel].map((k) => k.split("_").map(Number).map(at)).filter(([a, b]) => a !== undefined && b !== undefined).map(([a, b]) => ekey(a, b)));
  commitMesh(ME.toData(C, ed.data), what);
}

// the points, edges and selected faces, drawn over the mesh (in its own numbers: ed.root is at ed.T)
function overlay() {
  const r = ed.root, P = ed.P, xr = S.xray, sculpt = S.emode === "sculpt";
  for (const c of [...r.children]) { r.remove(c); c.geometry?.dispose(); c.material?.dispose(); }
  const at = (ids) => new THREE.Float32BufferAttribute(ids.flatMap((i) => P.v[i]), 3);
  const add = (o) => { o.renderOrder = 3; r.add(o); return o; };
  const lines = (ids, color, opacity) => add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", at(ids)), new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: !xr })));
  const dots = (ids, color, size) => add(new THREE.Points(new THREE.BufferGeometry().setAttribute("position", at(ids)), new THREE.PointsMaterial({ color, size, sizeAttenuation: false, depthTest: !xr })));
  lines(ed.E.flat(), "#1F2433", sculpt ? 0.1 : 0.45);
  if (sculpt) { ed.cursor = add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([...Array(48).keys()].map((k) => new THREE.Vector3(Math.cos((k / 48) * Math.PI * 2), Math.sin((k / 48) * Math.PI * 2), 0))), new THREE.LineBasicMaterial({ color: "#E8B931", depthTest: false }))); ed.cursor.visible = false; return; }
  if (S.emode === "point") dots(P.v.map((_, i) => i), "#1F2433", 6);
  const pts = selectedPoints();
  if (S.emode === "point") dots(pts, "#E8B931", 10);
  if (S.emode === "edge") lines([...esel].flatMap((k) => k.split("_").map(Number)), "#E8B931", 1);
  if (S.emode === "face" && esel.size) {
    const flat = P.v.flat(), tri = [...esel].flatMap((fi) => triangulate(flat, P.f[fi]).flat());
    add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", at(tri)), new THREE.MeshBasicMaterial({ color: "#E8B931", transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthTest: !xr })));
    const border = [];
    for (const fi of esel) P.f[fi].forEach((a, k) => border.push(a, P.f[fi][(k + 1) % P.f[fi].length]));
    lines(border, "#B8860B", 1);
  }
}
function selectedPoints() {
  if (!ed?.P) return [];
  if (S.emode === "point") return [...esel];
  if (S.emode === "edge") return [...new Set([...esel].flatMap((k) => k.split("_").map(Number)))];
  if (S.emode === "face") return [...new Set([...esel].flatMap((fi) => ed.P.f[fi] || []))];
  return [];
}
// the arrows, on the middle of what's selected: they move (turn, stretch) the selected points
function attachPivot() {
  detachPivot();
  const ids = selectedPoints();
  if (!ed?.P || S.emode === "sculpt" || !ids.length) return;
  const w = ids.map((i) => new THREE.Vector3(...ed.P.v[i]).applyMatrix4(ed.T));
  pivot = new THREE.Object3D();
  pivot.position.copy(w.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / w.length));
  pivot.userData.overlay = true;
  scene.add(pivot);
  pivot.updateMatrixWorld();
  pivot.userData.start = { ids, w, x: ids.map((i) => ed.P.v[i][0]), inv: pivot.matrixWorld.clone().invert(), sel: new Set(ids) };
  mover.attach(pivot, { move: true, lift: true, turn: true, tilt: true, size: true });
  mover.setMode(S.mode);
}
function detachPivot() {
  if (!pivot) return;
  if (mover.object === pivot) mover.detach();
  scene.remove(pivot);
  pivot = null;
}
function movePoints() {
  const st = pivot.userData.start;
  pivot.updateMatrixWorld();
  const D = pivot.matrixWorld.clone().multiply(st.inv);
  st.ids.forEach((i, k) => { ed.P.v[i] = st.w[k].clone().applyMatrix4(D).applyMatrix4(ed.Tinv).toArray(); });
  if (S.sym) mirrorMoved(st.ids, st.x, st.sel);
  live();
  overlay();
}
// symmetry: what moved on one side, its twin does mirrored (the ones in the middle stay in the middle)
function mirrorMoved(ids, x0, sel) {
  const V = ed.P.v, tw = ed.tw;
  ids.forEach((i, k) => {
    const j = tw[i];
    if (j == null || j < 0) return;
    if (j === i) { V[i][0] = 0; return; }
    if (sel.has(j) && x0[k] < 0) return;         // (both selected: the right one leads)
    V[j] = [-V[i][0], V[i][1], V[i][2]];
  });
}

// picking: what's on screen where (and whether the mesh hides it, unless X-ray)
function screenOf(raw) {
  const w = new THREE.Vector3(...raw).applyMatrix4(ed.T), p = w.clone().project(camera), r = canvas.getBoundingClientRect();
  return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height, w, front: p.z < 1 };
}
function visible(w) {
  if (S.xray) return true;
  const dir = w.clone().sub(camera.position), dist = dir.length();
  const hit = new THREE.Raycaster(camera.position.clone(), dir.normalize(), 0, dist).intersectObject(ed.mesh, false)[0];
  return !hit || hit.distance > dist - Math.max(0.003, dist * 0.004);
}
function pickElement(e) {
  const P = ed.P, mx = e.clientX, my = e.clientY;
  if (S.emode === "point") {
    const near = P.v.map((p, i) => { const s = screenOf(p); return { i, s, d: Math.hypot(s.x - mx, s.y - my) }; }).filter((o) => o.d < 12 && o.s.front).sort((a, b) => a.d - b.d);
    return near.find((o) => visible(o.s.w))?.i ?? null;
  }
  if (S.emode === "edge") {
    const near = ed.E.map(([a, b]) => {
      const A = screenOf(P.v[a]), B = screenOf(P.v[b]), l2 = (B.x - A.x) ** 2 + (B.y - A.y) ** 2;
      const t = l2 ? Math.max(0, Math.min(1, ((mx - A.x) * (B.x - A.x) + (my - A.y) * (B.y - A.y)) / l2)) : 0;
      return { k: ekey(a, b), d: Math.hypot(A.x + t * (B.x - A.x) - mx, A.y + t * (B.y - A.y) - my), w: A.w.clone().lerp(B.w, 0.5), front: A.front && B.front };
    }).filter((o) => o.d < 8 && o.front).sort((a, b) => a.d - b.d);
    return near.find((o) => visible(o.w))?.k ?? null;
  }
  const hit = rayAt(e).intersectObject(ed.mesh, false)[0];
  return hit ? ed.mesh.geometry.userData.faceOf?.[hit.faceIndex] ?? null : null;
}
// with symmetry, the twin on the other side too
function withTwins(list) {
  if (!S.sym) return list;
  const tw = ed.tw;
  if (S.emode === "point") return [...new Set([...list, ...list.map((i) => tw[i]).filter((i) => i >= 0)])];
  if (S.emode === "edge") return [...new Set([...list, ...list.map((k) => { const [a, b] = k.split("_").map(Number); return tw[a] >= 0 && tw[b] >= 0 ? ekey(tw[a], tw[b]) : null; }).filter((k) => k && ed.Ekeys.has(k))])];
  return ME.twinFaces(ed.P, list, tw);
}
function select(id, add) {
  const ids = id == null ? [] : withTwins([id]);
  if (!add) esel = new Set(ids);
  else if (id != null) { const off = esel.has(id); for (const x of ids) if (off) esel.delete(x); else esel.add(x); }
  overlay();
  attachPivot();
  partPanel();
}
// Ctrl-drag: everything in a box
let boxSel = null;
function drawBox(e) {
  const el = $("#boxSel"), r = canvas.getBoundingClientRect();
  Object.assign(el.style, { left: `${Math.min(boxSel.x, e.clientX) - r.left}px`, top: `${Math.min(boxSel.y, e.clientY) - r.top}px`, width: `${Math.abs(e.clientX - boxSel.x)}px`, height: `${Math.abs(e.clientY - boxSel.y)}px` });
  el.hidden = false;
}
function boxEnd(e) {
  const b = boxSel;
  boxSel = null;
  $("#boxSel").hidden = true;
  if (!ed?.P) return;
  const [x0, x1, y0, y1] = [Math.min(b.x, e.clientX), Math.max(b.x, e.clientX), Math.min(b.y, e.clientY), Math.max(b.y, e.clientY)];
  const P = ed.P, inside = (s) => s.front && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1;
  let ids;
  if (S.emode === "point") ids = P.v.map((_, i) => i).filter((i) => { const s = screenOf(P.v[i]); return inside(s) && visible(s.w); });
  else if (S.emode === "edge") ids = ed.E.filter(([a, c]) => { const A = screenOf(P.v[a]), B = screenOf(P.v[c]); return inside(A) && inside(B) && visible(A.w.clone().lerp(B.w, 0.5)); }).map(([a, c]) => ekey(a, c));
  else ids = P.f.map((_, i) => i).filter((fi) => { const s = screenOf(ME.center(P, P.f[fi])); return inside(s) && visible(s.w); });
  if (!b.add) esel = new Set();
  for (const x of withTwins(ids)) esel.add(x);
  overlay();
  attachPivot();
  partPanel();
}

// :paintbrush: sculpting: pull, push, smooth, grab (the brush is a ball of S.radius, in the mesh's own metres)
let stroke = null;
const fall = (t) => (1 - t * t) ** 2;
function strokeStart(e) {
  const hit = rayAt(e).intersectObject(ed.mesh, false)[0];
  if (!hit) return false;
  const raw = hit.point.clone().applyMatrix4(ed.Tinv), R = S.radius;
  stroke = { last: null, nb: ME.neighbours(ed.P) };
  if (S.brush === "grab") {
    const centers = [[raw, 1], ...(S.sym ? [[new THREE.Vector3(-raw.x, raw.y, raw.z), -1]] : [])], pts = [];
    ed.P.v.forEach((p, i) => {
      const v = new THREE.Vector3(...p);
      const near = centers.map(([c, sx]) => [c.distanceTo(v), sx]).sort((a, b) => a[0] - b[0])[0];
      if (near[0] < R) pts.push([i, [...p], fall(near[0] / R), near[1]]);
    });
    stroke.grab = { plane: new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), hit.point), from: hit.point.clone(), pts };
  } else dab(raw);
  live();
  return true;
}
function strokeMove(e) {
  if (!ed?.P) { stroke = null; return; }
  if (stroke.grab) {
    const g = stroke.grab, to = rayAt(e).ray.intersectPlane(g.plane, new THREE.Vector3());
    if (!to) return;
    const dv = to.applyMatrix4(ed.Tinv).sub(g.from.clone().applyMatrix4(ed.Tinv));
    for (const [i, p0, w, sx] of g.pts) {
      ed.P.v[i] = [p0[0] + dv.x * w * sx, p0[1] + dv.y * w, p0[2] + dv.z * w];
      if (S.sym && ed.tw[i] === i) ed.P.v[i][0] = 0;
    }
  } else {
    const hit = rayAt(e).intersectObject(ed.mesh, false)[0];
    if (!hit) return;
    const raw = hit.point.clone().applyMatrix4(ed.Tinv);
    brushAt(e, hit);
    if (stroke.last && stroke.last.distanceTo(raw) < S.radius * 0.2) return;
    dab(raw);
  }
  live();
}
function dab(raw) {
  stroke.last = raw.clone();
  const P = ed.P, R = S.radius, s = S.strength, N = ME.pointNormals(P), old = [...P.v];
  const centers = [raw, ...(S.sym ? [new THREE.Vector3(-raw.x, raw.y, raw.z)] : [])];
  P.v.forEach((p, i) => {
    const v = new THREE.Vector3(...p), d = Math.min(...centers.map((c) => c.distanceTo(v)));
    if (d >= R) return;
    const w = fall(d / R);
    if (S.brush === "smooth") {
      const nb = stroke.nb[i];
      if (!nb.length) return;
      const avg = [0, 1, 2].map((k) => nb.reduce((a, j) => a + old[j][k], 0) / nb.length);
      P.v[i] = p.map((x, k) => x + (avg[k] - x) * Math.min(1, s * w));
    } else {
      const amt = (S.brush === "push" ? -1 : 1) * s * w * R * 0.12;
      P.v[i] = p.map((x, k) => x + N[i].getComponent(k) * amt);
    }
    if (S.sym && ed.tw[i] === i) P.v[i][0] = 0;
  });
}
function strokeEnd() {
  stroke = null;
  if (ed?.P) commitPoly(`sculpted (${S.brush})`);
}
// the brush's ring, on the surface under the mouse
function brushAt(e, hit = rayAt(e).intersectObject(ed.mesh, false)[0]) {
  if (!ed?.cursor) return;
  ed.cursor.visible = !!hit;
  if (!hit) return;
  const raw = hit.point.clone().applyMatrix4(ed.Tinv);
  const n = hit.point.clone().add(hit.face.normal.clone().transformDirection(ed.mesh.matrixWorld).multiplyScalar(0.01)).applyMatrix4(ed.Tinv).sub(raw).normalize();
  ed.cursor.position.copy(raw);
  ed.cursor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  ed.cursor.scale.setScalar(S.radius);
}

// the tools
function setEmode(m) {
  if (!ed?.P || m === S.emode) return;
  // what's selected stays selected, as the new kind of thing (faces → their points…)
  const pts = new Set(selectedPoints());
  S.emode = m;
  save();
  if (m === "point") esel = pts;
  else if (m === "edge") esel = new Set(ed.E.filter(([a, b]) => pts.has(a) && pts.has(b)).map(([a, b]) => ekey(a, b)));
  else if (m === "face") esel = new Set(ed.P.f.map((f, i) => (f.every((x) => pts.has(x)) ? i : -1)).filter((i) => i >= 0));
  else esel = new Set();
  rebuild();
}
function editOp(op) {
  if (op === "done") return toggleEdit(false);
  if (op === "bake") return commitMesh(ME.toData(ME.bake(ed.data), ed.data), "baked into points and faces");
  if (!ed?.P) return;
  const P = ed.P, faces = S.emode === "face" ? [...esel] : [], nf = P.f.length;
  const need = (ok, what) => { if (!ok) status(false, what); return ok; };
  if (op === "all") {
    const every = S.emode === "point" ? P.v.map((_, i) => i) : S.emode === "edge" ? ed.E.map(([a, b]) => ekey(a, b)) : P.f.map((_, i) => i);
    esel = esel.size === every.length ? new Set() : new Set(every);
    overlay(); attachPivot(); partPanel();
    return;
  }
  if (op === "extrude") {
    if (!need(faces.length, "Extrude: select faces first (3)")) return;
    const edgeLen = faces.flatMap((fi) => P.f[fi].map((a, k) => Math.hypot(...[0, 1, 2].map((c) => P.v[a][c] - P.v[P.f[fi][(k + 1) % P.f[fi].length]][c]))));
    const r = ME.extrude(P, faces, (edgeLen.reduce((a, b) => a + b, 0) / edgeLen.length) * 0.5);
    esel = new Set(r.faces);
    setMode("translate");
    return commitPoly(`extruded ${faces.length} faces`, r.P);
  }
  if (op === "inset") {
    if (!need(faces.length, "Inset: select faces first (3)")) return;
    const r = ME.inset(P, faces, 0.25);
    esel = new Set(r.faces);
    return commitPoly(`inset ${faces.length} faces`, r.P);
  }
  if (op === "merge") {
    const pts = selectedPoints();
    if (!need(pts.length >= 2, "Merge: select two points or more (1)")) return;
    // symmetry: several on each side → each side to its own point (just a point and its twin: they meet in the middle)
    const right = pts.filter((i) => P.v[i][0] > 1e-3), left = pts.filter((i) => P.v[i][0] < -1e-3);
    let Q = P;
    const groups = S.sym && right.length > 1 && left.length > 1 ? [right, left] : [pts];
    const kept = [];
    for (const g of groups) { const r = ME.merge(Q, g); Q = r.P; kept.push(r.point); }
    esel = S.emode === "point" ? new Set(kept) : new Set();
    return commitPoly(`merged ${pts.length} points`, Q);
  }
  if (op === "subdivide" || op === "smooth") {
    const grow = (op === "smooth" || !faces.length ? nf : faces.length) * 3;
    if (!need(nf + grow <= 20000, "That would be too many faces (over 20000)")) return;
    const r = ME.subdivide(P, op === "smooth" ? null : faces, { smooth: op === "smooth" });
    esel = S.emode === "face" && faces.length && op === "subdivide" ? new Set(r.faces) : new Set();
    return commitPoly(op === "smooth" ? "smoothed (subdivided)" : `subdivided ${faces.length || "all"} faces`, r.P);
  }
  if (op === "flip") return commitPoly(`turned ${faces.length || "all"} faces inside out`, ME.flip(P, faces));
  if (op === "delete") {
    if (!need(esel.size, "Delete: select something first")) return;
    const Q = S.emode === "point" ? ME.deletePoints(P, [...esel]) : S.emode === "edge" ? ME.deleteEdges(P, [...esel].map((k) => k.split("_").map(Number))) : ME.deleteFaces(P, [...esel]);
    if (!need(Q.f.length, "That would delete all of it (delete the part instead)")) return;
    esel = new Set();
    return commitPoly(`deleted ${S.emode === "point" ? "points" : S.emode === "edge" ? "edges" : "faces"}`, Q);
  }
}
// sliders and ticks of the editor (input: shown at once; change: saved)
function editInput(t, done) {
  const f = t.dataset.ef, v = t.type === "checkbox" ? t.checked : Number(t.value);
  if (t.nextElementSibling?.tagName === "OUTPUT") t.nextElementSibling.textContent = t.value;
  if (["sym", "xray", "radius", "strength"].includes(f)) {
    if (!done) { if (f === "radius" && ed?.cursor) ed.cursor.scale.setScalar(v); return; }
    S[f] = v;
    save();
    return f === "xray" ? rebuild() : partPanel();
  }
  if (!ed) return;
  const md = { ...ed.data };
  if (f === "sides") md.sides = Math.round(v);
  if (f === "depth" || f === "bevel") md[f] = r3(v);
  if (["curve", "flat", "double"].includes(f)) { if (v) md[f] = true; else delete md[f]; }
  if (!done) { if (ed.kind !== "poly") live(md); return; }
  commitMesh(md, `${f} of the mesh`);
}
function editKey(e) {
  if (e.key === "Escape") return esel.size ? select(null, false) : toggleEdit(false);
  if (!ed?.P) return;
  if (e.ctrlKey || e.metaKey) { if (e.key === "d") e.preventDefault(); return; }
  const k = e.key.toLowerCase();
  if (["1", "2", "3", "4"].includes(e.key)) return setEmode(["point", "edge", "face", "sculpt"][Number(e.key) - 1]);
  if (k === "f") return frame();
  const op = { e: "extrude", i: "inset", m: "merge", a: "all", x: "delete", delete: "delete", backspace: "delete" }[k];
  if (op) return editOp(op);
  if (pivot && ["w", "r", "s"].includes(k)) setMode({ w: "translate", r: "rotate", s: "scale" }[k]);
}
// the panel while editing
function editPanel(d, part) {
  const md = ed.data, shared = ed.name.startsWith("@"), n = usersOf(d, ed.name);
  const range = (f, label, min, max, step, val) => `<div class="prm"><label>${label}</label><input type="range" data-ef="${f}" min="${min}" max="${max}" step="${step}" value="${val}"><output>${val}</output></div>`;
  const check = (f, label, on, title = "") => `<label class="check" title="${esc(title)}"><input type="checkbox" data-ef="${f}" ${on ? "checked" : ""}> ${label}</label>`;
  const btn = (op, label, title, on = true) => `<button class="btn" data-eop="${op}" title="${esc(title)}" ${on ? "" : "disabled"}>${label}</button>`;
  const head = `<p class="hint"><b>:pencil: Editing the shape</b> of part ${S.sel + 1}: ${KINDS[md.kind]} mesh ${shared ? `<b>${esc(md.label || ed.name)}</b> (shared: every asset with it changes)` : `<code>${esc(ed.name)}</code>`}${n > 1 ? ` · ${n} parts here are it` : ""}.</p>`;
  const looks = `${check("flat", "Faceted (no smoothing)", md.flat, "Every face flat, like cut gems: a low-poly look")}${check("double", "Both sides show", md.double, "For open shapes (a vase's inside, a leaf)")}`;
  let body;
  if (md.kind !== "poly") {
    body = `<p class="hint">Draw its outline in the panel on the right: drag a point; click the line to add one; double-click a point: a corner (with Smooth curve); right-click: delete it. <kbd>Shift</kbd>: no snapping.</p>
      ${md.kind === "lathe" ? range("sides", "Sides", 3, 48, 1, md.sides || 24) : range("depth", "Thickness (m)", 0.002, 0.3, 0.001, md.depth ?? 0.04) + range("bevel", "Round edge (m)", 0, 0.03, 0.001, md.bevel || 0)}
      ${check("curve", "Smooth curve through the points", md.curve)}${looks}
      <div class="row">${btn("bake", ":hammer: Bake into points and faces", "To sculpt it or model it further. Its outline can't be edited afterwards (Ctrl Z can).")}${btn("done", ":check: Done <kbd>Tab</kbd>", "")}</div>`;
  } else {
    const modes = [["point", ":dot: Points", 1], ["edge", "─ Edges", 2], ["face", ":square: Faces", 3], ["sculpt", ":paintbrush: Sculpt", 4]];
    const sel = esel.size ? `${esel.size} ${{ point: "point", edge: "edge", face: "face" }[S.emode]}${esel.size > 1 ? "s" : ""} selected` : "nothing selected";
    body = `<div class="seg">${modes.map(([m, t, k]) => `<button data-emode="${m}" class="${S.emode === m ? "on" : ""}" title="key ${k}">${t}</button>`).join("")}</div>
      ${S.emode === "sculpt"
        ? `<div class="seg">${[["pull", ":arrow-up: Pull"], ["push", ":arrow-down: Push"], ["smooth", ":audio-waveform: Smooth"], ["grab", ":hand-grab: Grab"]].map(([b, t]) => `<button data-brush="${b}" class="${S.brush === b ? "on" : ""}">${t}</button>`).join("")}</div>
          ${range("radius", "Brush size (m)", 0.005, 0.3, 0.005, S.radius)}${range("strength", "Strength", 0.05, 1, 0.05, S.strength)}
          <p class="hint">Drag on the mesh to sculpt (off the mesh: turn the view). Few points? <b>Subdivide</b> or <b>Smooth all</b> first: the brush moves points.</p>`
        : `<p class="hint">${ed.P.v.length} points, ${ed.P.f.length} faces · ${sel}. Click to select (<kbd>Shift</kbd>: more, <kbd>Ctrl</kbd>-drag: a box); then drag the arrows: <kbd>W</kbd> move, <kbd>R</kbd> turn, <kbd>S</kbd> size. <kbd>F</kbd>: look at it.</p>`}
      <div class="row">
        ${btn("extrude", "⇡ Extrude <kbd>E</kbd>", "Pull the selected faces out (new sides round them)", S.emode === "face" && esel.size)}
        ${btn("inset", "⧈ Inset <kbd>I</kbd>", "A smaller face inside each selected one", S.emode === "face" && esel.size)}
        ${btn("merge", "⊕ Merge <kbd>M</kbd>", "The selected points become one", S.emode !== "face" && S.emode !== "sculpt" && esel.size)}
        ${btn("delete", ":trash: Delete <kbd>X</kbd>", "The selected faces (points, edges: the faces they're in)", S.emode !== "sculpt" && esel.size)}
        ${btn("subdivide", ":scissors: Subdivide", "Cut the selected faces (or all) into four")}
        ${btn("smooth", ":egg: Smooth all", "Subdivide and round it all off (a cube becomes a pebble)")}
        ${btn("flip", ":arrow-right-left: Flip", "Turn the selected faces (or all) inside out: for faces you only see from behind")}
        ${btn("all", ":square-dashed: All <kbd>A</kbd>", "Select all / nothing", S.emode !== "sculpt")}
      </div>
      ${check("sym", ":move-horizontal: Symmetry: left = right", S.sym, "What you do on one side happens mirrored on the other (x = 0 is the middle)")}${check("xray", ":eye: X-ray (see and select through it)", S.xray)}${looks}
      <div class="row">${btn("done", ":check: Done <kbd>Tab</kbd>", "")}</div>`;
  }
  $("#partBox").innerHTML = `<div class="card editing">${head}${body}</div>`;
}

// the outline editor (turned and cut-out meshes), over the 3D view
let outline = null, outlineKind = null;
function showOutline(md) {
  $("#shapeEd").hidden = false;
  $("#shapeEdTitle").textContent = md.kind === "lathe" ? ":spline: Its outline: spun round the dashed line" : ":heart: Its outline, seen from the front";
  if (!outline || outlineKind !== md.kind) {
    const old = $("#shapeEd canvas"), c = old.cloneNode();
    old.replaceWith(c);
    outlineKind = md.kind;
    outline = createOutline(c, {
      points: md.points, closed: md.kind === "extrude", axis: md.kind === "lathe", curve: !!md.curve,
      onChange: (pts, done) => {
        if (!ed || ed.kind === "poly") return;
        const next = { ...ed.data, points: pts.map((p) => p.map((v, k) => (k < 2 ? r3(v) : v))) };
        if (done) commitMesh(next, "its outline"); else live(next);
      },
    });
  } else outline.set(md.points, !!md.curve);
}
const hideOutline = () => { $("#shapeEd").hidden = true; };

await load();
// for automated tests of this page (dev only)
window.__dev = {
  get meshes() { return meshes; }, get mover() { return mover; }, data, pick, commitPart, partOp, setPart, doUndo, camera, get S() { return S; },
  get ed() { return ed; }, get esel() { return esel; }, set esel(s) { esel = s; }, toggleEdit, editOp, setEmode, select, attachPivot, get pivot() { return pivot; }, movePoints, commitPoly, ME, P: () => P,
};
