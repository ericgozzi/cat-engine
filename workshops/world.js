// The world workshop (world.html): a world file (engine/scene/worldfile.js) on screen, the way an app gets it: its base
// scene with the others loaded in. Pick a scene or a slot and drag the arrows, or type its numbers. Link spots, try an
// island in a slot, and send someone on a walk to see the paths really join. Saved into the file as you go (POST /__set).
import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { status, showError, hideError, connect, esc, config, loadEngine } from "./common.js";

const $ = (s) => document.querySelector(s);
const WALKER = "walker";
const ROUND = (n) => Math.round(n * 1000) / 1000;

let version = 0, A = null, def = null, file = null, world = null, gizmo = null, lines = null, sceneFiles = [];
let picked = null;                 // { kind: "scene" | "slot", name }
const preview = {};                // slot → the scene file tried in it (not saved)
const cache = new Map();           // scene file → its JSON, for this version
const markers = new Map();         // slot name → its ring
let problems = [];                 // links that didn't work
connect((changed) => { if (changed === file || /\.(json|js)$/.test(changed)) load(`after saving ${changed}`); });

const read = async (path) => {
  if (cache.has(path)) return cache.get(path);
  const res = await fetch(`/__file?path=${encodeURIComponent(path)}`);
  if (!res.ok) throw new Error(`couldn't read ${path} (${res.status})`);
  const json = await res.json();
  cache.set(path, json);
  return json;
};
async function save(props) {
  status(true, "Saving…");
  const res = await fetch("/__set", { method: "POST", body: JSON.stringify({ file, props }) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) return showError(`Couldn't save ${file}`, out.error || res.status);
  status(true, "Saved");
}

// ── Building it ──
async function load(why = "") {
  const v = ++version;
  try {
    await loadEngine(v);
    A = await import(`/__v${v}/${config.engine}/api/index.js`);
    const { validateWorld, worldFiles, applyWorld } = await import(`/__v${v}/${config.engine}/scene/worldfile.js`);
    const list = await fetch("/__worlds").then((r) => r.json());
    sceneFiles = await fetch("/__scenes").then((r) => r.json());
    if (!list.length) { status(false, "No world file"); return showError("No world file yet", `Make one in a scene folder, like scenes/world.json:\n\n{ "format": 1, "kind": "world", "id": "home", "base": "scenes/house.json", "scenes": [], "links": [] }`); }
    file = list.some((w) => w.file === file) ? file : list[0].file;
    $("#world").innerHTML = list.map((w) => `<option value="${esc(w.file)}" ${w.file === file ? "selected" : ""}>${esc(w.emoji || "")} ${esc(w.label || w.id)}</option>`).join("");
    cache.clear();
    def = await read(file);
    const wrong = validateWorld(def);
    if (wrong.length) throw new Error(wrong.map((p) => `${p.path}: ${p.message}`).join("\n"));
    const files = Object.fromEntries(await Promise.all(worldFiles(def).map(async (f) => [f, await read(f)])));
    if (v !== version) return;

    // the camera stays where it is
    const cam = world && { position: world.three.camera.position.clone(), zoom: world.three.camera.zoom, target: world.three.controls.target.clone() };
    gizmo?.detach(); gizmo?.dispose(); gizmo = null;
    world?.dispose();
    $("#stage").innerHTML = "";
    world = await A.open("#stage", files[def.base], { time: "12:00" });
    if (cam) { world.three.controls.minZoom = 0.1; world.three.camera.position.copy(cam.position); world.three.camera.zoom = cam.zoom; world.three.camera.updateProjectionMatrix(); world.three.controls.target.copy(cam.target); }
    problems = applyWorld(world, def, files);
    for (const slot of def.slots || []) await fillSlot(slot);
    makeGizmo();
    drawPaths();
    if (!cam) frameAll();
    renderPanel();
    pick(picked);
    hideError();
    status(true, why ? `Rebuilt ${why}` : "Ready");
  } catch (e) { showError(`Couldn't build the world ${why}`, e); }
}

// A slot: a ring on the ground where it is, and the scene being tried there, with its road and someone in it.
async function fillSlot(slot) {
  const [x, z, y = 0] = slot.at;
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.45, 48), new THREE.MeshBasicMaterial({ color: "#24459A", side: THREE.DoubleSide, transparent: true, opacity: 0.6 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, y + 0.03, z);
  ring.userData.slot = slot.name;
  world.root.add(ring);
  markers.set(slot.name, ring);
  try { world.link(slot.from, slot.dock, { road: true }); }
  catch (e) { problems.push({ link: { a: slot.from, b: slot.dock }, message: e.message }); }
  const tried = preview[slot.name];
  if (!tried) return;
  const loaded = world.load(slot.name, await read(tried), { at: slot.at, turn: slot.turn || 0 });
  loaded.enact((config.cast || []).slice(0, 1).map((c) => ({ kind: c.id, look: c.look })));
}

// The whole world in the view: all the walking points, and the slots.
function frameAll() {
  const { camera, controls } = world.three;
  const points = [...Object.values(world.paths().nodes), ...(def.slots || []).map((s) => s.at)];
  if (!points.length) return;
  const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]);
  const x0 = Math.min(...xs) - 4, x1 = Math.max(...xs) + 4, z0 = Math.min(...zs) - 4, z1 = Math.max(...zs) + 4;
  controls.minZoom = 0.1;
  // (seen from the corner, a world this wide and this deep is about this big across)
  const across = ((x1 - x0) + (z1 - z0)) * Math.SQRT1_2, zoom = Math.min((camera.right - camera.left) / across, (camera.top - camera.bottom) / (across * 0.75));
  world.camera.focus([(x0 + x1) / 2, (z0 + z1) / 2], { zoom, over: 0 });
}

function drawPaths() {
  lines?.parent?.remove(lines);
  lines = null;
  if (!$("#showPaths").checked) return;
  const { nodes, edges } = world.paths(), points = [], colors = [], link = new THREE.Color("#24459A"), own = new THREE.Color("#2D7A4F");
  const sceneOf = (n) => (n.includes(":") ? n.slice(0, n.indexOf(":")) : "");
  for (const [a, b] of edges) {
    const p = nodes[a], q = nodes[b];
    if (!p || !q) continue;
    points.push(p[0], (p[2] ?? 0) + 0.12, p[1], q[0], (q[2] ?? 0) + 0.12, q[1]);
    const c = sceneOf(a) !== sceneOf(b) ? link : own;
    colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
  lines.renderOrder = 20;
  world.root.add(lines);
}

// ── Moving things: the arrows ──
const entry = (p) => (p?.kind === "scene" ? def.scenes : def.slots || []).find((x) => x.name === p?.name);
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
function targetOf(p) {
  if (p?.kind === "scene") return world.scene(p.name)?.scene.root ?? null;
  if (p?.kind === "slot") return markers.get(p.name);
  return null;
}
function pick(p) {
  picked = p && entry(p) ? p : null;
  const o = targetOf(picked);
  if (o) gizmo?.attach(o); else gizmo?.detach();
  renderPanel();
}
function moved() {
  const e = entry(picked), o = targetOf(picked);
  if (!e || !o) return;
  const y = picked.kind === "slot" ? o.position.y - 0.03 : o.position.y;
  e.at = [ROUND(o.position.x), ROUND(o.position.z), ROUND(y)];
  saveLists();
  renderPanel();
}
const saveLists = () => save({ scenes: def.scenes, links: def.links, slots: def.slots });

// ── The panel ──
const allPoints = () => {
  const { nodes } = world.paths(), spots = world.names().spots;
  const inScenes = world.names().scenes.flatMap((n) => Object.keys(world.scene(n).spots).map((s) => `${n}:${s}`));
  return [...new Set([...spots, ...inScenes, ...Object.keys(nodes)])].sort((a, b) => a.localeCompare(b));
};
const options = (list, on) => list.map((x) => `<option ${x === on ? "selected" : ""}>${esc(x)}</option>`).join("");
const nums = (x, kind) => {
  const [ax, az, ay = 0] = x.at;
  return `<div class="nums">${[["x", ax], ["z", az], ["y", ay], ["turn °", x.turn || 0]].map(([k, v], i) =>
    `<label>${k}<input type="number" step="0.05" value="${v}" data-num="${i}" data-kind="${kind}" data-name="${esc(x.name)}"></label>`).join("")}</div>`;
};
function renderPanel() {
  if (!def) return;
  $("#worldInfo").textContent = `From ${def.base}: its metres are the world's.`;
  const on = (kind, name) => (picked?.kind === kind && picked.name === name ? "on" : "");
  $("#scenes").innerHTML = (def.scenes || []).map((s) => `<div class="item ${on("scene", s.name)}">
    <div class="top"><b data-pick="scene" data-name="${esc(s.name)}">${esc(s.name)}</b><button class="x" data-del-scene="${esc(s.name)}" title="Take it out">✖</button></div>
    <span class="hint">${esc(s.file)}</span>${nums(s, "scene")}</div>`).join("") || `<p class="hint">Only the base scene so far.</p>`;
  const taken = new Set((def.scenes || []).map((s) => s.file).concat(def.base));
  $("#addScene").innerHTML = sceneFiles.filter((s) => !taken.has(s.file)).map((s) => `<option value="${esc(s.file)}">${esc(s.emoji)} ${esc(s.label)}</option>`).join("");
  const bad = new Map(problems.map((p) => [`${p.link.a}|${p.link.b}`, p.message]));
  $("#links").innerHTML = (def.links || []).map((l, i) => {
    const wrong = bad.get(`${l.a}|${l.b}`);
    return `<div class="item ${wrong ? "bad" : ""}"><div class="top"><span>${esc(l.a)} ↔ ${esc(l.b)}</span><button class="x" data-del-link="${i}" title="Take it away">✖</button></div>
      <label class="check"><input type="checkbox" data-road="${i}" ${l.road ? "checked" : ""}> Lay a road</label>
      ${wrong ? `<p class="bad-text">${esc(wrong)}</p>` : ""}</div>`;
  }).join("") || `<p class="hint">No links: the scenes aren't joined yet.</p>`;
  const points = allPoints();
  for (const id of ["#linkA", "#linkB", "#walkFrom", "#walkTo"]) { const was = $(id).value; $(id).innerHTML = options(points, was); }
  $("#slots").innerHTML = (def.slots || []).map((s) => `<div class="item ${on("slot", s.name)}">
    <div class="top"><b data-pick="slot" data-name="${esc(s.name)}">${esc(s.name)}</b><span class="hint">${esc(s.from)} → ${esc(s.dock)}</span></div>
    ${nums(s, "slot")}
    <select data-try="${esc(s.name)}"><option value="">Try a scene here…</option>${sceneFiles.map((x) => `<option value="${esc(x.file)}" ${preview[s.name] === x.file ? "selected" : ""}>${esc(x.emoji)} ${esc(x.label)}</option>`).join("")}</select></div>`).join("") || `<p class="hint">No slots.</p>`;
}

// ── What you can do ──
document.addEventListener("click", (e) => {
  const t = e.target, d = t.dataset || {};
  if (d.pick) return pick({ kind: d.pick, name: d.name });
  if (d.delScene) {
    def.scenes = def.scenes.filter((s) => s.name !== d.delScene);
    const gone = `${d.delScene}:`;
    def.links = (def.links || []).filter((l) => !l.a.startsWith(gone) && !l.b.startsWith(gone));
    if (picked?.name === d.delScene) picked = null;
    return saveLists();
  }
  if (d.delLink != null) { def.links.splice(Number(d.delLink), 1); return saveLists(); }
});
document.addEventListener("change", (e) => {
  const t = e.target, d = t.dataset || {};
  if (d.num != null) {
    const x = entry({ kind: d.kind, name: d.name }), v = Number(t.value);
    if (!x || !Number.isFinite(v)) return;
    if (d.num === "3") x.turn = v;
    else { x.at = [x.at[0], x.at[1], x.at[2] ?? 0]; x.at[d.num === "0" ? 0 : d.num === "1" ? 1 : 2] = v; }
    return saveLists();
  }
  if (d.road != null) { def.links[Number(d.road)].road = t.checked; return saveLists(); }
  if (d.try != null) { preview[d.try] = t.value; return load("to try a scene"); }
});
$("#world").onchange = (e) => { file = e.target.value; picked = null; load(); };
$("#showPaths").onchange = drawPaths;
$("#addSceneBtn").onclick = () => {
  const path = $("#addScene").value;
  if (!path) return;
  const base = path.split("/").pop().replace(".json", "").replace(/[^\w-]/g, "");
  let name = base;
  for (let i = 2; (def.scenes || []).some((s) => s.name === name); i++) name = `${base}${i}`;
  (def.scenes ??= []).push({ name, file: path, at: [0, 0, 0], turn: 0 });
  picked = { kind: "scene", name };
  saveLists();
};
$("#addLink").onclick = () => {
  const a = $("#linkA").value, b = $("#linkB").value;
  if (!a || !b || a === b) return;
  (def.links ??= []).push({ a, b, road: false });
  saveLists();
};
$("#walk").onclick = async () => {
  const from = $("#walkFrom").value, to = $("#walkTo").value, info = $("#walkInfo");
  let way = null;
  try { way = world.way(from, to); } catch (e) { info.innerHTML = `<p class="bad-text">${esc(e.message)}</p>`; return; }
  if (!way) { info.innerHTML = `<p class="bad-text">✗ No way from ${esc(from)} to ${esc(to)}: the paths don't join.</p>`; return; }
  info.innerHTML = `<p class="good-text">✓ ${way.length} points: ${esc(way.join(" → "))}</p>`;
  const who = world.character(WALKER);
  who.show({ over: 0 });
  who.teleport(from);
  if ($("#walkFollow").checked) world.camera.follow(WALKER); else world.camera.stop();
  try { await who.walkTo(to, { speed: 3 }); info.insertAdjacentHTML("beforeend", `<p class="good-text">They got there.</p>`); }
  catch { /* (a newer walk took over) */ }
};

load();
