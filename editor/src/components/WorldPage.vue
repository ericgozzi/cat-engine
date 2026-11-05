<script setup>
// 🌍 World: a world file (engine/scene/worldfile.js) on screen as an app has it, its base scene with the others loaded
// in. Pick a scene or a slot and drag the arrows, or type its numbers. Link spots, try an island in a slot, and send
// someone on a walk to see the paths really join. Saved into the file as you go. Editing what's inside a scene is
// still 🎬 Scenes: this page says where the scenes go and how they join. Esc closes it.
import { ref, reactive, computed, onMounted, onBeforeUnmount } from "vue";
import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { state, clone, status } from "../store.js";
import * as api from "../api.js";
import { open, applyWorld, validateWorld, worldFiles } from "@engine/api/index.js";

const WALKER = "walker", ROUND = (n) => Math.round(n * 1000) / 1000;
const box = ref(null);
const worlds = ref([]), file = ref(null), def = ref(null), error = ref("");
const picked = ref(null);        // { kind: "scene" | "slot", name }
const preview = reactive({});    // slot → the scene file tried in it (not saved)
const problems = ref([]);        // the links that didn't work
const points = ref([]);          // every spot and point of the paths, to link and walk between
const showPaths = ref(true), follow = ref(false);
const addFile = ref(""), linkA = ref(""), linkB = ref(""), walkFrom = ref(""), walkTo = ref("");
const walk = ref(null);          // { good, text }
let world = null, gizmo = null, lines = null, epoch = 0;
const markers = new Map();       // slot → its ring

const spare = computed(() => {
  const taken = new Set([def.value?.base, ...(def.value?.scenes || []).map((s) => s.file)]);
  return state.scenes.filter((s) => !taken.has(s.file));
});
const trouble = (l) => problems.value.find((p) => p.link.a === l.a && p.link.b === l.b)?.message;
const entry = (p) => (p?.kind === "scene" ? def.value?.scenes : def.value?.slots)?.find((x) => x.name === p?.name);
const isOn = (kind, name) => picked.value?.kind === kind && picked.value.name === name;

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
    makeGizmo();
    drawPaths();
    if (!cam) frameAll();
    listPoints();
    pick(picked.value);
  } catch (e) { error.value = e.message; }
}
function takeDown() {
  gizmo?.detach(); gizmo?.dispose(); gizmo = null;
  lines = null;
  markers.clear();
  world?.dispose(); world = null;
  box.value?.replaceChildren();
}
// A slot: a ring on the ground where it is, with its road, and the scene being tried there with someone in it.
async function fillSlot(slot) {
  const [x, z, y = 0] = slot.at;
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.45, 48), new THREE.MeshBasicMaterial({ color: "#24459A", side: THREE.DoubleSide, transparent: true, opacity: 0.6 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, y + 0.03, z);
  world.root.add(ring);
  markers.set(slot.name, ring);
  try { world.link(slot.from, slot.dock, { road: true }); }
  catch (e) { problems.value.push({ link: { a: slot.from, b: slot.dock }, message: e.message }); }
  if (!preview[slot.name]) return;
  const loaded = world.load(slot.name, await api.readFile(preview[slot.name]), { at: slot.at, turn: slot.turn || 0 });
  loaded.enact((state.config?.cast || []).slice(0, 1).map((c) => ({ kind: c.id, look: c.look })));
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
}
const targetOf = (p) => (p?.kind === "scene" ? world?.scene(p.name)?.scene.root ?? null : p?.kind === "slot" ? markers.get(p.name) ?? null : null);
function pick(p) {
  picked.value = p && entry(p) ? p : null;
  const o = targetOf(picked.value);
  if (o) gizmo?.attach(o); else gizmo?.detach();
}
function moved() {
  const e = entry(picked.value), o = targetOf(picked.value);
  if (!e || !o) return;
  e.at = [ROUND(o.position.x), ROUND(o.position.z), ROUND(picked.value.kind === "slot" ? o.position.y - 0.03 : o.position.y)];
  save();
}

// ── Saving: into the file, then built again ──
async function save() {
  const { scenes, links, slots } = def.value;
  try {
    await api.save(file.value, clone({ scenes, links, slots }));
    status("Saved");
  } catch (e) { error.value = e.message; return; }
  build();
}
function setNumber(x, i, value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return;
  if (i === 3) x.turn = v;
  else { x.at = [x.at[0], x.at[1], x.at[2] ?? 0]; x.at[i] = v; }
  save();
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
  d.scenes ??= []; d.links ??= []; d.slots ??= [];
  def.value = d;
  await build();
}
onMounted(async () => {
  try {
    worlds.value = await api.getWorlds();
    if (worlds.value.length) await openWorld(worlds.value[0].file);
    else error.value = `No world file yet. Make one in a scene folder, like scenes/world.json:\n{ "format": 1, "kind": "world", "id": "home", "base": "scenes/house.json", "scenes": [], "links": [] }`;
  } catch (e) { error.value = e.message; }
});
onBeforeUnmount(() => { epoch++; takeDown(); });
const close = () => { state.page = null; };
</script>

<template>
  <section class="worldpage">
    <div class="ptabs">
      <span class="ptab on">🌍 World {{ def?.emoji && def.emoji !== "🌍" ? def.emoji : "" }} {{ def?.label || def?.id }}</span>
      <span style="flex: 1" />
      <span class="note">blue lines: links between scenes · green: paths inside one</span>
      <button class="close" title="Back to the work (Esc)" @click="close">✕ Close</button>
    </div>
    <div class="body">
      <div class="stagebox">
        <div ref="box" class="stage" />
        <pre v-if="error" class="err">{{ error }}</pre>
      </div>
      <aside v-if="def">
        <div class="block">
          <h2>World</h2>
          <select v-if="worlds.length > 1" :value="file" @change="openWorld($event.target.value)">
            <option v-for="w in worlds" :key="w.file" :value="w.file">{{ w.emoji }} {{ w.label || w.id }}</option>
          </select>
          <p class="hint">From {{ def.base }}: its metres are the world's.</p>
          <label class="check"><input v-model="showPaths" type="checkbox" @change="drawPaths"> Show the paths</label>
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

        <div v-if="def.slots.length" class="block">
          <h2>Slots</h2>
          <div v-for="s in def.slots" :key="s.name" class="item" :class="{ on: isOn('slot', s.name) }">
            <div class="top"><b @click="pick({ kind: 'slot', name: s.name })">{{ s.name }}</b><span class="hint">{{ s.from }} → {{ s.dock }}</span></div>
            <div class="nums">
              <label v-for="(k, i) in ['x', 'z', 'y', 'turn °']" :key="k">{{ k }}<input type="number" step="0.05" :value="i === 3 ? s.turn || 0 : s.at[i] ?? 0" @change="setNumber(s, i, $event.target.value)"></label>
            </div>
            <select :value="preview[s.name] || ''" @change="tryIn(s.name, $event.target.value)">
              <option value="">Try a scene here…</option>
              <option v-for="x in state.scenes" :key="x.file" :value="x.file">{{ x.emoji }} {{ x.label }}</option>
            </select>
          </div>
          <p class="hint">A place for a scene that comes and goes. Trying one is only a preview: it isn't saved.</p>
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
.err { position: absolute; left: 12px; right: 12px; bottom: 12px; margin: 0; padding: 10px; background: var(--panel); border: 1px solid var(--red); border-radius: 6px; font: 12px/1.5 var(--mono); white-space: pre-wrap; }
aside { border-left: 1px solid var(--line); display: flex; flex-direction: column; min-height: 0; overflow: auto; }
.block { padding: 8px 12px; border-bottom: 1px solid var(--line); display: grid; gap: 5px; }
.block h2 { margin: 2px 0 0; }
.row { display: flex; gap: 4px; align-items: center; }
.row select { flex: 1; min-width: 0; }
.check { display: flex; gap: 5px; align-items: center; color: var(--ink-2); font-size: 11.5px; }
.hint { color: var(--ink-3); font-size: 11px; margin: 0; }
.item { border: 1px solid var(--line-2); border-radius: 5px; padding: 6px; display: grid; gap: 4px; font-size: 12px; }
.item.on { border-color: var(--accent); }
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
