<script setup>
// :earth: World: a world file (engine/scene/worldfile.js) on screen as an app has it, its base scene with the others loaded
// in. Scenes, island slots and camera views are all picked the same way, like a spot: click it in the view or in the
// list, drag the arrows, R turns it, W moves it again; or type its numbers. Link spots, try an island in a slot, look
// through a camera view, and send someone on a walk to see the paths really join. Saved into the file as you go.
// Editing what's inside a scene is still :clapperboard: Scenes: this page says where the scenes go and how they join. Esc closes it.
// :clapperboard: Story: what happens in the world, when: boxes and arrows (ScriptGraph.vue) whose :script: boxes play the scripts (:puzzle:
// Scripts), one after the other; a script that can end more than one way has a way out for each. Saved into the
// world file ("story") as you go (Ctrl Z / Ctrl Y undo and redo it). :play: Play: the story, in the world above it.
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from "vue";
import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { state, clone, status } from "../store.js";
import * as api from "../api.js";
import { cameraShape } from "../cameramark.js";
import { open, applyWorld, validateWorld, worldFiles, playStory, seededRandom } from "@engine/api/index.js";
import { SCRIPT_NODES, endingsOf } from "@engine/index.js";
import { ROAD_KINDS } from "@engine/scene/data.js";
import * as S from "../script.js";
import ScriptGraph from "./ScriptGraph.vue";
import { badgeText } from "@engine/core/badge.js";

const WALKER = "walker", ROUND = (n) => Math.round(n * 1000) / 1000;
const box = ref(null);
const worlds = ref([]), file = ref(null), def = ref(null), error = ref("");
const picked = ref(null);        // { kind: "scene" | "slot" | "camera" | "look", name }
const preview = reactive({});    // slot → the scene file tried in it (not saved)
const problems = ref([]);        // the links that didn't work
const points = ref([]);          // every spot and point of the paths, to link and walk between
// What's drawn over the world, each on or off (the bar over the view; remembered on this computer)
const SHOWN = [{ id: "paths", icon: "route", label: "Paths" }, { id: "cameras", icon: "camera", label: "Cameras" }, { id: "slots", icon: "circle", label: "Island slots" }];
const shown = reactive({ paths: true, cameras: true, slots: true, ...(() => { try { return JSON.parse(localStorage.getItem("world-shown")) || {}; } catch { return {}; } })() });
const showPaths = computed(() => shown.paths), follow = ref(false);
const addFile = ref(""), linkA = ref(""), linkB = ref(""), walkFrom = ref(""), walkTo = ref("");
const walk = ref(null);          // { good, text }
let world = null, gizmo = null, lines = null, epoch = 0;
const markers = new Map();       // "slot:name", "camera:name", "look:name" → what the arrows move
const aims = new Map();          // a camera view's name → its camera, its dot and the line between them
const mode = ref("translate");   // the arrows, or (R) the ring that turns it
const looking = ref(null);       // the camera view we're looking through
const sceneViews = ref([]);      // the scenes' own cameras ("gym:front"), edited in :clapperboard: Scenes
const tab = ref("layout");       // "layout" (where the scenes go, how they join) | "story" (what happens, when)
const storyNames = ref({});      // what the story's boxes suggest: the world's lamps, things, camera views

const spare = computed(() => {
  const taken = new Set([def.value?.base, ...(def.value?.scenes || []).map((s) => s.file)]);
  return state.scenes.filter((s) => !taken.has(s.file));
});
const trouble = (l) => problems.value.find((p) => p.link.a === l.a && p.link.b === l.b)?.message;
const listOf = (kind) => (kind === "scene" ? def.value?.scenes : kind === "slot" ? def.value?.slots : def.value?.cameraSpots);
const entry = (p) => listOf(p?.kind)?.find((x) => x.name === p?.name);
const isOn = (kind, name) => picked.value?.name === name && (picked.value.kind === kind || (kind === "camera" && picked.value.kind === "look"));
const uniqueIn = (list, base) => { let name = base; for (let i = 2; list.some((x) => x.name === name); i++) name = `${base}${i}`; return name; };

// ── Building it ──
async function build() {
  const mine = ++epoch, cam = world && { position: world.three.camera.position.clone(), zoom: world.three.camera.zoom, target: world.three.controls.target.clone() };
  error.value = "";
  try {
    const wrong = validateWorld(def.value);
    if (wrong.length) throw new Error(wrong.map((p) => `${p.path}: ${p.message}`).join("\n"));
    const files = Object.fromEntries(await Promise.all(worldFiles(def.value).map(async (f) => [f, await api.readFile(f)])));
    if (mine !== epoch) return;
    takeDown();
    const w = await open(box.value, clone(files[def.value.base]), { time: "12:00" });
    if (mine !== epoch) return w.dispose();
    world = w;
    window.world = w;   // (in the browser's console too)
    w.three.controls.minZoom = 0.1;
    if (cam) {
      w.three.camera.position.copy(cam.position);
      w.three.camera.zoom = cam.zoom;
      w.three.camera.updateProjectionMatrix();
      w.three.controls.target.copy(cam.target);
    }
    problems.value = applyWorld(w, def.value, files);
    for (const slot of def.value.slots || []) await fillSlot(slot);
    if (mine !== epoch) return;
    for (const c of def.value.cameraSpots || []) cameraMarker(c);
    for (const r of def.value.roads || []) roadMarkers(r);
    drawDraft();
    makeGizmo();
    listenForPicks();
    drawPaths();
    if (!cam) frameAll();
    // looking through a view: still through it (the camera stays where it is)
    if (looking.value && !w.camera.spots.includes(looking.value)) looking.value = null;
    showLooking();
    listPoints();
    sceneViews.value = w.camera.spots.filter((n) => n.includes(":"));
    const n = w.names();
    storyNames.value = { lamp: n.lamps, thing: n.things, camera: w.camera.spots, where: points.value, who: (state.config?.cast || []).map((c) => c.id), door: w.doors?.() || [] };
    pick(picked.value);
  } catch (e) { error.value = e.message; }
}
function takeDown() {
  gizmo?.detach(); gizmo?.dispose(); gizmo = null;
  lines = null;
  markers.clear();
  aims.clear();
  world?.dispose(); world = null;
  box.value?.replaceChildren();
}
// A slot: a ring on the ground where it is, with its road, and the scene being tried there with someone in it.
async function fillSlot(slot) {
  const [x, z, y = 0] = slot.at;
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.45, 48), new THREE.MeshBasicMaterial({ color: "#24459A", side: THREE.DoubleSide, transparent: true, opacity: 0.6 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, y + 0.03, z);
  ring.userData.pick = { kind: "slot", name: slot.name };
  world.root.add(ring);
  markers.set(`slot:${slot.name}`, ring);
  ring.visible = shown.slots;
  try { world.link(slot.from, slot.dock, { road: true }); }
  catch (e) { problems.value.push({ link: { a: slot.from, b: slot.dock }, message: e.message }); }
  if (!preview[slot.name]) return;
  const loaded = world.load(slot.name, await api.readFile(preview[slot.name]), { at: slot.at, turn: slot.turn || 0 });
  loaded.enact((state.config?.cast || []).slice(0, 1).map((c) => ({ kind: c.id, look: c.look })));
}
// A camera view in the view: a little camera aimed at where it looks (cameramark.js), and the dot it looks at. A
// perspective view's camera stands where it stands. An iso view has no place of its own, so it's drawn back along the way
// it looks; its dot is what moves it.
const SEEN = 3, STANDS_OFF = 6;
function cameraMarker(c) {
  const iso = !perspective(c), picks = (o, pick) => { o.userData.pick = pick; };
  const body = cameraShape({ fov: c.fov ?? 40, projection: iso ? "iso" : "perspective", color: iso ? "#B5641A" : "#24459A", size: SEEN });
  for (const m of body.userData.solids) picks(m, { kind: "camera", name: c.name });
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshBasicMaterial({ color: "#F0A81E", depthTest: false, transparent: true }));
  dot.renderOrder = 21;
  dot.position.set(...c.look);
  picks(dot, iso ? { kind: "camera", name: c.name } : { kind: "look", name: c.name });
  const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#F0A81E", depthTest: false, transparent: true }));
  line.renderOrder = 20;
  world.root.add(body, dot, line);
  aims.set(c.name, { c, body, dot, line, iso });
  if (iso) { dot.rotation.y = ((c.turn || 0) * Math.PI) / 180; markers.set(`camera:${c.name}`, dot); }
  else { body.position.set(...c.at); markers.set(`camera:${c.name}`, body); markers.set(`look:${c.name}`, dot); }
  aim(c.name);
}
// :road: A road's points: a dot each (green: where it starts), moved with the arrows; the road being drawn: a red line
const ROAD_DOT = new THREE.SphereGeometry(0.28, 14, 10);
function roadMarkers(r) {
  r.points.forEach((pt, k) => {
    const dot = new THREE.Mesh(ROAD_DOT, new THREE.MeshBasicMaterial({ color: k === 0 ? "#2D9A5F" : "#24459A", depthTest: false, transparent: true }));
    dot.renderOrder = 21;
    dot.position.set(pt[0], (pt[2] ?? 0) + 0.15, pt[1]);
    dot.userData.pick = { kind: "roadPoint", name: `${r.name}/${k}` };
    dot.visible = shown.paths;
    world.root.add(dot);
    markers.set(`roadPoint:${r.name}/${k}`, dot);
  });
}
const drawing = ref(null);   // the road being drawn: its points so far ([x, z, y]), or null
let draftLine = null;
function drawDraft() {
  if (draftLine) { world?.root.remove(draftLine); draftLine.geometry.dispose(); draftLine = null; }
  if (!world || !drawing.value?.length) return;
  draftLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(drawing.value.map(([x, z, y]) => new THREE.Vector3(x, y + 0.2, z))), new THREE.LineBasicMaterial({ color: "#D33A2C", depthTest: false }));
  draftLine.renderOrder = 22;
  world.root.add(draftLine);
}
const roadKindOf = (r) => ROAD_KINDS[r.kind] || ROAD_KINDS.walkway;
function startRoad() { drawing.value = []; picked.value = null; gizmo?.detach(); status("Click where the road starts, then the next points: Enter (or ✓ Done) finishes it"); }
function finishRoad() {
  const pts = drawing.value;
  drawing.value = null;
  drawDraft();
  if (!pts || pts.length < 2) return;
  const name = uniqueIn(def.value.roads, "road");
  def.value.roads.push({ name, kind: newRoadKind.value, points: pts });
  save();
}
const newRoadKind = ref("walkway");
function setRoad(r, key, value) { if (value === "" || value == null) delete r[key]; else r[key] = value; if (key === "width") delete r.widths; save(); }
function removeRoad(name) { def.value.roads = def.value.roads.filter((r) => r.name !== name); if (picked.value?.name?.startsWith(`${name}/`)) picked.value = null; save(); }
// Where a view's camera stands and points, from where its handles are now (while dragging too).
function aim(name) {
  const m = aims.get(name);
  if (!m) return;
  if (m.iso) {
    const turn = (m.dot.rotation.y * 180) / Math.PI, d = world.camera.directionOf({ turn, tilt: m.c.tilt ?? 55 });
    m.body.position.copy(m.dot.position).add(new THREE.Vector3(...d).multiplyScalar(STANDS_OFF));
  }
  m.body.lookAt(world.root.localToWorld(m.dot.position.clone()));
  m.line.geometry.setFromPoints([m.body.position, m.dot.position]);
}
// A click in the view picks what's under it: a marker first, then a scene.
function listenForPicks() {
  const el = world.three.renderer.domElement, ray = new THREE.Raycaster();
  let down = null;
  el.addEventListener("pointerdown", (e) => { down = gizmo?.axis ? null : { x: e.clientX, y: e.clientY }; }, true);
  el.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
    const r = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), world.three.camera);
    if (drawing.value) {
      // (on what one walks on: a room's floor, a landing, the ground, another road; not the furniture. Else at the height of
      // the point before, or 0)
      const walked = (o) => { for (let x = o; x; x = x.parent) if (x.name?.startsWith("floor:") || ["slab", "ground", "road"].some((k) => x.userData[k] !== undefined)) return true; return false; };
      const solid = ray.intersectObjects(world.root.children.filter((o) => !o.userData.pick && o !== draftLine && o !== lines), true).find((h) => h.object.isMesh && h.object.visible && walked(h.object));
      const y0 = (drawing.value.at(-1)?.[2] ?? 0) + world.root.getWorldPosition(new THREE.Vector3()).y;
      const p = solid ? world.root.worldToLocal(solid.point.clone()) : ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y0), new THREE.Vector3());
      if (!p) return;
      if (!solid) world.root.worldToLocal(p);
      const pt = [ROUND(p.x), ROUND(p.z), ROUND(p.y)], last = drawing.value.at(-1);
      if (last && drawing.value.length >= 2 && Math.hypot(last[0] - pt[0], last[1] - pt[1]) < 0.4) return finishRoad();   // (the last one again: done)
      drawing.value = [...drawing.value, pt];
      return drawDraft();
    }
    // (the cameras' solid parts and dots, the slots' rings; never the lines, which a ray hits from far away)
    const hit = ray.intersectObjects([...markers.values(), ...[...aims.values()].flatMap((m) => [m.body, m.dot])], true).find((h) => h.object.isMesh && h.object.userData.pick && h.object.visible && h.object.parent?.visible !== false);
    if (hit) return pick(hit.object.userData.pick);
    const roots = (def.value.scenes || []).map((s) => world.scene(s.name)?.scene.root).filter(Boolean);
    const inScene = ray.intersectObjects(roots, true)[0];
    if (!inScene) return;
    for (let o = inScene.object; o; o = o.parent) {
      const s = def.value.scenes.find((x) => world.scene(x.name)?.scene.root === o);
      if (s) return pick({ kind: "scene", name: s.name });
    }
  });
}

// The whole world in the view: all the walking points, and the slots.
function frameAll(w = world) {
  const { camera } = w.three;
  const all = [...Object.values(w.paths().nodes), ...(def.value.slots || []).map((s) => s.at)];
  if (!all.length) return;
  const xs = all.map((p) => p[0]), zs = all.map((p) => p[1]);
  const x0 = Math.min(...xs) - 4, x1 = Math.max(...xs) + 4, z0 = Math.min(...zs) - 4, z1 = Math.max(...zs) + 4;
  // (seen from the corner, a world this wide and this deep is about this big across)
  const across = ((x1 - x0) + (z1 - z0)) * Math.SQRT1_2;
  const zoom = Math.min((camera.right - camera.left) / across, (camera.top - camera.bottom) / (across * 0.75));
  w.camera.focus([(x0 + x1) / 2, (z0 + z1) / 2], { zoom, over: 0 });
  w.camera.turn(-35, { over: 0 });   // (from the side: iso views look the usual way round, and from behind you can't see where they point)
}
// The paths on top of it all: green inside a scene, blue where a link joins two.
function drawPaths() {
  lines?.parent?.remove(lines);
  lines = null;
  if (!showPaths.value || !world) return;
  const { nodes, edges } = world.paths(), at = [], colors = [], link = new THREE.Color("#3D6FE0"), own = new THREE.Color("#2D9A5F");
  const sceneOf = (n) => (n.includes(":") ? n.slice(0, n.indexOf(":")) : "");
  for (const [a, b] of edges) {
    const p = nodes[a], q = nodes[b];
    if (!p || !q) continue;
    at.push(p[0], (p[2] ?? 0) + 0.12, p[1], q[0], (q[2] ?? 0) + 0.12, q[1]);
    const c = sceneOf(a) !== sceneOf(b) ? link : own;
    colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
  lines.renderOrder = 20;
  world.root.add(lines);
}
function listPoints() {
  const inScenes = world.names().scenes.flatMap((n) => Object.keys(world.scene(n).spots).map((s) => `${n}:${s}`));
  points.value = [...new Set([...world.names().spots, ...inScenes, ...Object.keys(world.paths().nodes)])].sort((a, b) => a.localeCompare(b));
}

// ── Moving things: the arrows ──
function makeGizmo() {
  const { camera, renderer, controls, stage } = world.three;
  gizmo = new TransformControls(camera, renderer.domElement);
  gizmo.setTranslationSnap(0.05);
  stage.scene.add(gizmo.getHelper());
  gizmo.addEventListener("dragging-changed", (e) => {
    controls.enabled = !e.value;
    if (!e.value) moved();
  });
  gizmo.addEventListener("objectChange", () => { if (picked.value) aim(picked.value.name); });
}
const targetOf = (p) => (p?.kind === "scene" ? world?.scene(p.name)?.scene.root ?? null : p ? markers.get(`${p.kind}:${p.name}`) ?? null : null);
// (a slot's ring and where a camera stands or looks only move; a scene and a turnable view turn too)
const perspective = (c) => (c?.projection ?? (c?.at ? "perspective" : "iso")) === "perspective";
const turns = (p) => p?.kind === "scene" || (p?.kind === "camera" && !perspective(entry(p)));
function pick(p) {
  if (p?.kind === "look") picked.value = p && def.value.cameraSpots.some((c) => c.name === p.name) ? p : null;
  else picked.value = p && (entry(p) || (p.kind === "roadPoint" && markers.has(`roadPoint:${p.name}`))) ? p : null;
  setMode(turns(picked.value) ? mode.value : "translate");
  const o = targetOf(picked.value);
  if (o) gizmo?.attach(o); else gizmo?.detach();
  arrowsShown();
}
function setMode(m) {
  mode.value = m;
  gizmo?.setMode(m);
  if (gizmo) { gizmo.showX = gizmo.showZ = m === "translate"; gizmo.showY = true; }
}
function moved() {
  const p = picked.value, o = targetOf(p);
  if (!p || !o) return;
  const e = p.kind === "look" ? def.value.cameraSpots.find((c) => c.name === p.name) : entry(p), { x, y, z } = o.position;
  if (p.kind === "roadPoint") {   // (:road: a road's point: where it is now, a little under its dot)
    const [name, k] = p.name.split("/"), r = def.value.roads.find((x) => x.name === name);
    if (r) r.points[Number(k)] = [ROUND(x), ROUND(z), ROUND(y - 0.15)];
    return save();
  }
  if (mode.value === "rotate" && turns(p)) e.turn = ROUND((o.rotation.y * 180) / Math.PI);
  else if (p.kind === "scene") e.at = [ROUND(x), ROUND(z), ROUND(y)];
  else if (p.kind === "slot") e.at = [ROUND(x), ROUND(z), ROUND(y - 0.03)];
  else if (p.kind === "look" || !e.at) e.look = [ROUND(x), ROUND(y), ROUND(z)];
  else e.at = [ROUND(x), ROUND(y), ROUND(z)];
  if (p.kind === "camera" || p.kind === "look") saveCameras(); else save();
}
function keys(e) {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (tab.value === "story") {   // (the story's undo and redo)
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && k === "z" && !e.shiftKey) { e.preventDefault(); stepStory(storyUndo, storyRedo); }
    else if (mod && (k === "y" || (k === "z" && e.shiftKey))) { e.preventDefault(); stepStory(storyRedo, storyUndo); }
    return;
  }
  if (e.key === "Enter" && drawing.value) { e.preventDefault(); return finishRoad(); }
  if (e.key === "Escape" && drawing.value) { drawing.value = null; return drawDraft(); }
  if (e.key === "r" || e.key === "R") { if (turns(picked.value)) setMode("rotate"); }
  else if (e.key === "w" || e.key === "W") setMode("translate");
}

// ── Saving: into the file, then built again ──
async function saveFile() {
  const { scenes, links, slots, cameraSpots, roads, driveOn } = def.value;
  try {
    await api.save(file.value, clone({ scenes, links, slots, cameraSpots, roads, driveOn: driveOn ?? null }));
    status("Saved");
    return true;
  } catch (e) { error.value = e.message; return false; }
}
async function save() { if (await saveFile()) build(); }
// A camera view changed: into the file, and only the cameras drawn again (nothing else moves, the view stays)
async function saveCameras() {
  if (!world) return;
  for (const m of aims.values()) world.root.remove(m.body, m.dot, m.line);
  aims.clear();
  for (const k of [...markers.keys()]) if (/^(camera|look):/.test(k)) markers.delete(k);
  for (const c of def.value.cameraSpots) cameraMarker(c);
  world.camera.setSpots(def.value.cameraSpots);
  storyNames.value = { ...storyNames.value, camera: world.camera.spots };
  if (looking.value && !world.camera.spots.includes(looking.value)) looking.value = null;
  pick(picked.value);
  showLooking();
  await saveFile();
}
function setNumber(x, i, value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return;
  if (i === 3) x.turn = v;
  else { x.at = [x.at[0], x.at[1], x.at[2] ?? 0]; x.at[i] = v; }
  save();
}
// a name, renamed: what uses it follows
function rename(kind, x, value) {
  const name = value.trim();
  if (!/^[\w-]+$/.test(name) || listOf(kind).some((o) => o !== x && o.name === name)) { error.value = `${value}: letters, numbers, _ and -, and not one that's there`; return; }
  const wasPicked = picked.value?.name === x.name;
  if (kind === "camera") for (const s of def.value.slots) if (s.camera === x.name) s.camera = name;
  if (kind === "camera" && looking.value === x.name) looking.value = name;
  if (kind === "slot" && preview[x.name]) { preview[name] = preview[x.name]; delete preview[x.name]; }
  x.name = name;
  if (wasPicked) picked.value = { ...picked.value, name };
  if (kind === "camera") saveCameras(); else save();
}
// ── Island slots ──
function addSlot() {
  const list = def.value.slots, last = list.at(-1);
  const name = uniqueIn(list, "island");
  list.push({ name, at: last ? [last.at[0], last.at[1] + 7, last.at[2] ?? 0] : [0, 0, 0], from: last?.from || points.value[0] || "", dock: last?.dock || points.value[0] || "" });
  picked.value = { kind: "slot", name };
  save();
}
function removeSlot(name) {
  def.value.slots = def.value.slots.filter((s) => s.name !== name);
  delete preview[name];
  if (picked.value?.name === name) picked.value = null;
  save();
}
const setSlot = (s, key, value) => { if (value) s[key] = value; else delete s[key]; save(); };
// ── Camera views ──
const round3 = (v) => v.map(ROUND);
const asView = (h) => ({ projection: "iso", look: round3(h.look), zoom: ROUND(h.zoom), turn: ROUND(h.turn), tilt: ROUND(h.tilt) });
function addCamera() {
  const name = uniqueIn(def.value.cameraSpots, "view");
  def.value.cameraSpots.push({ name, ...asView(world.camera.here()) });
  picked.value = { kind: "camera", name };
  saveCameras();
}
function removeCamera(name) {
  def.value.cameraSpots = def.value.cameraSpots.filter((c) => c.name !== name);
  for (const s of def.value.slots) if (s.camera === name) delete s.camera;
  if (picked.value?.name === name) picked.value = null;
  if (looking.value === name) looking.value = null;
  saveCameras();
}
function useThisView(c) {
  delete c.at; delete c.fov;
  Object.assign(c, asView(world.camera.here()));
  saveCameras();
}
// iso: the flat view, people can still turn it. perspective: a fixed view, from a place, through a lens.
function setProjection(c, projection) {
  c.projection = projection;
  if (projection === "perspective") { c.at = [c.look[0], c.look[1] + 1, c.look[2] + 12]; c.fov = 40; delete c.turn; delete c.tilt; }
  else { delete c.at; delete c.fov; c.turn = 0; c.tilt = 55; }
  saveCameras();
}
function setCam(c, key, i, value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return;
  if (i == null) c[key] = v; else c[key][i] = v;
  saveCameras();
}
// :eye: Through a camera view, like a camera in Blender: on and off, and back to where you were. Its own camera and dot
// are hidden meanwhile (you're in it); its numbers can change and the view goes with them.
let before = null;   // the view you had before looking through one
function lookThrough(name) {
  if (looking.value === name) return stopLooking();
  if (!looking.value) before = world.camera.here();
  looking.value = name;
  showLooking();
}
function stopLooking() {
  looking.value = null;
  showLooking();
  if (before) world.camera.goTo(undefined, { view: before, over: 0 });
  before = null;
}
function toggleShown(id) {
  shown[id] = !shown[id];
  try { localStorage.setItem("world-shown", JSON.stringify(shown)); } catch {}
  drawPaths();
  for (const [k, o] of markers) if (k.startsWith("slot:")) o.visible = shown.slots;
  for (const [k, o] of markers) if (k.startsWith("roadPoint:")) o.visible = shown.paths;
  showLooking();
}
// the arrows: on what's picked, if it's shown (not the camera you're looking through, nor a hidden one)
function arrowsShown() {
  if (!gizmo) return;
  gizmo.getHelper().visible = !!gizmo.object?.visible;   // (a hidden one: no arrows either)
}
function showLooking() {
  if (!world) return;
  for (const [name, m] of aims) for (const o of [m.body, m.dot, m.line]) o.visible = shown.cameras && name !== looking.value;
  arrowsShown();
  if (looking.value) world.camera.goTo(looking.value, { over: 0 });
}
function addScene() {
  if (!addFile.value) return;
  const base = addFile.value.split("/").pop().replace(".json", "").replace(/[^\w-]/g, "");
  let name = base;
  for (let i = 2; def.value.scenes.some((s) => s.name === name); i++) name = `${base}${i}`;
  def.value.scenes.push({ name, file: addFile.value, at: [0, 0, 0], turn: 0 });
  picked.value = { kind: "scene", name };
  addFile.value = "";
  save();
}
function removeScene(name) {
  const gone = `${name}:`;
  def.value.scenes = def.value.scenes.filter((s) => s.name !== name);
  def.value.links = def.value.links.filter((l) => !l.a.startsWith(gone) && !l.b.startsWith(gone));
  if (picked.value?.name === name) picked.value = null;
  save();
}
function addLink() {
  if (!linkA.value || !linkB.value || linkA.value === linkB.value) return;
  def.value.links.push({ a: linkA.value, b: linkB.value, road: false });
  save();
}
function removeLink(i) { def.value.links.splice(i, 1); save(); }
const tryIn = (slot, scene) => { preview[slot] = scene; build(); };

// ── :clapperboard: The story: boxes and arrows, saved into the world file as they change (not built again: it's the same world) ──
const storyUndo = [], storyRedo = [];
const story = computed(() => def.value?.story || null);
// (one save at a time, and the newest: a quick run of changes is one save after the one going now)
let saving = null, again = null;
function saveStory(what) {
  again = what;
  if (saving) return saving;
  saving = (async () => {
    while (again) {
      const now = again;
      again = null;
      try { await api.save(file.value, { story: def.value.story?.nodes?.length ? clone(def.value.story) : null }); status(`Saved · ${now}`); }
      catch (e) { error.value = e.message; }
    }
  })().finally(() => { saving = null; });
  return saving;
}
const storyEditor = S.makeEditor({
  get: () => (def.value.story ??= { nodes: [], links: [] }),
  change(what, fn) {
    const s = (def.value.story ??= { nodes: [], links: [] }), before = JSON.stringify(s);
    fn(s);
    if (JSON.stringify(s) === before) return;
    storyUndo.push(before); storyRedo.length = 0;
    if (storyUndo.length > 100) storyUndo.shift();
    saveStory(what);
  },
});
function stepStory(from, to) {
  const prev = from.pop();
  if (prev === undefined) return;
  to.push(JSON.stringify(def.value.story || { nodes: [], links: [] }));
  def.value.story = JSON.parse(prev);
  saveStory("undone");
}
// how each :script: script can end, as the scripts are now (a script changed since: its box's ways out follow)
async function freshEnds() {
  const s = def.value?.story;
  if (!s?.nodes) return;
  let changed = false;
  for (const n of s.nodes) {
    if (n.type !== "script" || !n.script?.endsWith(".json")) continue;
    const ends = endingsOf(await api.readFile(n.script).catch(() => null)), want = ends.length > 1 ? ends : undefined;
    if (JSON.stringify(want) !== JSON.stringify(n.ends)) { if (want) n.ends = want; else delete n.ends; changed = true; }
  }
  if (changed) saveStory("the scripts' endings, as they are now");
}
watch(tab, (t) => {
  if (t === "story") freshEnds(); else stopStory();
  setTimeout(() => { if (world && !looking.value) frameAll(); }, 60);   // (the view is another size now: all of it in it again)
});
// an empty story: the first script, then the end
function storyExample({ next, ed }) {
  let id = next("start");
  const first = state.scripts[0];
  id = next("script", id);
  if (first) ed.setField(id, "script", first.file);
  next("end", id);
}
// :play: the story, in the world above it (its boxes light up as they go; the scripts' boxes say what they do, on the right)
const playing = ref(false), live = ref(new Set()), storyLog = ref([]);
let run = null, plays = 0;
const tell = (text, kind = "") => { storyLog.value = [...storyLog.value, { text, kind }].slice(-120); };
async function playIt() {
  if (playing.value) await stopStory();
  if (!world) return;
  const mine = ++plays;
  playing.value = true;
  storyLog.value = [];
  tell(`:play: ${def.value.label || def.value.id}`, "run");
  run = playStory(world, clone(def.value), {
    scripts: S.editorScript,
    onStep: ({ node, state: st, error }) => {
      if (mine !== plays) return;
      const on = new Set(live.value);
      if (st === "start") on.add(node.id); else on.delete(node.id);
      live.value = on;
      if (st === "error") tell(`:x: ${node.id}: ${error.message}`, "bad");
      else if (st === "start" && node.type === "script") tell(`:script: ${state.scripts.find((x) => x.file === node.script)?.label || node.script}`, "head");
      else if (st === "start" && SCRIPT_NODES[node.type]?.group !== "when") tell(`:${SCRIPT_NODES[node.type]?.icon || "dot"}: ${node.id}`);
    },
    onInner: ({ node, state: st, error }) => {
      if (mine !== plays) return;
      if (st === "error") tell(`:x: ${node.id}: ${error.message}`, "bad inner");
      else if (st === "start" && SCRIPT_NODES[node.type]?.group !== "when") tell(`:${SCRIPT_NODES[node.type]?.icon || "dot"}: ${node.id}${node.type === "say" ? `: ${node.who}: “${node.text ?? ""}”` : ""}`, "inner");
    },
  });
  const how = await run.done;
  if (mine === plays && how !== "stopped") { tell(`:flag: The story ended: ${how}`, "good"); playing.value = false; live.value = new Set(); run = null; }
}
// :square: stopped: the world as it was (everyone who came in, out again)
async function stopStory() {
  if (!playing.value && !run) return;
  plays++;
  run?.stop(); run = null;
  playing.value = false;
  live.value = new Set();
  await build();
}

// ── :circle-dot: The story as a video: a world of its own (no handles, no paths drawn), the size asked for, from a camera view
// or all of it; the story plays from the start, recorded until it ends (or for as long as it may: a story with taps
// would wait for them). :dices: by chance rolls from the seed, so the same seed is the same video. → <world>.webm ──
const SIZES = { "1280×720": [1280, 720], "1920×1080": [1920, 1080], "1080×1080 (square)": [1080, 1080], "1080×1920 (portrait)": [1080, 1920] };
const rec = reactive({ open: false, size: "1280×720", view: "", seed: 1, most: 120, busy: false, t: 0, done: "" });
const recBox = ref(null), recScale = ref(1);
let recording = null;
async function recordVideo() {
  const kind = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
  if (!kind) { tell(":x: This browser can't record a video", "bad"); return; }
  await stopStory();
  const [W, H] = SIZES[rec.size];
  Object.assign(rec, { busy: true, t: 0, done: "" });
  await nextTick();
  // (shown over the world, made smaller to fit: what's recorded is the size asked for)
  const room = recBox.value.parentElement.getBoundingClientRect();
  recScale.value = Math.min(1, (room.width - 24) / W, (room.height - 24) / H);
  const el = recBox.value;
  el.style.width = `${W}px`; el.style.height = `${H}px`;
  let w = null, mr = null, run = null;
  recording = { stop: () => { run?.stop(); } };
  try {
    const files = Object.fromEntries(await Promise.all(worldFiles(def.value).map(async (f) => [f, await api.readFile(f)])));
    w = await open(el, clone(files[def.value.base]), { time: "12:00" });
    w.three.renderer.setPixelRatio(1);
    w.three.renderer.setSize(W, H, false);
    applyWorld(w, def.value, files);
    if (rec.view) w.camera.goTo(rec.view, { over: 0 }); else frameAll(w);
    await new Promise((r) => setTimeout(r, 300));   // (a few frames: everything in place before it starts)
    const chunks = [];
    mr = new MediaRecorder(w.three.renderer.domElement.captureStream(30), { mimeType: kind, videoBitsPerSecond: 8e6 });
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise((r) => { mr.onstop = r; });
    mr.start(250);
    storyLog.value = [];
    tell(`:circle-dot: Recording ${def.value.label || def.value.id} · ${rec.size} · :dices: ${rec.seed}`, "run");
    run = playStory(w, clone(def.value), {
      scripts: S.editorScript, random: seededRandom(rec.seed),
      onStep: ({ node, state: st, error }) => { if (st === "error") tell(`:x: ${node.id}: ${error.message}`, "bad"); else if (st === "start" && node.type === "script") tell(`:script: ${state.scripts.find((x) => x.file === node.script)?.label || node.script}`, "head"); },
      onInner: ({ node, state: st, error }) => { if (st === "error") tell(`:x: ${node.id}: ${error.message}`, "bad inner"); },
    });
    const t0 = performance.now(), most = Math.max(1, Number(rec.most) || 120) * 1000;
    const clock = setInterval(() => { rec.t = (performance.now() - t0) / 1000; }, 200);
    const how = await Promise.race([run.done, new Promise((r) => setTimeout(() => r("its longest"), most))]);
    run.stop();
    await new Promise((r) => setTimeout(r, 600));   // (a moment more, after the end)
    clearInterval(clock);
    mr.stop();
    await stopped;
    const name = `${def.value.id || "world"}.webm`, a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(chunks, { type: "video/webm" }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    rec.done = `${name} · ${rec.t.toFixed(1)} s · ended: ${how}`;
    tell(`:clapperboard: ${rec.done}`, "good");
  } catch (e) { tell(`:x: ${e.message}`, "bad"); }
  finally {
    if (mr?.state === "recording") mr.stop();
    w?.dispose();
    el.replaceChildren();
    recording = null;
    rec.busy = false;
  }
}
const cancelVideo = () => recording?.stop();

// ── :footprints: A walk ──
async function goWalk() {
  let way;
  try { way = world.way(walkFrom.value, walkTo.value); } catch (e) { walk.value = { good: false, text: e.message }; return; }
  if (!way) { walk.value = { good: false, text: `No way from ${walkFrom.value} to ${walkTo.value}: the paths don't join.` }; return; }
  walk.value = { good: true, text: `${way.length} points: ${way.join(" arrow-right ")}` };
  const who = world.character(WALKER);
  who.show({ over: 0 });
  who.teleport(walkFrom.value);
  if (follow.value) world.camera.follow(WALKER); else world.camera.stop();
  try { await who.walkTo(walkTo.value, { speed: 3 }); walk.value = { good: true, text: `${walk.value.text}. They got there.` }; }
  catch { /* (a newer walk took over, or the world was built again) */ }
}

// ── Opening ──
async function openWorld(f) {
  file.value = f;
  picked.value = null;
  takeDown();
  const d = await api.readFile(f);
  d.scenes ??= []; d.links ??= []; d.slots ??= []; d.cameraSpots ??= []; d.roads ??= [];
  def.value = d;
  await build();
}
onMounted(async () => {
  addEventListener("keydown", keys);
  try {
    worlds.value = await api.getWorlds();
    if (worlds.value.length) await openWorld(worlds.value[0].file);
    else error.value = `No world file yet. Make one in a scene folder, like scenes/world.json:\n{ "format": 1, "kind": "world", "id": "home", "base": "scenes/house.json", "scenes": [], "links": [] }`;
  } catch (e) { error.value = e.message; }
});
onBeforeUnmount(() => { removeEventListener("keydown", keys); plays++; run?.stop(); recording?.stop(); epoch++; takeDown(); });
const close = () => { state.page = null; };
</script>

<template>
  <section class="worldpage">
    <div class="ptabs">
      <span class="ptab on"><Icon name="earth" /> World <Badge v-if="badgeText(def)" :of="def" /> {{ def?.label || def?.id }}</span>
      <button :class="{ on: tab === 'layout' }" title="Where the scenes go, how they join, the island slots, the camera views" @click="tab = 'layout'"><Icon name="map" /> Layout</button>
      <button :class="{ on: tab === 'story' }" title="What happens, when: the scripts, one after the other" @click="tab = 'story'"><Icon name="clapperboard" /> Story</button>
      <span style="flex: 1" />
      <span v-if="tab === 'layout'" class="note">click something, drag the arrows · R turns it, W moves it · blue lines: links · green: paths</span>
      <template v-else>
        <span class="note"><Icon name="script" /> boxes play the scripts (<Icon name="puzzle" /> Scripts), one after the other · saved into {{ file }}</span>
        <button class="go" :disabled="!story?.nodes?.length" title="The story, in the world above (from the start)" @click="playIt"><Icon name="play" /> {{ playing ? "Again" : "Play" }}</button>
        <button :disabled="!playing" title="Stop it: the world as it was" @click="stopStory"><Icon name="square" /> Stop</button>
        <button :class="{ on: rec.open }" :disabled="!story?.nodes?.length" title="The story as a video (.webm)" @click="rec.open = !rec.open"><Icon name="circle-dot" /> Video</button>
      </template>
      <button class="close" title="Back to the work (Esc)" @click="close"><Icon name="x" /> Close</button>
    </div>
    <div class="body" :class="tab">
      <div class="stagebox">
        <div ref="box" class="stage" />
        <div v-if="def" class="shown"><button v-for="x in SHOWN" :key="x.id" :class="{ on: shown[x.id] }" :title="`${shown[x.id] ? 'Hide' : 'Show'} the ${x.label.toLowerCase()}`" @click="toggleShown(x.id)"><Icon :name="x.icon" /> {{ x.label }}</button></div>
        <pre v-if="error" class="err">{{ error }}</pre>
        <!-- :circle-dot: the video being recorded: a world of its own, the size asked for (shown smaller to fit) -->
        <div v-show="rec.busy" class="recwrap"><div ref="recBox" class="recbox" :style="{ transform: `scale(${recScale})` }" /></div>
      </div>
      <template v-if="def && tab === 'story'">
        <ScriptGraph id="world-story" class="story" :doc="story" :editor="storyEditor" kind="world" :names="storyNames" :live="live" :follow="playing" @example="storyExample" />
        <div class="slog">
          <div v-if="rec.open" class="recform">
            <b><Icon name="circle-dot" /> A video of the story</b>
            <label>Size <select v-model="rec.size" :disabled="rec.busy"><option v-for="(_, k) in SIZES" :key="k">{{ k }}</option></select></label>
            <label>From <select v-model="rec.view" :disabled="rec.busy" title="Where the camera is at the start (the story's boxes move it)">
              <option value="">the whole world</option>
              <option v-for="c in def.cameraSpots" :key="c.name" :value="c.name">{{ c.name }}</option>
              <option v-for="n in sceneViews" :key="n" :value="n">{{ n }}</option>
            </select></label>
            <label title="By chance rolls from it: the same seed, the same video"><Icon name="dices" /> Seed <input v-model.number="rec.seed" type="number" min="1" step="1" :disabled="rec.busy"></label>
            <label title="It stops at the story's end, or after this long (a story with taps would wait for them)">At most <input v-model.number="rec.most" type="number" min="1" max="1800" step="5" :disabled="rec.busy"> s</label>
            <button v-if="!rec.busy" class="btn go" @click="recordVideo"><Icon name="circle-dot" /> Record it</button>
            <button v-else class="btn" @click="cancelVideo"><Icon name="square" /> Stop here ({{ rec.t.toFixed(0) }} s)</button>
            <p v-if="rec.done" class="hint"><Icon name="clapperboard" /> {{ rec.done }}</p>
            <p class="hint">It plays from the start, as it'll be seen (no handles), in real time, and downloads as .webm.</p>
          </div>
          <b>The story</b>
          <p v-if="!storyLog.length" class="hint"><Icon name="play" /> Play: it plays from the start in the world above. The scripts' own boxes say what they do here.</p>
          <div v-for="(l, i) in storyLog" :key="i" :class="l.kind"><Label :text="l.text" :size="12" /></div>
        </div>
      </template>
      <aside v-if="def && tab === 'layout'">
        <div class="block">
          <h2>World</h2>
          <select v-if="worlds.length > 1" :value="file" @change="openWorld($event.target.value)">
            <option v-for="w in worlds" :key="w.file" :value="w.file">{{ badgeText(w) }} {{ w.label || w.id }}</option>
          </select>
          <p class="hint">From {{ def.base }}: its metres are the world's.</p>
        </div>

        <div class="block">
          <h2>Scenes</h2>
          <div v-for="s in def.scenes" :key="s.name" class="item" :class="{ on: isOn('scene', s.name) }">
            <div class="top"><b @click="pick({ kind: 'scene', name: s.name })">{{ s.name }}</b><button class="x" title="Take it out" @click="removeScene(s.name)"><Icon name="x" /></button></div>
            <span class="hint">{{ s.file }}</span>
            <div class="nums">
              <label v-for="(k, i) in ['x', 'z', 'y', 'turn °']" :key="k">{{ k }}<input type="number" step="0.05" :value="i === 3 ? s.turn || 0 : s.at[i] ?? 0" @change="setNumber(s, i, $event.target.value)"></label>
            </div>
          </div>
          <p v-if="!def.scenes.length" class="hint">Only the base scene so far.</p>
          <div class="row">
            <select v-model="addFile"><option value="">Add a scene…</option><option v-for="s in spare" :key="s.file" :value="s.file">{{ badgeText(s) }} {{ s.label }}</option></select>
            <button class="btn" :disabled="!addFile" @click="addScene"><Icon name="plus" /></button>
          </div>
        </div>

        <div class="block">
          <h2>Links</h2>
          <div v-for="(l, i) in def.links" :key="`${l.a}|${l.b}`" class="item" :class="{ bad: trouble(l) }">
            <div class="top"><span>{{ l.a }} <Icon name="arrow-left-right" /> {{ l.b }}</span><button class="x" title="Take it away" @click="removeLink(i)"><Icon name="x" /></button></div>
            <label class="check"><input v-model="l.road" type="checkbox" @change="save"> Lay a road</label>
            <p v-if="trouble(l)" class="bad-text">{{ trouble(l) }}</p>
          </div>
          <p v-if="!def.links.length" class="hint">No links: the scenes aren't joined yet.</p>
          <select v-model="linkA"><option value="">From…</option><option v-for="p in points" :key="p">{{ p }}</option></select>
          <select v-model="linkB"><option value="">To…</option><option v-for="p in points" :key="p">{{ p }}</option></select>
          <button class="btn" :disabled="!linkA || !linkB" @click="addLink"><Icon name="plus" /> Link them</button>
        </div>

        <div class="block">
          <h2>Island slots</h2>
          <div v-for="s in def.slots" :key="s.name" class="item" :class="{ on: isOn('slot', s.name) }">
            <div class="top"><b @click="pick({ kind: 'slot', name: s.name })">{{ s.name }}</b><button class="x" title="Take it away" @click="removeSlot(s.name)"><Icon name="x" /></button></div>
            <label class="line">Name<input :value="s.name" @change="rename('slot', s, $event.target.value)"></label>
            <div class="nums">
              <label v-for="(k, i) in ['x', 'z', 'y', 'turn °']" :key="k">{{ k }}<input type="number" step="0.05" :value="i === 3 ? s.turn || 0 : s.at[i] ?? 0" @change="setNumber(s, i, $event.target.value)"></label>
            </div>
            <label class="line">Road from<select :value="s.from" @change="setSlot(s, 'from', $event.target.value)"><option v-for="p in points" :key="p">{{ p }}</option></select></label>
            <label class="line">Dock<select :value="s.dock" @change="setSlot(s, 'dock', $event.target.value)"><option v-for="p in points" :key="p">{{ p }}</option></select></label>
            <label class="line">Camera<select :value="s.camera || ''" @change="setSlot(s, 'camera', $event.target.value)"><option value="">None</option><option v-for="c in def.cameraSpots" :key="c.name">{{ c.name }}</option></select></label>
            <select :value="preview[s.name] || ''" @change="tryIn(s.name, $event.target.value)">
              <option value="">Try a scene here…</option>
              <option v-for="x in state.scenes" :key="x.file" :value="x.file">{{ badgeText(x) }} {{ x.label }}</option>
            </select>
          </div>
          <button class="btn" @click="addSlot"><Icon name="plus" /> Add a slot</button>
          <p class="hint">A place for a scene that comes and goes. The road runs from "Road from" to "Dock". Trying a scene is only a preview: it isn't saved.</p>
        </div>

        <div class="block">
          <h2><Icon name="road" /> Roads</h2>
          <div v-for="r in def.roads" :key="r.name" class="item">
            <div class="top"><b><Icon :name="roadKindOf(r).icon" /> {{ r.name }}</b> <small>{{ r.points.length }} points</small>
              <span class="acts"><button class="x" title="Take it away" @click="removeRoad(r.name)"><Icon name="x" /></button></span></div>
            <label class="line">Kind<select :value="r.kind || 'walkway'" @change="setRoad(r, 'kind', $event.target.value)"><option v-for="(k, id) in ROAD_KINDS" :key="id" :value="id">{{ k.emoji }} {{ k.label }}</option></select></label>
            <label class="line">Wide (m)<input type="number" step="0.1" min="0.3" :value="r.widths ? '' : r.width ?? roadKindOf(r).width" :placeholder="r.widths ? 'its points say' : ''" @change="setRoad(r, 'width', Number($event.target.value) || undefined)"></label>
          </div>
          <p v-if="!def.roads.length && !drawing" class="hint">No roads yet: a walkway, a path, a small road or a street between the scenes.</p>
          <template v-if="drawing">
            <p class="hint">{{ drawing.length ? `${drawing.length} point${drawing.length === 1 ? "" : "s"}: click the next one, the last one again (or Enter) to finish` : "Click where it starts" }} · Esc drops it</p>
            <div class="row"><button class="btn" :disabled="drawing.length < 2" @click="finishRoad"><Icon name="check" /> Done</button><button class="btn" @click="drawing = null; drawDraft()"><Icon name="x" /> Drop it</button></div>
          </template>
          <div v-else class="row">
            <select v-model="newRoadKind" title="What it is"><option v-for="(k, id) in ROAD_KINDS" :key="id" :value="id">{{ k.emoji }} {{ k.label }}</option></select>
            <button class="btn" @click="startRoad"><Icon name="plus" /> Draw a road</button>
          </div>
          <label class="line">Cars keep<select :value="def.driveOn || 'right'" @change="def.driveOn = $event.target.value === 'left' ? 'left' : undefined; save()"><option value="right">to the right</option><option value="left">to the left</option></select></label>
          <p class="hint">Its lanes' ends join the walking points near them (within 1.2 m): a road between two scenes joins their paths. Click a dot to move a point.</p>
        </div>

        <div class="block">
          <h2><Icon name="camera" /> Camera views</h2>
          <div v-for="c in def.cameraSpots" :key="c.name" class="item" :class="{ on: isOn('camera', c.name) }">
            <div class="top"><b @click="pick({ kind: 'camera', name: c.name })">{{ c.name }}</b>
              <span class="acts">
                <button class="mini" :class="{ on: looking === c.name }" title="Look through it" @click="lookThrough(c.name)"><Icon name="eye" /></button>
                <button class="x" title="Take it away" @click="removeCamera(c.name)"><Icon name="x" /></button>
              </span></div>
            <label class="line">Name<input :value="c.name" @change="rename('camera', c, $event.target.value)"></label>
            <label class="line">Type<select :value="perspective(c) ? 'perspective' : 'iso'" @change="setProjection(c, $event.target.value)"><option value="iso">Iso: fingers can turn it</option><option value="perspective">Perspective: fixed</option></select></label>
            <div v-if="c.at" class="nums three"><label v-for="(k, i) in ['stands x', 'y', 'z']" :key="k">{{ k }}<input type="number" step="0.05" :value="c.at[i]" @change="setCam(c, 'at', i, $event.target.value)"></label></div>
            <div class="nums three"><label v-for="(k, i) in ['looks x', 'y', 'z']" :key="k">{{ k }}<input type="number" step="0.05" :value="c.look[i]" @change="setCam(c, 'look', i, $event.target.value)"></label></div>
            <div class="nums three">
              <label>zoom<input type="number" step="0.1" min="0.05" :value="c.zoom ?? 1" @change="setCam(c, 'zoom', null, $event.target.value)"></label>
              <label v-if="c.at">lens °<input type="number" step="1" :value="c.fov ?? 40" @change="setCam(c, 'fov', null, $event.target.value)"></label>
              <template v-else>
                <label>turn °<input type="number" step="5" :value="c.turn ?? 0" @change="setCam(c, 'turn', null, $event.target.value)"></label>
                <label>tilt °<input type="number" step="5" min="0" max="90" :value="c.tilt ?? 55" title="0 is a plan, from straight above; 90 is from the side" @change="setCam(c, 'tilt', null, $event.target.value)"></label>
              </template>
            </div>
            <button class="btn" title="This view, as you see it now" @click="useThisView(c)"><Icon name="camera" /> Use the view I'm seeing</button>
          </div>
          <p v-if="!def.cameraSpots.length" class="hint">No camera views yet.</p>
          <button class="btn" @click="addCamera"><Icon name="plus" /> Add this view</button>
          <button v-if="looking" class="btn" @click="stopLooking"><Icon name="rotate-ccw" /> Back to the whole world</button>
          <template v-if="sceneViews.length">
            <p class="hint">The scenes' own, which go with them (edit them in <Icon name="clapperboard" /> Scenes):</p>
            <div class="row wrap"><button v-for="n in sceneViews" :key="n" class="btn" :class="{ on: looking === n }" @click="lookThrough(n)"><Icon name="eye" /> {{ n }}</button></div>
          </template>
          <p class="hint">In your code: world.camera.goTo("{{ def.cameraSpots[0]?.name || "name" }}")</p>
        </div>

        <div class="block">
          <h2><Icon name="footprints" /> Test a walk</h2>
          <select v-model="walkFrom"><option value="">From…</option><option v-for="p in points" :key="p">{{ p }}</option></select>
          <select v-model="walkTo"><option value="">To…</option><option v-for="p in points" :key="p">{{ p }}</option></select>
          <label class="check"><input v-model="follow" type="checkbox"> The camera follows them</label>
          <button class="btn go" :disabled="!walkFrom || !walkTo" @click="goWalk"><Icon name="play" /> Walk there</button>
          <p v-if="walk" :class="walk.good ? 'good-text' : 'bad-text'"><Icon :name="walk.good ? 'check' : 'x'" /> {{ walk.text }}</p>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.worldpage { display: flex; flex-direction: column; background: var(--panel); min-height: 0; }
.close { border: 0; background: none; color: var(--ink-2); cursor: pointer; padding: 0 12px; font-weight: 600; }
.note { align-self: center; color: var(--ink-3); font-size: 11px; padding: 0 8px; }
.body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 340px; }
/* :clapperboard: Story: the world on top, the story under it (with what it does on the right) */
.body.story { grid-template-columns: minmax(0, 1fr) 280px; grid-template-rows: 42% minmax(0, 1fr); }
.body.story .stagebox { grid-column: 1 / 3; }
.body.story .story { border-top: 2px solid var(--line); }
.slog { min-height: 0; overflow: auto; padding: 8px 10px; border-left: 1px solid var(--line); border-top: 2px solid var(--line); background: var(--panel-2); font: 11.5px/1.5 var(--mono); }
.slog b { font: 600 12px system-ui, sans-serif; display: block; margin-bottom: 4px; }
.slog .run { color: var(--ink-3); }
.slog .inner { color: var(--ink-3); padding-left: 14px; border-left: 2px solid rgba(210, 69, 122, 0.4); margin-left: 4px; }
.slog .bad { color: var(--red); }
.slog .good { color: var(--accent); }
.slog .head { font-weight: 700; margin-top: 4px; }
.ptabs .go { background: var(--accent); color: var(--accent-ink); font-weight: 600; }
.recwrap { position: absolute; inset: 0; z-index: 5; display: flex; align-items: center; justify-content: center; background: rgba(20, 22, 30, 0.72); overflow: hidden; }
.recbox { flex: none; position: relative; overflow: hidden; background: var(--stage); box-shadow: 0 0 0 3px #E24B4B; }
.recbox :deep(canvas) { display: block; }
.recform { display: grid; gap: 5px; padding: 6px 8px 8px; margin-bottom: 8px; border: 1px solid var(--line-2); border-radius: 6px; background: var(--panel); font: 12px system-ui, sans-serif; }
.recform label { display: flex; gap: 6px; align-items: center; color: var(--ink-2); }
.recform select, .recform input { flex: 1; min-width: 0; }
.ptabs button:disabled { opacity: 0.45; cursor: default; }
.stagebox { position: relative; min-height: 0; background: var(--stage); display: flex; flex-direction: column; }
.stage { flex: 1; min-height: 0; position: relative; overflow: hidden; }
.stage :deep(canvas) { display: block; width: 100% !important; height: 100% !important; }
/* what's drawn over the world: on or off */
.shown { position: absolute; top: 8px; left: 8px; display: flex; gap: 4px; z-index: 2; }
.shown button { font: inherit; font-size: 12px; padding: 3px 8px; border-radius: 6px; border: 1px solid var(--line, #ccc); background: color-mix(in srgb, var(--panel) 85%, transparent); color: inherit; opacity: 0.55; cursor: pointer; }
.shown button.on { opacity: 1; box-shadow: inset 0 -2px 0 var(--accent); }
.err { position: absolute; left: 12px; right: 12px; bottom: 12px; margin: 0; padding: 10px; background: var(--panel); border: 1px solid var(--red); border-radius: 6px; font: 12px/1.5 var(--mono); white-space: pre-wrap; }
aside { border-left: 1px solid var(--line); display: flex; flex-direction: column; min-height: 0; overflow: auto; }
.block { padding: 8px 12px; border-bottom: 1px solid var(--line); display: grid; gap: 5px; }
.block h2 { margin: 2px 0 0; }
.row { display: flex; gap: 4px; align-items: center; }
.row select { flex: 1; min-width: 0; }
.row.wrap { flex-wrap: wrap; }
.check { display: flex; gap: 5px; align-items: center; color: var(--ink-2); font-size: 11.5px; }
.hint { color: var(--ink-3); font-size: 11px; margin: 0; }
.item { border: 1px solid var(--line-2); border-radius: 5px; padding: 6px; display: grid; gap: 4px; font-size: 12px; }
.item.on { border-color: var(--accent); }
.line { display: grid; grid-template-columns: 62px minmax(0, 1fr); gap: 5px; align-items: center; color: var(--ink-3); font-size: 11px; }
.line input, .line select { min-width: 0; width: 100%; }
.nums.three { grid-template-columns: repeat(3, 1fr); }
.acts { display: flex; gap: 2px; align-items: center; }
.mini { border: 0; background: none; cursor: pointer; padding: 0 3px; border-radius: 3px; }
.mini.on { background: var(--accent); }
.item.bad { border-color: var(--red); }
.item b { cursor: pointer; }
.top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.nums { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
.nums label { display: grid; gap: 1px; color: var(--ink-3); font-size: 10.5px; }
.nums input { width: 100%; min-width: 0; font: 11px var(--mono); }
.x { border: 0; background: none; color: var(--red); cursor: pointer; }
.btn.go { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
.bad-text { color: var(--red); font-size: 11.5px; margin: 0; }
.good-text { color: var(--ink-2); font-size: 11.5px; margin: 0; overflow-wrap: anywhere; }
</style>
