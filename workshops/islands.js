// The island workshop (npm run dev → engine/workshops/islands.html). Runs the real engine (engine/scene/view.js) on
// the island you pick, and after every save loads it all again fresh (engine/server.mjs serves /__v<n>/…), keeping
// the island, who's there, the time and the camera. Click a piece → the exact line that made it (common.js).
// The islands are the project's (engine.config.json content.islands: an index.js with ISLAND_LIST and ISLANDS, and
// optionally shownFor(id) → what it's shown for); the two people on them are its cast (engine.config.json cast).
import * as THREE from "three";
import { status, showError, hideError, connect, vscode, trackSources, sourceOf, callerIn, esc, config, dirOf, loadEngine, loadFile, pic } from "./common.js";
import { createMover, saveProps, createUndo } from "./edit3d.js";

const $ = (s) => document.querySelector(s);
const KEY = "dev-islands";
const S = Object.assign({ island: "swim", who: "both", hour: 11, now: false, free: false, grid: false, pause: false, routes: true, stepNames: false },
  (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

// the islands' folder, and the two people (engine.config.json cast: [{ id, emoji, label, look? }])
const ISL = dirOf("islands"), IN_ISL = new RegExp(`^${ISL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/`);
const CAST = config.cast, castOf = (kind) => CAST.find((c) => c.id === kind), isCast = (kind) => !!castOf(kind);
const looksOf = () => Object.fromEntries(CAST.filter((c) => c.look).map((c) => [c.id, c.look]));
$("#who").innerHTML = CAST.map((c, i) => `<button data-who="${i}">${esc(pic(c))} ${esc(c.label)}</button>`).join("") + `<button data-who="both">Both</button><button data-who="none">Nobody</button>`;
trackSources(THREE, IN_ISL);

let outing = null, list = [], version = 0, cur = null;   // cur = { idx, KIT } of the loaded version
const server = connect((file) => load(file));

async function load(why) {
  const v = ++version;
  let E, idx, kit, moves;
  try {
    [E, idx] = await Promise.all([loadEngine(v), loadFile(v, `${ISL}/index.js`)]);
    kit = E.islandKit; moves = E;
  } catch (e) { return showError(`Couldn't load the islands${why ? ` (after saving ${why})` : ""}`, e); }
  if (v !== version) return;
  list = idx.ISLAND_LIST;
  // every step remembers the line that made it (go(…) / stay(…) in the island's routine)
  for (const name of ["go", "stay"]) {
    const f = kit.KIT[name];
    if (!f.tagged) kit.KIT[name] = Object.assign((...a) => Object.assign(f(...a), { src: callerIn(IN_ISL) }), { tagged: true });
  }
  cur = { E, idx, KIT: kit.KIT, kit, moves: moves.MOVE_LIST.map((m) => m.id) };
  if (!idx.ISLANDS[S.island]) S.island = list[0].id;
  panel(idx);
  // a new engine; the old one goes (its camera is kept)
  const old = outing, cam = old && { pos: old.stage.camera.position.clone(), zoom: old.stage.camera.zoom, target: old.stage.controls.target.clone() };
  let next;
  try {
    next = E.createIslandView($("#stage"), { islands: idx.ISLANDS, latitude: 47.4 });
    showIsland(next);
  } catch (e) {
    next?.dispose();
    return showError(`Building the island failed${why ? ` (after saving ${why})` : ""}`, e);
  }
  old?.dispose();
  outing = next;
  if (cam) { outing.stage.camera.position.copy(cam.pos); outing.stage.camera.zoom = cam.zoom; outing.stage.camera.updateProjectionMatrix(); outing.stage.controls.target.copy(cam.target); }
  view();
  addClicks();
  await builder();
  stepsPanel();
  hideError();
  status(true, why ? `Rebuilt ${new Date().toLocaleTimeString()} · ${why}` : "Ready");
}
const kindsOf = () => (S.who === "none" ? [] : CAST[S.who] ? [CAST[S.who].id] : CAST.map((c) => c.id));
function showIsland(o = outing) {
  o.show(S.island, kindsOf(), looksOf());
  time(o);
  save();
  routes(o);
}
function time(o = outing) {
  const d = new Date();
  d.setHours(Math.floor(S.hour), Math.round((S.hour % 1) * 60), 0, 0);
  o.setTime(S.now ? null : d);
  const h = S.now ? new Date() : d;
  $("#clock").textContent = h.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + (S.now ? " (now)" : "");
}

// ── the panel ──
function panel(idx) {
  $("#island").innerHTML = list.map((x) => `<option value="${x.id}" ${x.id === S.island ? "selected" : ""}>${esc(`${pic(x)} ${x.label}`)}</option>`).join("");
  const acts = idx.shownFor?.(S.island);
  $("#islandInfo").innerHTML = `File: <code>${esc(ISL)}/${esc(S.island)}.json</code> · <a href="${vscode(server.root, `${ISL}/${S.island}.json`, 1)}">open in VS Code</a>`
    + (acts ? `<br>Shown for: ${acts.length ? acts.map(esc).join(", ") : `nothing yet (see ${esc(ISL)}/index.js)`}` : "");
  for (const b of document.querySelectorAll("#who button")) b.classList.toggle("on", b.dataset.who === S.who);
  $("#hour").value = S.hour; $("#now").checked = S.now; $("#free").checked = S.free; $("#grid").checked = S.grid; $("#pause").checked = S.pause;
  $("#routes").checked = S.routes; $("#stepNames").checked = S.stepNames;
}
let grid = null;
function view() {
  const { controls, scene } = outing.stage;
  if (S.free) Object.assign(controls, { minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity, minPolarAngle: 0.05, maxPolarAngle: Math.PI / 2 + 0.3, enablePan: true, minZoom: 0.3, maxZoom: 10 });
  if (!grid || grid.parent !== scene) {
    grid = new THREE.Group();
    const fine = new THREE.GridHelper(6, 60, "#C9BCA4", "#E6DCC8"), main = new THREE.GridHelper(6, 6, "#9C8B70", "#9C8B70");
    fine.position.y = main.position.y = 0.015;
    grid.add(fine, main, new THREE.AxesHelper(1.2));
    scene.add(grid);
  }
  grid.visible = S.grid;
  outing.setPaused(S.pause);
}
function pick(id) { S.island = id; S.item = null; S.step = null; $("#island").value = id; showIsland(); panelInfo(); builder().then(stepsPanel); }
const panelInfo = () => loadFile(version, `${ISL}/index.js`).then(panel);
$("#island").addEventListener("change", (e) => pick(e.target.value));
document.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => step(Number(b.dataset.step))));
function step(d) { const i = list.findIndex((x) => x.id === S.island); pick(list[(i + d + list.length) % list.length].id); }
addEventListener("keydown", (e) => {
  if (e.target.matches("select, input")) return;
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); step(e.key === "ArrowRight" ? 1 : -1); }
});
$("#who").addEventListener("click", (e) => { const b = e.target.closest("[data-who]"); if (!b) return; S.who = b.dataset.who; load("who's there"); });
$("#hour").addEventListener("input", (e) => { S.hour = Number(e.target.value); S.now = false; $("#now").checked = false; time(); save(); });
$("#now").addEventListener("change", (e) => { S.now = e.target.checked; time(); save(); });
$("#free").addEventListener("change", (e) => { S.free = e.target.checked; save(); load("camera"); });
$("#grid").addEventListener("change", (e) => { S.grid = e.target.checked; view(); save(); });
$("#pause").addEventListener("change", (e) => { S.pause = e.target.checked; view(); save(); });
$("#resetCam").addEventListener("click", () => outing?.reset());
$("#routes").addEventListener("change", (e) => { S.routes = e.target.checked; save(); routes(); });
$("#stepNames").addEventListener("change", (e) => { S.stepNames = e.target.checked; save(); routes(); });

// ── routes: each person's routine drawn on the island (lines = where they go, dots = where they stay) ──
const COLORS = ["#3D6FC4", "#C95C93"], LOCAL = "#2E7D4F", WHO = { ...Object.fromEntries(CAST.map((c) => [c.id, pic(c, "user")])), local: ":user:" };
let overlay = null, labels = [];
const flat = (color) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
const islandGroup = (o) => o.island()?.g || null; // the island's own group g (its 0, 0, 0 = the middle of its ground)
function routes(o = outing) {
  if (overlay) { overlay.parent?.remove(overlay); overlay.traverse((x) => { x.geometry?.dispose(); x.material?.dispose?.(); }); overlay = null; }
  labels = [];
  const blocked = [];
  const kinds = kindsOf(), def = cur?.idx.ISLANDS[S.island], g = o && islandGroup(o);
  if (S.routes && def && g) {     // (the locals' routes show even when we're not there)
    overlay = new THREE.Group();
    overlay.userData.overlay = true;
    g.add(overlay);
    o.stage.scene.updateMatrixWorld(true);
    // what's solid: the island and its locals; not the two of us, not the overlay
    const solid = [];
    const shown = (x) => { for (let y = x; y; y = y.parent) if (!y.visible) return false; return true; };
    const walkers = new Set((g.userData.locals || []).filter((l) => l.walker).map((l) => l.c.root));
    const movingLocal = (x) => { for (let y = x; y; y = y.parent) if (walkers.has(y)) return true; return false; };
    g.traverse((x) => { if (x.isMesh && shown(x) && !isOverlay(x) && !isCast(x.userData.character) && !movingLocal(x)) solid.push(x); });
    const solo = kinds.length < 2;
    kinds.forEach((kind, n) => {
      let steps;
      // the same steps the engine uses: the island's steps (data), else its routine() code, else standing
      try { steps = cur.kit.routineOf(def, { n, solo }); } catch (e) { return showError(`routine() failed for the ${kind}`, e); }
      draw(kind, n, steps, COLORS[n]);
    });
    // the locals: a routine (green, like ours), or one thing on the spot (a green dot with what they do)
    (g.userData.locals || []).forEach((l, k) => {
      if (l.walker) return draw("local", k, l.walker.steps, LOCAL, l);
      if (!l.act) return;
      const { x, y, z } = l.c.root.position;
      dot(overlay, x, y + 0.04, z, 0.06, LOCAL, { kind: "local", n: k, i: 0, st: { at: [x, z, y], act: l.act, wait: Infinity, pose: l.pose, face: l.c.root.rotation.y, src: l.c.root.userData.src }, local: l });
      if (S.stepNames) labels.push({ x, y: y + 0.3, z, text: `${WHO.local} ${l.act}`, color: LOCAL });
    });
    function draw(kind, n, steps, color, local = null) {
      const pos = steps.map((st) => { const [x, z, y] = st.to || st.at; return [x, y, z]; });
      // (the walks along the walking network, put in between two stays: a line, no step of their own)
      const own = steps.map((st, i) => steps.slice(0, i).filter((s) => !s.via).length);
      steps.forEach((st, k) => {
        const i = own[k];
        const [x, y, z] = pos[k], [nx, ny, nz] = pos[(k + 1) % pos.length];
        const hit = steps.length > 1 && rayHit(solid, g, [x, y, z], [nx, ny, nz]);
        if (hit) blocked.push(`${WHO[kind]} ${st.via ? `walking to step ${i + 1}` : `step ${i + 1} → the next`}: runs into ${sourceOf(hit.object) || "something"}`);
        line(overlay, [x, y + 0.04, z], [nx, ny + 0.04, nz], hit ? "#E0473A" : color);
        if (st.via) return;
        const tag = { kind, n, i, st, local };
        if (st.at) {   // a stay: a dot, and which way they look
          dot(overlay, x, y + 0.04, z, 0.07, color, tag);
          if (st.face != null) {
            const tip = [x + Math.sin(st.face) * 0.3, y + 0.04, z + Math.cos(st.face) * 0.3];
            line(overlay, [x, y + 0.04, z], tip, color);
            dot(overlay, ...tip, 0.03, color, tag);
          }
          if (S.stepNames) labels.push({ x, y: y + 0.25, z, text: `${WHO[kind]} ${i + 1} · ${st.act} · ${st.wait}s${st.pose && st.pose !== "stand" ? ` · ${st.pose}` : ""}`, color });
        } else {       // a go: a small dot where they head
          dot(overlay, x, y + 0.04, z, 0.035, color, tag);
          if (S.stepNames && st.act !== "walk") labels.push({ x, y: y + 0.15, z, text: `${WHO[kind]} ${i + 1} · ${st.act}`, color });
        }
      });
    }
  }
  $("#blocked").hidden = !blocked.length;
  $("#blocked").innerHTML = blocked.map((t) => `<li>${esc(t)}</li>`).join("");
  $("#labels").innerHTML = labels.map((l) => `<span style="background:${l.color};color:#FFF">${esc(l.text)}</span>`).join("");
}
const isOverlay = (o) => { for (let x = o; x; x = x.parent) if (x.userData.overlay) return true; return false; };
// a straight move from a to b runs into something? Two rays, at knee and chest height, leaving out 35 cm at each
// end (where they sit down, or stand right next to something on purpose).
function rayHit(solid, g, a, b) {
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
  if (len < 0.75) return null;
  for (const h of [0.3, 0.9]) {
    const from = g.localToWorld(new THREE.Vector3(a[0], a[1] + h, a[2])), to = g.localToWorld(new THREE.Vector3(b[0], b[1] + h, b[2]));
    const dir = to.clone().sub(from), d = dir.length();
    const ray = new THREE.Raycaster(from, dir.normalize(), 0.35, d - 0.35);
    const hit = ray.intersectObjects(solid, false)[0];
    if (hit) return hit;
  }
  return null;
}
function line(parent, a, b, color) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
  l.renderOrder = 20;
  parent.add(l);
}
function dot(parent, x, y, z, r, color, step) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), flat(color));
  m.position.set(x, y, z);
  m.renderOrder = 21;
  m.userData.step = step;
  parent.add(m);
}
const v3 = new THREE.Vector3();
(function placeLabels() {
  requestAnimationFrame(placeLabels);
  if (!outing || !overlay || !labels.length) return;
  const r = outing.stage.renderer.domElement.getBoundingClientRect(), spans = $("#labels").children;
  labels.forEach((l, i) => {
    if (!spans[i]) return;
    v3.set(l.x, l.y, l.z); overlay.localToWorld(v3); v3.project(outing.stage.camera);
    spans[i].style.left = `${((v3.x + 1) / 2) * r.width}px`;
    spans[i].style.top = `${((1 - v3.y) / 2) * r.height}px`;
  });
})();

// ── click: which line made it ──
let box = null;
function addClicks() {
  const el = outing.stage.renderer.domElement;
  let down = null;
  el.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
  el.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const r = el.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), outing.stage.camera);
    const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; }; // (other islands stay built, hidden)
    if (stepsClick(ray)) return;
    if (builderClick(ray)) return;
    const step = overlay && ray.intersectObject(overlay, true).find((h) => h.object.userData.step);
    if (step) return showStep(step.object.userData.step);
    const hit = ray.intersectObjects(outing.stage.scene.children, true).find((h) => h.object.isMesh && shown(h.object) && !(h.object.parent?.isGridHelper) && !isOverlay(h.object));
    showPick(hit);
  });
}
function showStep({ kind, n, i, st, local }) {
  if (box) { box.parent?.remove(box); box.dispose(); box = null; }
  const el = $("#pick"), [file, line] = (st.src || "").split(":");
  const f = (v) => (+v).toFixed(2).replace(/^-?0\.00$/, "0"), [x, z, y] = st.to || st.at;
  const call = st.to ? `go(…, "${esc(st.act)}")` : `stay(${st.wait} s, …, "${esc(st.act)}"${st.pose && st.pose !== "stand" ? `, "${esc(st.pose)}"` : ""})`;
  el.innerHTML = `<button class="x" aria-label="Close">×</button>
    <b>${WHO[kind]} ${kind === "local" ? (st.wait === Infinity ? "A local, all the time" : `A local, step ${i + 1}`) : `${esc(castOf(kind)?.label || kind)} (n = ${n}), step ${i + 1}`}</b>: <code>${st.wait === Infinity ? `npc(…, { act: "${esc(st.act)}" })` : call}</code><br>
    ${st.src ? `<b>${esc(file.replace(IN_ISL, ""))}, line ${line}</b> · <a href="${vscode(server.root, file, line)}">open in VS Code</a><br>` : ""}
    <span class="hint">At x <code>${f(x)}</code>, z <code>${f(z)}</code>${y ? `, height <code>${f(y)}</code>` : ""}${st.face != null ? `, facing <code>${f(st.face)}</code>` : ""}.</span>`;
  el.hidden = false;
  el.querySelector(".x").onclick = () => { el.hidden = true; };
}
function showPick(hit) {
  if (box) { box.parent?.remove(box); box.dispose(); box = null; }
  const el = $("#pick");
  if (!hit) { el.hidden = true; return; }
  const o = hit.object, src = sourceOf(o);
  box = new THREE.BoxHelper(o, "#24459A");
  outing.stage.scene.add(box);
  const who = o.userData.character;
  const f = (v) => v.toFixed(2).replace(/^-?0\.00$/, "0");
  // coordinates on the island = in its own group g (scene → root → outer, which bobs → g → …)
  const up = []; for (let x = o; x; x = x.parent) up.push(x);
  const g = up[up.length - 4] || o;
  const onIsland = g.worldToLocal(hit.point.clone());
  const [file, line] = src ? src.split(":") : [];
  el.innerHTML = `<button class="x" aria-label="Close">×</button>
    ${src ? `<b>${esc(file.replace(IN_ISL, ""))}, line ${line}</b> · <a href="${vscode(server.root, file, line)}">open in VS Code</a>`
      : isCast(who) ? `<b>${esc(castOf(who).label)}</b>: where they go is the island's steps (or its <code>routine()</code>)`
      : `<b>Made by the engine</b> (${esc(config.engine)}/scene/view.js), not by the island`}<br>
    <span class="hint">On the island you clicked at x <code>${f(onIsland.x)}</code>, z <code>${f(onIsland.z)}</code>, height y <code>${f(onIsland.y)}</code>
    (the numbers build() and routine() use).</span>`;
  el.hidden = false;
  el.querySelector(".x").onclick = () => showPick(null);
}
setInterval(() => box?.update(), 100);
setInterval(() => { if (S.now && outing) time(); }, 30e3);

// ── :brick-wall: the builder: place assets (the asset library) on an island, move / turn / change them; saved as the island's
// `layout` (and `ground`) through engine/server.mjs, then the island rebuilds like after any save ──
let mover = null, assets = null, placing = null;
const undoB = createUndo((n) => { $("#buildUndo").disabled = !n; });
const fileOfIsland = () => `${ISL}/${S.island}.json`;
const defNow = () => cur?.idx.ISLANDS[S.island];
// the latest layout: what we last saved, until the rebuilt island has it (a quick second edit mustn't start from an old one)
let pending = null;
const layoutNow = () => {
  if (pending && JSON.stringify(defNow()?.layout || []) === JSON.stringify(pending.layout)) pending = null;
  return structuredClone(pending && pending.island === S.island ? pending.layout : defNow()?.layout || []);
};
const r3 = (v) => Math.round(v * 1000) / 1000;
async function saveLayout(layout, what) {
  const before = layoutNow();
  pending = { island: S.island, layout: structuredClone(layout) };
  try {
    await saveProps(fileOfIsland(), { layout });
    undoB.push({ file: fileOfIsland(), props: { layout: before.length ? before : null } });
    status(true, `Saved ${S.island}.json · ${what}`);
  } catch (e) { showError(`Couldn't save ${S.island}.json`, e); }
}
async function builder(kitMod) {
  // the asset library, not the worn ones; settings as the island gets them (Size for the shape ones)
  assets = cur.E.LIBRARY.filter((a) => !a.wear)
    .map((a) => ({ ...a, group: a.group || "made", params: cur.kit.paramsDef(a) }));
  $("#build").checked = S.build;
  $("#buildSnap").checked = S.snap !== false;
  $("#buildBox").hidden = !S.build;
  for (const b of document.querySelectorAll("#buildMode button")) b.classList.toggle("on", b.dataset.mode === (S.bmode || "translate"));
  // the palette, by group
  const groups = {};
  for (const a of assets) (groups[a.group] ||= []).push(a);
  $("#palette").innerHTML = Object.values(groups).flat().map((a) => `<button data-asset="${a.id}" class="${placing === a.id ? "on" : ""}" title="${esc(a.label)}"><span>${pic(a, "box")}</span><small>${esc(a.label)}</small></button>`).join("");
  // the ground (islands made in the builder have one; code islands make their own)
  const def = defNow();
  $("#groundBox").innerHTML = def?.ground ? `<div class="prm"><label>Ground</label>
      <select id="gShape">${["disc", "hex", "blob", "square", "long"].map((s) => `<option ${def.ground.shape === s ? "selected" : ""}>${s}</option>`).join("")}</select>
      <input type="color" id="gColor" value="${esc(def.ground.color || "#8FBF6A")}"></div>` : `<p class="hint">This island draws its own ground in its code: what you place goes on top (its <code>layout</code>).</p>`;
  // the gizmo, on the new scene
  mover?.dispose();
  mover = createMover({ camera: outing.stage.camera, dom: outing.stage.renderer.domElement, scene: outing.stage.scene, orbit: outing.stage.controls, onCommit: (o) => (o.userData.stepMarker ? commitStep(o) : commitItem(o)) });
  mover.setSnap(S.snap !== false);
  mover.setMode(S.bmode || "translate");
  selectItem(S.build ? S.item : null);
}
function itemGroup(i) {
  let found = null;
  islandGroup(outing)?.traverse((x) => { if (x.userData.layoutItem === i && x.parent === islandGroup(outing)) found = x; });
  return found;
}
function selectItem(i) {
  S.item = i ?? null; save();
  const g = i == null ? null : itemGroup(i), item = i == null ? null : layoutNow()[i];
  if (!g || !item || !S.build) { mover?.detach(); $("#itemBox").hidden = true; return; }
  if (placing) mover.detach(); else mover.attach(g);   // (no gizmo while placing: a click must place, not drag)
  const a = assets.find((x) => x.id === item.asset), p = { ...Object.fromEntries(Object.entries(a.params || {}).map(([k, v]) => [k, v.default])), ...(item.p || {}) };
  const row = (k, d) => {
    const v = p[k], id = `prm-${k}`;
    if (d.type === "number") return `<div class="prm"><label for="${id}">${esc(d.label)}</label><input type="range" id="${id}" data-k="${k}" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}"><output>${v}</output></div>`;
    if (d.type === "color") return `<div class="prm"><label for="${id}">${esc(d.label)}</label><input type="color" id="${id}" data-k="${k}" value="${esc(v)}"><output></output></div>`;
    if (d.type === "bool") return `<div class="prm"><label for="${id}">${esc(d.label)}</label><input type="checkbox" id="${id}" data-k="${k}" ${v ? "checked" : ""}><output></output></div>`;
    if (d.type === "select") return `<div class="prm"><label for="${id}">${esc(d.label)}</label><select id="${id}" data-k="${k}">${d.options.map((o) => `<option ${o === v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select><output></output></div>`;
    return `<div class="prm"><label for="${id}">${esc(d.label)}</label><input type="text" id="${id}" data-k="${k}" value="${esc(v)}"><output></output></div>`;
  };
  $("#itemBox").innerHTML = `<b>${pic(a, "box")} ${esc(a.label)}</b> <span class="hint">· item ${i + 1} · <a href="${vscode(server.root, `${dirOf("assets")}/${a.id}.${a.build ? "js" : "json"}`, 1)}">its asset file</a></span>
    ${Object.entries(a.params || {}).map(([k, d]) => row(k, d)).join("")}
    <div class="row"><button class="btn" id="itemCopy">⧉ Copy</button><button class="btn" id="itemDelete">:trash: Delete <kbd>Del</kbd></button></div>`;
  $("#itemBox").hidden = false;
}
function commitItem(g) {
  const i = g.userData.layoutItem, layout = layoutNow(), item = layout[i];
  if (!item) return;
  let turn = g.rotation.y % (2 * Math.PI);
  if (turn > Math.PI) turn -= 2 * Math.PI;
  if (turn < -Math.PI) turn += 2 * Math.PI;
  Object.assign(item, { x: r3(g.position.x), z: r3(g.position.z) });
  if (Math.abs(g.position.y) > 1e-3) item.y = r3(g.position.y); else delete item.y;
  if (Math.abs(turn) > 1e-3) item.turn = r3(turn); else delete item.turn;
  saveLayout(layout, `moved item ${i + 1}`);
}
let paramTimer = 0;
$("#itemBox").addEventListener("input", (e) => {
  const k = e.target.dataset.k;
  if (!k) return;
  const v = e.target.type === "checkbox" ? e.target.checked : e.target.type === "range" ? Number(e.target.value) : e.target.value;
  if (e.target.type === "range") e.target.nextElementSibling.textContent = v;
  clearTimeout(paramTimer);
  paramTimer = setTimeout(() => {                    // (sliders: save when they stop for a moment)
    const layout = layoutNow(), item = layout[S.item];
    if (!item) return;
    item.p = { ...(item.p || {}), [k]: v };
    saveLayout(layout, `${k} of item ${S.item + 1}`);
  }, e.target.type === "range" || e.target.type === "text" ? 350 : 0);
});
$("#itemBox").addEventListener("click", (e) => {
  if (e.target.closest("#itemDelete")) return deleteItem();
  if (e.target.closest("#itemCopy")) {
    const layout = layoutNow(), item = structuredClone(layout[S.item]);
    item.x = r3(item.x + 0.4); item.z = r3(item.z + 0.4);
    layout.push(item);
    S.item = layout.length - 1;
    saveLayout(layout, "copied");
  }
});
function deleteItem() {
  if (S.item == null) return;
  const layout = layoutNow();
  layout.splice(S.item, 1);
  S.item = null; save();
  mover?.detach();
  saveLayout(layout, "deleted");
}
$("#groundBox").addEventListener("change", (e) => {
  const def = defNow();
  if (!def?.ground) return;
  const ground = { ...def.ground, shape: $("#gShape").value, color: $("#gColor").value.toUpperCase() };
  saveProps(fileOfIsland(), { ground }).then(() => status(true, "Saved the ground"), (err) => showError("Couldn't save", err));
});
$("#palette").addEventListener("click", (e) => {
  const b = e.target.closest("[data-asset]");
  if (!b) return;
  placing = placing === b.dataset.asset ? null : b.dataset.asset;
  for (const x of document.querySelectorAll("#palette button")) x.classList.toggle("on", x.dataset.asset === placing);
  selectItem(S.item);                                 // the gizmo goes while placing, and comes back after
  const a = assets.find((x) => x.id === placing);
  $("#buildHint").innerHTML = placing ? `Click the island to put the <b>${pic(a, "box")} ${esc(a.label)}</b> there (<kbd>Esc</kbd>: stop).` : "Pick something above, then click the island to put it there.";
});
$("#build").addEventListener("change", (e) => { S.build = e.target.checked; save(); $("#buildBox").hidden = !S.build; selectItem(S.build ? S.item : null); });
$("#buildSnap").addEventListener("change", (e) => { S.snap = e.target.checked; save(); mover?.setSnap(S.snap); });
$("#buildMode").addEventListener("click", (e) => {
  const b = e.target.closest("[data-mode]");
  if (!b) return;
  S.bmode = b.dataset.mode; save();
  mover?.setMode(S.bmode);
  for (const x of document.querySelectorAll("#buildMode button")) x.classList.toggle("on", x.dataset.mode === S.bmode);
});
async function undoBuild() {
  try { if (await undoB.undo()) status(true, "Undone"); } catch (e) { showError("Couldn't undo", e); }
}
$("#buildUndo").addEventListener("click", undoBuild);
addEventListener("keydown", (e) => {
  if (!S.build || e.target.matches?.("input, select, textarea")) return;
  if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); return undoBuild(); }
  if (e.key === "Escape") { placing = null; for (const x of document.querySelectorAll("#palette button")) x.classList.remove("on"); selectItem(null); $("#buildHint").textContent = "Pick something above, then click the island to put it there."; }
  if (e.key === "Delete" || e.key === "Backspace") deleteItem();
  if (e.key === "w" || e.key === "g" || e.key === "r") {
    S.bmode = e.key === "r" ? "rotate" : "translate"; save();
    for (const x of document.querySelectorAll("#buildMode button")) x.classList.toggle("on", x.dataset.mode === S.bmode);
  }
});
// a click in build mode: place what's picked, or pick a placed thing. → true if it was the builder's click
function builderClick(ray) {
  if (!S.build) return false;
  if (!placing && mover?.busy()) return true;        // the end of a drag, not a click
  const g = islandGroup(outing);
  if (!g) return false;
  const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  const isUs = (o) => isCast(o.userData.character);
  const hits = ray.intersectObject(g, true).filter((h) => h.object.isMesh && shown(h.object) && !isOverlay(h.object) && !isUs(h.object));
  const hit = hits[0];
  if (placing) {
    // on the ground or on top of something, never on a character standing in the way
    const at = hits.find((h) => !h.object.userData.character);
    if (!at) return true;
    hit.point.copy(at.point);
    const p = g.worldToLocal(hit.point.clone()), a = assets.find((x) => x.id === placing);
    const item = { asset: placing, x: r3(p.x), z: r3(p.z) };
    if (a.params?.look) item.p = { look: Math.floor(Math.random() * 100) };   // a different local each time
    const layout = layoutNow();
    layout.push(item);
    S.item = layout.length - 1; save();
    saveLayout(layout, `placed a ${a.label.toLowerCase()}`);
    return true;
  }
  let i = null;
  for (let x = hit?.object; x && x !== g; x = x.parent) if (x.userData.layoutItem != null && x.parent === g) i = x.userData.layoutItem;
  selectItem(i);
  return i != null;
}
$("#newIsland").addEventListener("click", async () => {
  const label = prompt("The new island's name (shown in the workshop), e.g. Picnic:");
  if (!label) return;
  const id = (label.normalize("NFD").replace(/[^\w\s]/g, "").trim().replace(/\s+(\w)/g, (_, c) => c.toUpperCase()).replace(/^\w/, (c) => c.toLowerCase()) || "island").slice(0, 30);
  const emoji = prompt("An emoji for it (or nothing: the island icon):", "") || "";
  try {
    const r = await fetch("/__new", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "island", id, ...(emoji ? { badge: { emoji } } : {}), label }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    S.island = id; S.build = true; S.item = null; save();
    status(true, `New island: ${dirOf("islands")}/${id}.json`);
  } catch (e) { showError("Couldn't make the island", e); }
});

// ── :footprints: our steps, edited in 3D: the island's `steps` (and `steps2` for the second one) as data ──
const GO_ACTS = ["walk", "run", "swim", "bike", "climb"];
const STAY_ACTS = ["idle", "read", "eat", "dine", "sip", "toast", "type", "movie", "dance", "wave", "present", "play", "throw", "kick", "punch", "curl", "stretch", "yoga", "swim", "lounge", "sleep", "stir", "chop", "pour", "swing", "bikeStop"];
const POSES = ["stand", "chair", "sofa", "bed"];
let adding = null, pendingSteps = null, marker = null;
const keyOf = (n) => (n && defNow()?.steps2 ? "steps2" : "steps");
// the steps being edited (the last saved ones until the rebuilt island has them), written out: a stay with its
// spot's at, face, pose and y (saveSteps puts them back in the spots)
function stepsNow(n = S.who2 || 0) {
  const key = keyOf(n), def = defNow();
  let steps = def?.[key] || [], spots = def?.spots;
  if (pendingSteps && pendingSteps.island === S.island && pendingSteps.key === key) {
    if (JSON.stringify(steps) === JSON.stringify(pendingSteps.steps) && JSON.stringify(spots || {}) === JSON.stringify(pendingSteps.spots)) pendingSteps = null;
    else ({ steps, spots } = pendingSteps);
  }
  const where = cur.E.resolveScene({ ...def, spots }).spots;
  return structuredClone(steps).map((st) => {
    const sp = st.stay !== undefined && where[st.spot];
    if (!sp) return st;
    const out = { ...st, at: [sp.x, sp.z] };
    if (st.face == null && sp.face != null) out.face = sp.face;
    if (sp.pose !== "stand") out.pose = sp.pose;
    if (sp.y) out.y = sp.y;
    return out;
  });
}
async function saveSteps(written, what, key = keyOf(S.who2 || 0)) {
  const def = defNow(), before = structuredClone(def?.[key] || null), spotsBefore = structuredClone(def?.spots || null);
  const { list: steps, spots } = cur.E.splitStays(written, pendingSteps?.island === S.island ? pendingSteps.spots : def?.spots);
  pendingSteps = { island: S.island, key, steps: structuredClone(steps), spots: structuredClone(spots) };
  try {
    await saveProps(fileOfIsland(), { [key]: steps, spots });
    undoB.push({ file: fileOfIsland(), props: { [key]: before && before.length ? before : null, spots: spotsBefore } });
    status(true, `Saved ${S.island}.json · ${what}`);
  } catch (e) { showError(`Couldn't save ${S.island}.json`, e); }
}
function stepsPanel() {
  $("#stepsEdit").checked = !!S.stepsEdit;
  $("#stepsBox").hidden = !S.stepsEdit;
  if (!S.stepsEdit || !cur) return placeMarker();
  const def = defNow(), n = S.who2 || 0;
  for (const b of document.querySelectorAll("#stepsWho button")) b.classList.toggle("on", Number(b.dataset.who2) === n);
  const hasSteps = !!def?.steps?.length;
  if (!hasSteps && def?.routine) {
    $("#stepsInfo").innerHTML = `This island's steps are <b>code</b> (its <code>routine()</code>). <button class="btn" id="convert">Make them editable here</button>
      <br>(They're copied into <code>steps</code>; the code is then not used, and you can delete it.)`;
    $("#stepsList").innerHTML = "";
    return placeMarker();
  }
  const own = n === 1 && def?.steps2;
  $("#stepsInfo").innerHTML = n === 1 && !own
    ? `The second one does the <b>same steps</b>, starting halfway. <button class="btn" id="ownSteps">Give them their own</button>`
    : hasSteps ? `<code>${keyOf(n)}</code> in ${esc(S.island)}.json` : "No steps yet: add some with the buttons below.";
  const steps = stepsNow(n);
  $("#stepsList").innerHTML = steps.map((s, i) => {
    const on = i === S.step, what = s.go ? `➜ go${s.act && s.act !== "walk" ? ` (${s.act})` : ""}` : `● ${s.act || "idle"} · ${s.stay} s${s.pose && s.pose !== "stand" ? ` · ${s.pose}` : ""}`;
    const opt = (list, v) => list.map((a) => `<option ${a === v ? "selected" : ""}>${a}</option>`).join("");
    const edit = !on ? "" : s.go
      ? `<div class="prm"><label>How</label><select data-f="act">${opt(GO_ACTS, s.act || "walk")}</select><output></output></div>`
      : `<div class="prm"><label>Doing</label><select data-f="act">${opt([...new Set([...STAY_ACTS, ...cur.moves])], s.act || "idle")}</select><output></output></div>
         <div class="prm"><label>Seconds</label><input type="range" data-f="stay" min="0.5" max="60" step="0.5" value="${s.stay}"><output>${s.stay}</output></div>
         <div class="prm"><label>Pose</label><select data-f="pose">${opt(POSES, s.pose || "stand")}</select><output></output></div>`;
    const tools = `<span style="display:flex;gap:3px"><button class="step" data-op="up" title="Earlier">↑</button><button class="step" data-op="down" title="Later">↓</button><button class="step" data-op="del" title="Delete">✕</button></span>`;
    return `<li data-i="${i}" style="cursor:pointer;${on ? "background:#E7ECF8;border-radius:7px;padding:4px 6px" : ""}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><span>${what}</span>${on ? tools : ""}</div>
      ${on ? `<div style="display:grid;gap:4px;margin-top:4px">${edit}</div>` : ""}</li>`;
  }).join("");
  $("#stepsHint").innerHTML = adding ? `Click the island where they should <b>${adding === "go" ? "go" : "stay"}</b> (after step ${S.step != null ? S.step + 1 : steps.length}). <kbd>Esc</kbd>: stop.` : "They go through the steps in order, then start again.";
  placeMarker();
}
// the gizmo holds an invisible marker at the chosen step: moving it moves the step, turning it changes where they look
function placeMarker() {
  const g = outing && islandGroup(outing);
  if (marker) { marker.parent?.remove(marker); marker = null; }
  if (!S.stepsEdit || S.step == null || !g) { if (mover?.object?.userData.stepMarker) mover.detach(); return; }
  const st = stepsNow()[S.step];
  if (!st) return;
  const [x, z] = st.go || st.at;
  marker = new THREE.Group();
  marker.userData.stepMarker = true;
  marker.userData.overlay = true;
  marker.position.set(x, st.y || 0, z);
  marker.rotation.y = st.face || 0;
  g.add(marker);
  mover?.attach(marker, { turn: !!st.stay || st.face != null });
}
function commitStep(m) {
  const steps = stepsNow(), st = steps[S.step];
  if (!st) return;
  const r = (v) => Math.round(v * 1000) / 1000;
  const xz = [r(m.position.x), r(m.position.z)];
  if (st.go) st.go = xz; else st.at = xz;
  if (Math.abs(m.position.y) > 1e-3) st.y = r(m.position.y); else delete st.y;
  if (mover.mode === "rotate") {
    let f = m.rotation.y % (2 * Math.PI);
    if (f > Math.PI) f -= 2 * Math.PI;
    if (f < -Math.PI) f += 2 * Math.PI;
    st.face = r(f);
  }
  saveSteps(steps, `moved step ${S.step + 1}`);
}
$("#stepsEdit").addEventListener("change", (e) => {
  S.stepsEdit = e.target.checked;
  if (S.stepsEdit) { S.routes = true; $("#routes").checked = true; S.build = false; $("#build").checked = false; $("#buildBox").hidden = true; mover?.detach(); }
  S.step = null; adding = null; save(); routes(); stepsPanel();
});
$("#stepsWho").addEventListener("click", (e) => {
  const b = e.target.closest("[data-who2]");
  if (!b) return;
  S.who2 = Number(b.dataset.who2); S.step = null; save(); stepsPanel();
});
$("#stepsInfo").addEventListener("click", async (e) => {
  const def = defNow();
  if (e.target.id === "convert") {
    // today's code routine, written out as steps (both together; with a separate list for the second if it differs)
    const one = cur.kit.routineOf({ routine: def.routine.bind(def) }, { n: 0, solo: false }).map(cur.kit.toData);
    const two = cur.kit.routineOf({ routine: def.routine.bind(def) }, { n: 1, solo: false }).map(cur.kit.toData);
    await saveSteps(one, "steps from its routine()", "steps");
    if (JSON.stringify(one) !== JSON.stringify(two)) await saveSteps(two, "the second one's steps", "steps2");
  }
  if (e.target.id === "ownSteps") await saveSteps(stepsNow(0), "the second one's own steps", "steps2");
});
$("#stepsList").addEventListener("click", (e) => {
  const li = e.target.closest("li[data-i]");
  if (!li) return;
  const i = Number(li.dataset.i), op = e.target.dataset.op;
  if (!op) { if (S.step !== i) { S.step = i; save(); stepsPanel(); } return; }
  const steps = stepsNow();
  if (op === "del") { steps.splice(i, 1); S.step = null; }
  if (op === "up" && i > 0) { [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]]; S.step = i - 1; }
  if (op === "down" && i < steps.length - 1) { [steps[i + 1], steps[i]] = [steps[i], steps[i + 1]]; S.step = i + 1; }
  save();
  saveSteps(steps, op === "del" ? `deleted step ${i + 1}` : `moved step ${i + 1} ${op}`);
});
let stepTimer = 0;
$("#stepsList").addEventListener("input", (e) => {
  const f = e.target.dataset.f;
  if (!f) return;
  const v = f === "stay" ? Number(e.target.value) : e.target.value;
  if (f === "stay") e.target.nextElementSibling.textContent = v;
  clearTimeout(stepTimer);
  stepTimer = setTimeout(() => {
    const steps = stepsNow(), st = steps[S.step];
    if (!st) return;
    if (f === "pose" && v === "stand") delete st.pose; else st[f] = v;
    if (f === "act" && v === (st.go ? "walk" : "idle")) delete st.act;
    saveSteps(steps, `${f} of step ${S.step + 1}`);
  }, f === "stay" ? 350 : 0);
});
for (const [id, kind] of [["#addGo", "go"], ["#addStay", "stay"]]) {
  $(id).addEventListener("click", () => { adding = adding === kind ? null : kind; mover?.detach(); stepsPanel(); });
}
addEventListener("keydown", (e) => {
  if (!S.stepsEdit || e.target.matches?.("input, select, textarea")) return;
  if (e.key === "Escape") { adding = null; S.step = null; save(); stepsPanel(); }
  if ((e.key === "Delete" || e.key === "Backspace") && S.step != null) {
    const steps = stepsNow(); steps.splice(S.step, 1); const i = S.step; S.step = null; save();
    saveSteps(steps, `deleted step ${i + 1}`);
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); undoBuild(); }
});
// a click while editing steps: add a step where clicked, or pick a step's dot. → true if it was ours
function stepsClick(ray) {
  if (!S.stepsEdit) return false;
  if (!adding && mover?.busy()) return true;
  const g = islandGroup(outing);
  if (!g) return true;
  if (adding) {
    const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
    const at = ray.intersectObject(g, true).find((h) => h.object.isMesh && shown(h.object) && !isOverlay(h.object) && !h.object.userData.character);
    if (!at) return true;
    const p = g.worldToLocal(at.point.clone()), r = (v) => Math.round(v * 1000) / 1000;
    const steps = stepsNow(), i = S.step != null ? S.step + 1 : steps.length;
    const st = adding === "go" ? { go: [r(p.x), r(p.z)] } : { stay: 4, at: [r(p.x), r(p.z)], act: "idle", face: Math.PI / 4 };
    if (p.y > 0.05) st.y = r(p.y);
    steps.splice(i, 0, st);
    S.step = i; adding = null; save();
    saveSteps(steps, `added step ${i + 1}`);
    return true;
  }
  const hit = overlay && ray.intersectObject(overlay, true).find((h) => h.object.userData.step && h.object.userData.step.kind !== "local");
  if (hit) { const t = hit.object.userData.step; S.who2 = t.n; S.step = t.i; save(); stepsPanel(); }
  return true;
}

await load();
// for automated tests of this page (dev only)
window.__dev = { get outing() { return outing; }, get mover() { return mover; }, get def() { return defNow(); }, selectItem, commitItem, builderClick, pick, commitStep, get marker() { return marker; }, stepsNow };
