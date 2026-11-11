<script setup>
// 🌍 World: a world file (engine/scene/worldfile.js) on screen as an app has it, its base scene with the others loaded
// in. Scenes, island slots and camera views are all picked the same way, like a spot: click it in the view or in the
// list, drag the arrows, R turns it, W moves it again; or type its numbers. Link spots, try an island in a slot, look
// through a camera view, and send someone on a walk to see the paths really join. Saved into the file as you go.
// Editing what's inside a scene is still 🎬 Scenes: this page says where the scenes go and how they join. Esc closes it.
import { ref, reactive, computed, onMounted, onBeforeUnmount } from "vue";
import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { state, clone, status } from "../store.js";
import * as api from "../api.js";
import { cameraShape } from "../cameramark.js";
import { open, applyWorld, validateWorld, worldFiles } from "@engine/api/index.js";

const WALKER = "walker", ROUND = (n) => Math.round(n * 1000) / 1000;
const box = ref(null);
const worlds = ref([]), file = ref(null), def = ref(null), error = ref("");
const picked = ref(null);        // { kind: "scene" | "slot" | "camera" | "look", name }
const preview = reactive({});    // slot → the scene file tried in it (not saved)
const problems = ref([]);        // the links that didn't work
const points = ref([]);          // every spot and point of the paths, to link and walk between
// What's drawn over the world, each on or off (the bar over the view; remembered on this computer)
const SHOWN = [{ id: "paths", emoji: "🛤", label: "Paths" }, { id: "cameras", emoji: "📷", label: "Cameras" }, { id: "slots", emoji: "⭕", label: "Island slots" }];
const shown = reactive({ paths: true, cameras: true, slots: true, ...(() => { try { return JSON.parse(localStorage.getItem("world-shown")) || {}; } catch { return {}; } })() });
const showPaths = computed(() => shown.paths), follow = ref(false);
const addFile = ref(""), linkA = ref(""), linkB = ref(""), walkFrom = ref(""), walkTo = ref("");
const walk = ref(null);          // { good, text }
let world = null, gizmo = null, lines = null, epoch = 0;
const markers = new Map();       // "slot:name", "camera:name", "look:name" → what the arrows move
const aims = new Map();          // a camera view's name → its camera, its dot and the line between them
const mode = ref("translate");   // the arrows, or (R) the ring that turns it
const looking = ref(null);       // the camera view we're looking through
const sceneViews = ref([]);      // the scenes' own cameras ("gym:front"), edited in 🎬 Scenes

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
    makeGizmo();
    listenForPicks();
    drawPaths();
    if (!cam) frameAll();
    // looking through a view: still through it (the camera stays where it is)
    if (looking.value && !w.camera.spots.includes(looking.value)) looking.value = null;
    showLooking();
    listPoints();
    sceneViews.value = w.camera.spots.filter((n) => n.includes(":"));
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
function frameAll() {
  const { camera } = world.three;
  const all = [...Object.values(world.paths().nodes), ...(def.value.slots || []).map((s) => s.at)];
  if (!all.length) return;
  const xs = all.map((p) => p[0]), zs = all.map((p) => p[1]);
  const x0 = Math.min(...xs) - 4, x1 = Math.max(...xs) + 4, z0 = Math.min(...zs) - 4, z1 = Math.max(...zs) + 4;
  // (seen from the corner, a world this wide and this deep is about this big across)
  const across = ((x1 - x0) + (z1 - z0)) * Math.SQRT1_2;
  const zoom = Math.min((camera.right - camera.left) / across, (camera.top - camera.bottom) / (across * 0.75));
  world.camera.focus([(x0 + x1) / 2, (z0 + z1) / 2], { zoom, over: 0 });
  world.camera.turn(-35, { over: 0 });   // (from the side: iso views look the usual way round, and from behind you can't see where they point)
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
  else picked.value = p && entry(p) ? p : null;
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
  if (mode.value === "rotate" && turns(p)) e.turn = ROUND((o.rotation.y * 180) / Math.PI);
  else if (p.kind === "scene") e.at = [ROUND(x), ROUND(z), ROUND(y)];
  else if (p.kind === "slot") e.at = [ROUND(x), ROUND(z), ROUND(y - 0.03)];
  else if (p.kind === "look" || !e.at) e.look = [ROUND(x), ROUND(y), ROUND(z)];
  else e.at = [ROUND(x), ROUND(y), ROUND(z)];
  if (p.kind === "camera" || p.kind === "look") saveCameras(); else save();
}
function keys(e) {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === "r" || e.key === "R") { if (turns(picked.value)) setMode("rotate"); }
  else if (e.key === "w" || e.key === "W") setMode("translate");
}

// ── Saving: into the file, then built again ──
async function saveFile() {
  const { scenes, links, slots, cameraSpots } = def.value;
  try {
    await api.save(file.value, clone({ scenes, links, slots, cameraSpots }));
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
// 👁 Through a camera view, like a camera in Blender: on and off, and back to where you were. Its own camera and dot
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

// ── 🚶 A walk ──
async function goWalk() {
  let way;
  try { way = world.way(walkFrom.value, walkTo.value); } catch (e) { walk.value = { good: false, text: e.message }; return; }
  if (!way) { walk.value = { good: false, text: `No way from ${walkFrom.value} to ${walkTo.value}: the paths don't join.` }; return; }
  walk.value = { good: true, text: `${way.length} points: ${way.join(" → ")}` };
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
  d.scenes ??= []; d.links ??= []; d.slots ??= []; d.cameraSpots ??= [];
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
onBeforeUnmount(() => { removeEventListener("keydown", keys); epoch++; takeDown(); });
const close = () => { state.page = null; };
</script>

<template>
  <section class="worldpage">
    <div class="ptabs">
      <span class="ptab on">🌍 World {{ def?.emoji && def.emoji !== "🌍" ? def.emoji : "" }} {{ def?.label || def?.id }}</span>
      <span style="flex: 1" />
      <span class="note">click something, drag the arrows · R turns it, W moves it · blue lines: links · green: paths</span>
      <button class="close" title="Back to the work (Esc)" @click="close">✕ Close</button>
    </div>
    <div class="body">
      <div class="stagebox">
        <div ref="box" class="stage" />
        <div v-if="def" class="shown"><button v-for="x in SHOWN" :key="x.id" :class="{ on: shown[x.id] }" :title="`${shown[x.id] ? 'Hide' : 'Show'} the ${x.label.toLowerCase()}`" @click="toggleShown(x.id)">{{ x.emoji }} {{ x.label }}</button></div>
        <pre v-if="error" class="err">{{ error }}</pre>
      </div>
      <aside v-if="def">
        <div class="block">
          <h2>World</h2>
          <select v-if="worlds.length > 1" :value="file" @change="openWorld($event.target.value)">
            <option v-for="w in worlds" :key="w.file" :value="w.file">{{ w.emoji }} {{ w.label || w.id }}</option>
          </select>
          <p class="hint">From {{ def.base }}: its metres are the world's.</p>
        </div>

        <div class="block">
          <h2>Scenes</h2>
          <div v-for="s in def.scenes" :key="s.name" class="item" :class="{ on: isOn('scene', s.name) }">
            <div class="top"><b @click="pick({ kind: 'scene', name: s.name })">{{ s.name }}</b><button class="x" title="Take it out" @click="removeScene(s.name)">✖</button></div>
            <span class="hint">{{ s.file }}</span>
            <div class="nums">
              <label v-for="(k, i) in ['x', 'z', 'y', 'turn °']" :key="k">{{ k }}<input type="number" step="0.05" :value="i === 3 ? s.turn || 0 : s.at[i] ?? 0" @change="setNumber(s, i, $event.target.value)"></label>
            </div>
          </div>
          <p v-if="!def.scenes.length" class="hint">Only the base scene so far.</p>
          <div class="row">
            <select v-model="addFile"><option value="">Add a scene…</option><option v-for="s in spare" :key="s.file" :value="s.file">{{ s.emoji }} {{ s.label }}</option></select>
            <button class="btn" :disabled="!addFile" @click="addScene">＋</button>
          </div>
        </div>

        <div class="block">
          <h2>Links</h2>
          <div v-for="(l, i) in def.links" :key="`${l.a}|${l.b}`" class="item" :class="{ bad: trouble(l) }">
            <div class="top"><span>{{ l.a }} ↔ {{ l.b }}</span><button class="x" title="Take it away" @click="removeLink(i)">✖</button></div>
            <label class="check"><input v-model="l.road" type="checkbox" @change="save"> Lay a road</label>
            <p v-if="trouble(l)" class="bad-text">{{ trouble(l) }}</p>
          </div>
          <p v-if="!def.links.length" class="hint">No links: the scenes aren't joined yet.</p>
          <select v-model="linkA"><option value="">From…</option><option v-for="p in points" :key="p">{{ p }}</option></select>
          <select v-model="linkB"><option value="">To…</option><option v-for="p in points" :key="p">{{ p }}</option></select>
          <button class="btn" :disabled="!linkA || !linkB" @click="addLink">＋ Link them</button>
        </div>

        <div class="block">
          <h2>Island slots</h2>
          <div v-for="s in def.slots" :key="s.name" class="item" :class="{ on: isOn('slot', s.name) }">
            <div class="top"><b @click="pick({ kind: 'slot', name: s.name })">{{ s.name }}</b><button class="x" title="Take it away" @click="removeSlot(s.name)">✖</button></div>
            <label class="line">Name<input :value="s.name" @change="rename('slot', s, $event.target.value)"></label>
            <div class="nums">
              <label v-for="(k, i) in ['x', 'z', 'y', 'turn °']" :key="k">{{ k }}<input type="number" step="0.05" :value="i === 3 ? s.turn || 0 : s.at[i] ?? 0" @change="setNumber(s, i, $event.target.value)"></label>
            </div>
            <label class="line">Road from<select :value="s.from" @change="setSlot(s, 'from', $event.target.value)"><option v-for="p in points" :key="p">{{ p }}</option></select></label>
            <label class="line">Dock<select :value="s.dock" @change="setSlot(s, 'dock', $event.target.value)"><option v-for="p in points" :key="p">{{ p }}</option></select></label>
            <label class="line">Camera<select :value="s.camera || ''" @change="setSlot(s, 'camera', $event.target.value)"><option value="">None</option><option v-for="c in def.cameraSpots" :key="c.name">{{ c.name }}</option></select></label>
            <select :value="preview[s.name] || ''" @change="tryIn(s.name, $event.target.value)">
              <option value="">Try a scene here…</option>
              <option v-for="x in state.scenes" :key="x.file" :value="x.file">{{ x.emoji }} {{ x.label }}</option>
            </select>
          </div>
          <button class="btn" @click="addSlot">＋ Add a slot</button>
          <p class="hint">A place for a scene that comes and goes. The road runs from "Road from" to "Dock". Trying a scene is only a preview: it isn't saved.</p>
        </div>

        <div class="block">
          <h2>📷 Camera views</h2>
          <div v-for="c in def.cameraSpots" :key="c.name" class="item" :class="{ on: isOn('camera', c.name) }">
            <div class="top"><b @click="pick({ kind: 'camera', name: c.name })">{{ c.name }}</b>
              <span class="acts">
                <button class="mini" :class="{ on: looking === c.name }" title="Look through it" @click="lookThrough(c.name)">👁</button>
                <button class="x" title="Take it away" @click="removeCamera(c.name)">✖</button>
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
            <button class="btn" title="This view, as you see it now" @click="useThisView(c)">📷 Use the view I'm seeing</button>
          </div>
          <p v-if="!def.cameraSpots.length" class="hint">No camera views yet.</p>
          <button class="btn" @click="addCamera">＋ Add this view</button>
          <button v-if="looking" class="btn" @click="stopLooking">↺ Back to the whole world</button>
          <template v-if="sceneViews.length">
            <p class="hint">The scenes' own, which go with them (edit them in 🎬 Scenes):</p>
            <div class="row wrap"><button v-for="n in sceneViews" :key="n" class="btn" :class="{ on: looking === n }" @click="lookThrough(n)">👁 {{ n }}</button></div>
          </template>
          <p class="hint">In your code: world.camera.goTo("{{ def.cameraSpots[0]?.name || "name" }}")</p>
        </div>

        <div class="block">
          <h2>🚶 Test a walk</h2>
          <select v-model="walkFrom"><option value="">From…</option><option v-for="p in points" :key="p">{{ p }}</option></select>
          <select v-model="walkTo"><option value="">To…</option><option v-for="p in points" :key="p">{{ p }}</option></select>
          <label class="check"><input v-model="follow" type="checkbox"> The camera follows them</label>
          <button class="btn go" :disabled="!walkFrom || !walkTo" @click="goWalk">▶ Walk there</button>
          <p v-if="walk" :class="walk.good ? 'good-text' : 'bad-text'">{{ walk.good ? "✓" : "✗" }} {{ walk.text }}</p>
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
