// The animation workshop (npm run dev → engine/workshops/moves.html): animations as key poses, made with the mouse.
// A character plays the animation in a loop; the timeline shows its keys (◆). Click a key (or a joint: a key is made
// at the playhead) and bend the joints with the rings, or with the sliders. Every change is saved in the animation's
// file at once (engine/server.mjs, POST /__set). The player is the engine's own (character.js: basePose + playMove).
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { status, showError, hideError, connect, esc, vscode, dirOf, loadEngine } from "./common.js";
import { createMover, saveProps } from "./edit3d.js";

const $ = (s) => document.querySelector(s);
const KEY = "dev-moves";
const S = Object.assign({ move: null, key: null, base: "stand", speed: 1, animal: "cat", snap: true, conv: "dance" },
  (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
// how long one round of each code animation lasts (from its sines and cycles), for "make it editable"
const LOOPS = { eat: 4.55, dine: 8.33, type: 20, read: 15.7, movie: 5.56, stir: 1.57, chop: 0.7, sleep: 48.3, yoga: 16.67, swim: 6.28, bike: 0.9,
  run: 0.57, walk: 0.9, curl: 2.51, bikeStop: 10.47, punch: 0.79, throw: 1.43, play: 11.1, climb: 2.09, kick: 1.57, dance: 2.51, wave: 12.57,
  present: 8.98, pour: 5.24, stretch: 6.67, swing: 3.49, sip: 6.67, toast: 6.67, lounge: 2, idle: 20.94 };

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
const grid = new THREE.GridHelper(6, 30, "#C9BCA4", "#E6DCC8");
grid.position.y = 0.001;
scene.add(grid);
const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 100);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
const resetCam = () => { camera.position.set(2.2, 1.6, 3.4); controls.target.set(0, 0.75, 0); controls.update(); };
resetCam();
function resize() {
  const r = canvas.parentElement.getBoundingClientRect();
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

let dragging = false;
const mover = createMover({ camera, dom: canvas, scene, orbit: controls, onDrag: () => { dragging = true; }, onCommit: commitJoint, step: 0.01, turnStep: 5, space: "local" });

// ── The modules, fresh after each save ──
let C = null, LK = null, MV = null, version = 0;    // the engine: characters, looks, the animations
const server = connect((file) => load(file));
async function load(why) {
  const v = ++version;
  let mods;
  try {
    const E = await loadEngine(v);
    mods = [E, E, E];
  } catch (e) { return showError(`Couldn't load the animations${why ? ` (after saving ${why})` : ""}`, e); }
  if (v !== version) return;
  [C, LK, MV] = mods;
  if (!MV.MOVES[S.move]) { S.move = MV.MOVE_LIST[0]?.id || null; S.key = null; }
  refresh();
  panel();
  character();
  hideError();
  status(true, why ? `Rebuilt ${new Date().toLocaleTimeString()} · ${why}` : "Ready");
}

// ── What's being edited: the animation's loop and keys (the last ones saved, until the file has them) ──
let pending = null, work = null;
const undoList = [];
const fileOf = (id) => `${dirOf("moves")}/${id}.json`;
const defNow = () => MV?.MOVES[S.move] || null;
function data() {
  const d = defNow(), now = { loop: d?.loop || 2, keys: d?.keys || [] };
  if (pending && pending.id === S.move) {
    if (JSON.stringify(now) === JSON.stringify(pending.data)) pending = null;
    else return structuredClone(pending.data);
  }
  return structuredClone(now);
}
/** the working copy (what plays), worked out again after every change */
function refresh() {
  work = data();
  work.keys.sort((a, b) => a.at - b.at);
  if (S.key != null && !work.keys[S.key]) S.key = null;
  timeline();
  keyPanel();
}
async function saveData(d, what, sel = S.key) {
  const id = S.move, before = data();
  d.keys.sort((a, b) => a.at - b.at);
  if (JSON.stringify(before) === JSON.stringify(d)) return;
  pending = { id, data: structuredClone(d) };
  undoList.push({ id, data: before, key: S.key });
  if (undoList.length > 80) undoList.shift();
  $("#undo").disabled = false;
  S.key = sel; save();
  refresh();
  try {
    await saveProps(fileOf(id), d);
    status(true, `Saved ${id}.json · ${what}`);
  } catch (e) { showError(`Couldn't save ${id}.json`, e); }
}
async function doUndo() {
  const e = undoList.pop();
  $("#undo").disabled = !undoList.length;
  if (!e) return;
  if (S.move !== e.id) { S.move = e.id; panel(); }
  S.key = e.key; save();
  pending = { id: e.id, data: e.data };
  refresh();
  try { await saveProps(fileOf(e.id), e.data); status(true, `Undone · ${e.id}.json`); } catch (err) { showError("Couldn't undo", err); }
}

// ── The character, and something to sit or lie on ──
let holder = null, ch = null, seat = null;
const st = { seed: 0.3, blink: 2, twitch: 3, phase: 0 };
function character() {
  if (holder) { scene.remove(holder); holder.traverse((o) => o.geometry?.dispose()); }
  holder = new THREE.Group();
  scene.add(holder);
  const look = LK.normalizeLook({ ...LK.defaultLook("cat"), animal: S.animal, fur: undefined }, "cat");
  ch = C.buildCharacter(holder, "cat", look);
  ch.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  // the joints a click can pick (and how to bend them)
  ch.arms.forEach((a, j) => { a.shoulder.userData.joint = { name: "shoulder", j }; a.elbow.userData.joint = { name: "elbow", j }; });
  ch.legs.forEach((l, j) => { l.hip.userData.joint = { name: "hip", j }; l.knee.userData.joint = { name: "knee", j }; });
  ch.head.userData.joint = { name: "head" };
  ch.torso.userData.joint = { name: "torso" };
  ch.body.userData.joint = { name: "body" };
  if (selJoint) pickJoint(null);
  seatProp();
}
function seatProp() {
  if (seat) { scene.remove(seat); seat.traverse((o) => o.geometry?.dispose()); seat = null; }
  const size = { chair: [0.46, 0.46, 0.46, 0.12], sofa: [0.8, 0.5, 0.7, 0.18], bed: [1.0, 0.52, 2.0, -0.55] }[S.base];
  if (!size) return;
  const [w, h, d, z] = size;
  seat = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: "#C8B8A0", roughness: 0.9, transparent: true, opacity: 0.55 }));
  seat.position.set(0, h / 2, z);
  seat.receiveShadow = true;
  scene.add(seat);
}

// ── Playing: the app's own player on the working copy ──
let t = 0, playing = true, last = performance.now();
const at = () => (work?.keys[S.key] ? work.keys[S.key].at : t);
function poseAt(time) { return C.playMove(work, C.basePose(S.base), time, 0); }
(function tick() {
  requestAnimationFrame(tick);
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (ch && work) {
    if (playing) t = (t + dt * S.speed) % (work.loop || 2);
    if (!dragging) {
      for (const a of ch.arms) { a.shoulder.rotation.y = 0; a.elbow.rotation.y = a.elbow.rotation.z = 0; }
      for (const l of ch.legs) { l.hip.rotation.y = 0; l.knee.rotation.y = l.knee.rotation.z = 0; }
      ch.head.rotation.z = 0; ch.torso.rotation.y = ch.torso.rotation.z = 0;
      C.applyPose(ch, poseAt(playing ? t : at()), st, now / 1000, dt);
    }
    $("#head").style.left = `${((playing ? t : at()) / work.loop) * 100}%`;
    $("#time").textContent = `${(playing ? t : at()).toFixed(2)} s`;
  }
  controls.update();
  renderer.render(scene, camera);
})();
function setPlaying(on) {
  playing = on;
  if (on) { pickJoint(null); S.key = null; save(); keyPanel(); timeline(); }
  $("#play").textContent = on ? "⏸" : "▶";
}

// ── The side panel ──
function panel() {
  $("#move").innerHTML = (MV?.MOVE_LIST || []).map((m) => `<option value="${m.id}" ${m.id === S.move ? "selected" : ""}>${m.emoji} ${esc(m.label)}</option>`).join("");
  const def = defNow();
  $("#emoji").value = def?.emoji || "";
  $("#label").value = def?.label || "";
  $("#loop").value = work?.loop || 2;
  const made = new Set((MV?.MOVE_LIST || []).map((m) => m.id));
  $("#convAct").innerHTML = (C?.CODE_ACTS || []).filter((a) => !made.has(a)).map((a) => `<option ${a === S.conv ? "selected" : ""}>${a}</option>`).join("");
  $("#convLoop").value = LOOPS[$("#convAct").value] || 2;
  $("#moveInfo").innerHTML = def
    ? `${work.keys.length} keys · <a href="${vscode(server.root, fileOf(def.id), 1)}">open ${esc(def.id)}.json</a>. Anyone can do it as <code>${esc(def.id)}</code>${C?.CODE_ACTS.includes(def.id) ? " (instead of the code one)" : ""}.`
    : "No animations yet: ＋ New animation, or make a code one editable.";
  $("#animal").innerHTML = (LK?.ANIMALS || []).map((a) => `<option value="${a.id}" ${a.id === S.animal ? "selected" : ""}>${a.emoji || ""} ${esc(a.label || a.id)}</option>`).join("");
  $("#snap").checked = S.snap;
  mover.setSnap(S.snap);
  for (const b of document.querySelectorAll("#base button")) b.classList.toggle("on", b.dataset.base === S.base);
  for (const b of document.querySelectorAll("#speed button")) b.classList.toggle("on", Number(b.dataset.speed) === S.speed);
}
function timeline() {
  if (!work) return;
  const L = work.loop, step = L > 12 ? 2 : L > 5 ? 1 : L > 2 ? 0.5 : 0.1;
  let ticks = "";
  for (let x = 0; x <= L + 1e-6; x += step) ticks += `<i style="left:${(x / L) * 100}%"></i><span style="left:${(x / L) * 100}%">${+x.toFixed(1)}</span>`;
  $("#ticks").innerHTML = ticks;
  $("#keys").innerHTML = work.keys.map((k, i) => `<b data-i="${i}" class="${i === S.key ? "on" : ""}" style="left:${(k.at / L) * 100}%" title="Key ${i + 1} · ${k.at} s"></b>`).join("");
}
const NAMES = () => Object.keys(C.CHANNELS);
let shown = "";
function keyPanel() {
  const k = work?.keys[S.key];
  const sig = JSON.stringify([S.move, S.key, k, S.base]);
  if (sig === shown) return;
  shown = sig;
  if (!k) {
    $("#keyBox").innerHTML = `<p class="hint">${work?.keys.length ? "Click a ◆ on the timeline, or a joint on the character (a key is made where the playhead is)." : "No keys yet: pause, then click a joint, or ＋ Key here."}</p>`;
    return;
  }
  const now = C.basePose(S.base), p = poseAt(k.at);
  const rows = NAMES().map((name) => {
    const c = C.CHANNELS[name], on = k[name] !== undefined, v = on ? k[name] : C.channelOf(p, name, now);
    const r = (x) => Math.round(x * (c.step ? 100 : 1)) / (c.step ? 100 : 1);
    const slider = (x, j, side) => `<div class="sl"><span>${side}</span><input type="range" data-ch="${name}" data-j="${j}" min="${c.min}" max="${c.max}" step="${c.step || 1}" value="${r(x)}"><output>${r(x)}</output></div>`;
    return `<div class="ch ${on ? "" : "off"}"><label><input type="checkbox" data-on="${name}" ${on ? "checked" : ""}> ${esc(c.label)}</label>
      ${c.pair ? slider(v[0], 0, "R") + slider(v[1], 1, "L") : slider(v, -1, "")}</div>`;
  }).join("");
  $("#keyBox").innerHTML = `<div class="line">Key ${S.key + 1} of ${work.keys.length}, at (s) <input class="num" type="number" id="keyAt" min="0" step="0.05" value="${k.at}"></div>
    <div class="row"><button class="btn" data-op="copy">⧉ Copy to the playhead</button><button class="btn" data-op="mirror">⇋ Mirror</button><button class="btn" data-op="del">🗑</button></div>
    <p class="hint">Ticked = this key sets it; the others follow the keys around it (R / L = their right / left).</p>${rows}`;
}

// ── Editing keys ──
const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
const round = (name, v) => { const f = C.CHANNELS[name].step ? r3 : r1; return Array.isArray(v) ? v.map(f) : f(v); };
/** a new key at time tt: what plays there, for every joint the animation already moves (so nothing jumps) */
function keyAt(d, tt) {
  const p = C.playMove(d, C.basePose(S.base), tt, 0), base = C.basePose(S.base), k = { at: r3(tt) };
  const used = new Set(d.keys.flatMap((x) => Object.keys(x)).filter((n) => n !== "at"));
  for (const name of used) k[name] = round(name, C.channelOf(p, name, base));
  return k;
}
function addKey(tt = playing ? t : at()) {
  const d = data();
  const same = d.keys.findIndex((k) => Math.abs(k.at - tt) < 0.02);
  if (same >= 0) { setPlaying(false); S.key = same; save(); refresh(); return same; }
  const k = keyAt(d, tt);
  d.keys.push(k);
  d.keys.sort((a, b) => a.at - b.at);
  const i = d.keys.indexOf(k);
  setPlaying(false);
  saveData(d, `a key at ${k.at} s`, i);
  return i;
}
function keyOp(op) {
  const d = data(), k = d.keys[S.key];
  if (!k) return;
  const i = S.key;
  if (op === "del") { d.keys.splice(i, 1); return saveData(d, `deleted key ${i + 1}`, null); }
  if (op === "mirror") {
    for (const name of Object.keys(k)) {
      if (name === "at") continue;
      if (C.CHANNELS[name]?.pair) k[name] = [k[name][1], k[name][0]];
      if (name === "turn") k[name] = -k[name];
    }
    return saveData(d, `mirrored key ${i + 1}`);
  }
  if (op === "copy") {
    let tt = t;
    if (Math.abs(tt - k.at) < 0.05) tt = (k.at + d.loop / 4) % d.loop;
    const c = { ...structuredClone(k), at: r3(tt) };
    d.keys.push(c);
    d.keys.sort((a, b) => a.at - b.at);
    return saveData(d, `copied key ${i + 1} to ${c.at} s`, d.keys.indexOf(c));
  }
}
// sliders: the pose follows while dragging, saved when let go
$("#keyBox").addEventListener("input", (e) => {
  const name = e.target.dataset.ch;
  if (!name) return;
  e.target.nextElementSibling.textContent = e.target.value;
  const k = work.keys[S.key];
  setValue(k, name, Number(e.target.dataset.j), Number(e.target.value));   // (just the working copy: what plays)
  work = { ...work };                            // (the player keeps its tracks per animation object: a fresh one)
});
$("#keyBox").addEventListener("change", (e) => {
  const d = data(), k = d.keys[S.key];
  if (!k) return;
  if (e.target.dataset.ch) {
    setValue(k, e.target.dataset.ch, Number(e.target.dataset.j), Number(e.target.value), d);
    return saveData(d, `${e.target.dataset.ch} in key ${S.key + 1}`);
  }
  if (e.target.dataset.on) {
    const name = e.target.dataset.on;
    if (e.target.checked) { ensure(d, name); k[name] ??= round(name, C.channelOf(poseAt(k.at), name, C.basePose(S.base))); }
    else delete k[name];
    return saveData(d, `${name} ${e.target.checked ? "set" : "freed"} in key ${S.key + 1}`);
  }
  if (e.target.id === "keyAt") {
    k.at = Math.max(0, Math.min(d.loop - 0.01, r3(Number(e.target.value) || 0)));
    d.keys.sort((a, b) => a.at - b.at);
    return saveData(d, `key ${S.key + 1} moved to ${k.at} s`, d.keys.indexOf(k));
  }
});
function setValue(k, name, j, v, d = work) {
  ensure(d, name);
  if (j >= 0) k[name][j] = v; else k[name] = v;
}
/** A joint the animation doesn't move yet: every key gets what it shows now (else setting it in one key would hold
 * it there all the time). */
function ensure(d, name) {
  if (d.keys.some((k) => k[name] !== undefined)) return;
  const base = C.basePose(S.base);
  for (const k of d.keys) k[name] = round(name, C.channelOf(C.playMove(d, C.basePose(S.base), k.at, 0), name, base));
}
$("#keyBox").addEventListener("click", (e) => { if (e.target.dataset.op) keyOp(e.target.dataset.op); });
$("#addKey").addEventListener("click", () => addKey());

// the timeline: click = go there (and pause), a ◆ = that key; drag a ◆ to move it in time
let drag = null;
const timeOf = (e) => { const r = $("#track").getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * work.loop; };
$("#track").addEventListener("pointerdown", (e) => {
  if (!work) return;
  $("#track").setPointerCapture(e.pointerId);
  const b = e.target.closest("#keys b");
  setPlaying(false);
  if (b) { S.key = Number(b.dataset.i); save(); drag = { i: S.key, x: e.clientX, moved: false }; refresh(); return; }
  S.key = null; save();
  t = timeOf(e);
  drag = { scrub: true };
  refresh();
});
$("#track").addEventListener("pointermove", (e) => {
  if (!drag) return;
  if (drag.scrub) { t = timeOf(e); return; }
  if (Math.abs(e.clientX - drag.x) > 3) drag.moved = true;
  if (drag.moved) { work.keys[drag.i].at = r3(Math.min(work.loop - 0.01, timeOf(e))); $("#keys").children[drag.i].style.left = `${(work.keys[drag.i].at / work.loop) * 100}%`; }
});
$("#track").addEventListener("pointerup", () => {
  if (drag?.moved) {
    const d = data(), k = d.keys[drag.i];
    k.at = work.keys[drag.i].at;
    d.keys.sort((a, b) => a.at - b.at);
    saveData(d, `key moved to ${k.at} s`, d.keys.indexOf(k));
  } else if (drag && !drag.scrub) t = work.keys[S.key]?.at ?? t;
  drag = null;
});
$("#play").addEventListener("click", () => setPlaying(!playing));

// ── Bending joints with the rings ──
let selJoint = null;
const RINGS = { shoulder: "xz", elbow: "x", hip: "xz", knee: "x", head: "xy", torso: "x" };
function pickJoint(obj) {
  selJoint = obj;
  if (!obj) return mover.detach();
  const j = obj.userData.joint;
  if (j.name === "body") { mover.setMode("translate"); mover.attach(obj, { move: false, lift: true }); }
  else { mover.setMode("rotate"); mover.attach(obj, { rings: RINGS[j.name] }); }
}
function commitJoint(obj) {
  dragging = false;
  const j = obj.userData.joint, d = data(), k = d.keys[S.key];
  if (!k || !j) return;
  const CH = C.CHANNELS, deg = (rad, name) => r1(rad / CH[name].k), side = j.j === 0 ? -1 : 1;
  const base = C.basePose(S.base), pair = (name) => { ensure(d, name); return k[name]; };
  for (const name of { shoulder: ["arm", "armOut"], hip: ["leg", "legOut"], head: ["nod", "turn"], torso: ["waist"], body: ["up"] }[j.name] || []) ensure(d, name);
  if (j.name === "shoulder") { pair("arm")[j.j] = deg(obj.rotation.x, "arm"); pair("armOut")[j.j] = deg(obj.rotation.z * side, "armOut"); }
  if (j.name === "elbow") pair("elbow")[j.j] = deg(obj.rotation.x, "elbow");
  if (j.name === "hip") { pair("leg")[j.j] = deg(obj.rotation.x, "leg"); pair("legOut")[j.j] = deg(obj.rotation.z * side, "legOut"); }
  if (j.name === "knee") pair("knee")[j.j] = deg(obj.rotation.x, "knee");
  if (j.name === "head") { k.nod = deg(obj.rotation.x, "nod"); k.turn = deg(obj.rotation.y, "turn"); }
  if (j.name === "torso") k.waist = deg(obj.rotation.x, "waist");
  if (j.name === "body") k.up = r3(obj.position.y - base.y);
  const what = j.j === undefined ? j.name : `${j.j ? "left" : "right"} ${j.name}`;
  saveData(d, `${what} in key ${S.key + 1}`);
}
let down = null;
canvas.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || mover.busy() || !ch) return;
  const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const hit = ray.intersectObject(ch.root, true).find((h) => h.object.isMesh);
  let joint = null;
  for (let x = hit?.object; x && !joint; x = x.parent) if (x.userData.joint) joint = x;
  if (!joint) return pickJoint(null);
  if (!defNow()) return showError("No animation to change", "Make one first with ＋ New animation.");
  if (S.key == null) addKey();                  // bending a joint makes a key where the playhead is
  setPlaying(false);
  pickJoint(joint);
});

// ── Panel events ──
$("#move").addEventListener("change", (e) => { S.move = e.target.value; S.key = null; save(); refresh(); panel(); });
for (const b of document.querySelectorAll("[data-step]")) b.addEventListener("click", () => {
  const list = MV?.MOVE_LIST || [];
  if (!list.length) return;
  const i = (list.findIndex((m) => m.id === S.move) + Number(b.dataset.step) + list.length) % list.length;
  S.move = list[i].id; S.key = null; save(); refresh(); panel();
});
for (const f of ["emoji", "label"]) $(`#${f}`).addEventListener("change", async (e) => {
  const v = e.target.value.trim();
  if (!v || !defNow()) return;
  try { await saveProps(fileOf(S.move), { [f]: v }); status(true, `Saved ${S.move}.json · its ${f === "emoji" ? "emoji" : "name"}`); } catch (err) { showError("Couldn't save", err); }
});
$("#loop").addEventListener("change", (e) => {
  const d = data(), L = Math.max(0.2, Math.min(60, Number(e.target.value) || d.loop)), f = L / d.loop;
  for (const k of d.keys) k.at = r3(k.at * f);                   // the keys stretch with it
  d.loop = r3(L);
  t = Math.min(t * f, d.loop);
  saveData(d, `loop ${d.loop} s`);
});
const camel = (s) => (s.normalize("NFD").replace(/[^\w\s]/g, "").trim().replace(/\s+(\w)/g, (_, c) => c.toUpperCase()).replace(/^\w/, (c) => c.toLowerCase()) || "move").slice(0, 30);
async function create(id, emoji, label) {
  const r = await fetch("/__new", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "move", id, emoji, label }) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error);
}
$("#newMove").addEventListener("click", async () => {
  const label = prompt("The new animation's name, e.g. Cheer:");
  if (!label) return;
  const id = camel(label);
  if (C.CODE_ACTS.includes(id) && !confirm(`"${id}" is an animation in code already. Making it here replaces it for everyone (use "Make it editable here" to start from the code one). Go on?`)) return;
  const emoji = prompt("An emoji for it:", "🕺") || "🕺";
  try {
    await create(id, emoji, label);
    S.move = id; S.key = null; save();
    status(true, `New animation: ${dirOf("moves")}/${id}.json`);
  } catch (e) { showError("Couldn't make the animation", e); }
});
$("#convAct").addEventListener("change", (e) => { S.conv = e.target.value; save(); $("#convLoop").value = LOOPS[S.conv] || 2; });
$("#convert").addEventListener("click", async () => {
  const act = $("#convAct").value, L = Math.max(0.2, Number($("#convLoop").value) || 2);
  if (!act) return;
  try {
    const keys = sample(act, L);
    await create(act, "🕺", act[0].toUpperCase() + act.slice(1));
    await saveProps(fileOf(act), { pose: S.base, loop: r3(L), keys });
    S.move = act; S.key = null; save();
    status(true, `${act}: ${keys.length} keys in ${dirOf("moves")}/${act}.json`);
  } catch (e) { showError(`Couldn't make ${act} editable`, e); }
});
// a code animation → keys: sampled finely, then every key that the others can make up for (within 2.5°) left out
function sample(act, L) {
  const base = C.basePose(S.base), dt = Math.max(0.05, L / 150), n = Math.max(2, Math.round(L / dt));
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p = C.codePose(act, S.base, (i * L) / n, 0), v = {};
    for (const name of NAMES()) v[name] = C.channelOf(p, name, base);
    raw.push({ at: (i * L) / n, v });
  }
  const zero = (name) => C.channelOf(base, name, base), tol = (name) => (C.CHANNELS[name].step ? 0.012 : 2.5);
  const flat = (x) => [].concat(x);
  const used = NAMES().filter((name) => raw.some((s) => flat(s.v[name]).some((x, j) => Math.abs(x - flat(zero(name))[j]) > tol(name) / 4)));
  const keep = raw.map(() => true);
  const kept = () => keep.reduce((a, k, i) => (k ? [...a, i] : a), []);
  const err = (ia, ib) => {   // the worst miss between keys ia and ib (round the loop) if only they were kept
    const span = ((raw[ib].at - raw[ia].at + L) % L) || L;
    let worst = 0;
    for (let i = (ia + 1) % n; i !== ib; i = (i + 1) % n) {
      const f = ((raw[i].at - raw[ia].at + L) % L) / span, s = f * f * (3 - 2 * f);
      for (const name of used) {
        const a = flat(raw[ia].v[name]), b = flat(raw[ib].v[name]), x = flat(raw[i].v[name]);
        for (let j = 0; j < a.length; j++) worst = Math.max(worst, Math.abs(a[j] + (b[j] - a[j]) * s - x[j]) / tol(name));
      }
    }
    return worst;
  };
  for (let changed = true; changed;) {
    changed = false;
    const ks = kept();
    for (let q = 0; q < ks.length && ks.length > 2; q++) {
      const now = kept();
      if (now.length <= 2) break;
      const pos = now.indexOf(ks[q]);
      if (pos < 0) continue;
      const ia = now[(pos - 1 + now.length) % now.length], ib = now[(pos + 1) % now.length];
      if (err(ia, ib) <= 1) { keep[ks[q]] = false; changed = true; }
    }
  }
  return kept().map((i) => {
    const k = { at: r3(raw[i].at) };
    for (const name of used) k[name] = round(name, raw[i].v[name]);
    return k;
  });
}
$("#base").addEventListener("click", (e) => { const b = e.target.closest("[data-base]"); if (!b) return; S.base = b.dataset.base; save(); panel(); seatProp(); shown = ""; keyPanel(); });
$("#speed").addEventListener("click", (e) => { const b = e.target.closest("[data-speed]"); if (!b) return; S.speed = Number(b.dataset.speed); save(); panel(); });
$("#animal").addEventListener("change", (e) => { S.animal = e.target.value; save(); character(); });
$("#snap").addEventListener("change", (e) => { S.snap = e.target.checked; save(); mover.setSnap(S.snap); });
$("#undo").addEventListener("click", doUndo);
$("#resetCam").addEventListener("click", resetCam);
addEventListener("keydown", (e) => {
  if (e.target.matches?.("input, select, textarea")) return;
  if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); return doUndo(); }
  if (e.key === " ") { e.preventDefault(); return setPlaying(!playing); }
  if (e.key === "k") return addKey();
  if (e.key === "m") return keyOp("mirror");
  if (e.key === "Delete" || e.key === "Backspace") return keyOp("del");
  if (e.key === "Escape") { pickJoint(null); S.key = null; save(); return refresh(); }
  if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && work?.keys.length) {
    setPlaying(false);
    const n = work.keys.length, i = S.key == null ? (e.key === "ArrowRight" ? 0 : n - 1) : (S.key + (e.key === "ArrowRight" ? 1 : -1) + n) % n;
    S.key = i; t = work.keys[i].at; save(); refresh();
    if (selJoint) pickJoint(selJoint);
  }
});

await load();
// for automated tests of this page (dev only)
window.__dev = { get work() { return work; }, get ch() { return ch; }, data, addKey, keyOp, commitJoint, pickJoint, setPlaying, doUndo, sample, camera, get S() { return S; }, set t(v) { t = v; } };
