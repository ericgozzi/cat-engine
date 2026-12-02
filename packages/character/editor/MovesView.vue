<script setup>
// :music: An animation, played by someone on their own (the engine's own player: playMove on basePose), with the timeline
// under it: its keys (◆), the playhead, and a track per joint movement (shoulder in front, to the side, round itself…:
// its own keys, coloured like its ring; drag one in time, double-click the track: a key of it alone, Del: out). Click a ◆ (or a joint on them: a key is made at the playhead) and bend the
// joints with the rings: one per way it turns (its numbers: the shoulder's red ring raises the arm in front, the blue one
// to the side, the green one turns it round itself), each changing only its own number; a ball joint (the shoulder):
// the yellow ball at the elbow too, drag it and the arm points at it; drag a ◆
// to move it in time; click the timeline to go there. The animation editor of the moves workshop
// (engine/workshops/moves.js), in the editor.
import { wrapAngle, CHANNELS, SKELETONS, normalizeLook, defaultLook, MOVE_LIST } from "../lib/engine.js";
import { ref, reactive, computed, onMounted, onBeforeUnmount, watch } from "vue";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { buildCharacter, playMove, basePose, applyPose } from "../lib/character.js";
import { makeRig } from "../lib/rig.js";
import { useEditor } from "@cat-engine/editor-api";
import { M, live, shown, draftAt } from "./moves.js";
import * as A from "./actions.js";
import CurveEditor from "./CurveEditor.vue";

// (the editor, through its api: the file (state.scene…), opening one; the engine's renderer and mover for this view)
const state = useEditor();
const { createRenderer, createMover, badgeText } = state.engine;
const clone = (x) => JSON.parse(JSON.stringify(x));
const open = (file) => state.open(file), moveFile = (id) => state.fileOf("moves", id);

const el = ref(null), track = ref(null);
const head = ref(0), time = ref(0);
const mv = computed(() => state.scene || { loop: 2, keys: [] });
const loop = computed(() => mv.value.loop || 2);
const ticks = computed(() => {
  const L = loop.value, step = L > 12 ? 2 : L > 5 ? 1 : L > 2 ? 0.5 : 0.1, out = [];
  for (let x = 0; x <= L + 1e-6; x += step) out.push(+x.toFixed(1));
  return out;
});
const dragAt = ref(null);   // a ◆ being dragged: where it is now

let held = null;   // the version whose holds are shown
let renderer, scene, camera, controls, mover, ro, holder = null, ch = null, seat = null, work = null, t = 0, dragging = false, raf = 0, last = performance.now();
// (phase 10) its rig: the tail and ears swing; "Look at me": the head follows the view (not while a joint is picked)
let rig = null;
const lookMe = ref(false);
// a ball joint picked (the shoulder): the yellow ball at the elbow; dragged, the arm points at it
let aim = null;
const st = { seed: 0.3, blink: 2, twitch: 3, phase: 0 };
const pose = () => mv.value.pose || "stand";

// the working copy (what plays): the file's, its keys in time order (the player keeps its tracks per object: a fresh one)
function refresh() { work = clone(mv.value); work.keys = (work.keys || []).sort((a, b) => a.at - b.at); live.work = null; }
watch(() => state.version, refresh);

// someone, and something to sit or lie on
function character() {
  if (holder) { scene.remove(holder); holder.traverse((o) => o.geometry?.dispose()); }
  holder = new THREE.Group();
  scene.add(holder);
  ch = buildCharacter(holder, "cat", normalizeLook({ ...defaultLook("cat"), animal: M.animal, fur: undefined }, "cat"));
  ch.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  rig = makeRig(ch);
  held = null;
  pickJoint(null);   // (the joints a click can pick: every bone, its userData.bone)
}
function seatProp() {
  if (seat) { scene.remove(seat); seat.geometry.dispose(); seat = null; }
  const size = { chair: [0.46, 0.46, 0.46, 0.12], sofa: [0.8, 0.5, 0.7, 0.18], bed: [1.0, 0.52, 2.0, -0.55] }[pose()];
  if (!size) return;
  const [w, h, d, z] = size;
  seat = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: "#C8B8A0", roughness: 0.9, transparent: true, opacity: 0.55 }));
  seat.position.set(0, h / 2, z);
  seat.receiveShadow = true;
  scene.add(seat);
}
watch(() => M.animal, () => ch && character());
watch(() => mv.value.pose, () => scene && seatProp());

// the playhead: running, or at the picked key (paused: where it was left)
const now = () => (M.playing ? t : mv.value.keys[M.key]?.at ?? M.t);
watch(() => M.playing, (on) => { if (on) { t = M.t; pickJoint(null); M.key = null; } else M.t = t; });
watch(() => M.t, (v) => { if (!M.playing) t = v; });

function tick() {
  raf = requestAnimationFrame(tick);
  const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000);
  last = n;
  if (ch && work) {
    if (M.playing) t = (t + dt * M.speed) % (work.loop || 2);
    if (held !== (live.work || work)) {   // what they hold (the animation's holds)
      held = live.work || work;
      for (const [name, o] of Object.entries(ch.props)) o.visible = (held.holds || []).includes(name);
    }
    if (!dragging) {
      applyPose(ch, playMove(live.work || work, basePose(pose()), now(), 0), st, n / 1000, dt);
      rig.look(lookMe.value && !selJoint ? camera : null);
      rig.update(dt, { standing: false });
      if (aim?.visible) aim.userData.kid.getWorldPosition(aim.position);   // (the ball stays at the elbow)
      if (rings) placeRings();
    }
    head.value = (now() / (work.loop || 2)) * 100;
    time.value = now();
    M.now = r3(now());   // (the panels' numbers follow)
  }
  controls.update();
  renderer.render(scene, camera);
}

// ── bending joints with the rings: each bone shows the rings of the ways it turns (the skeleton's); the body moves up ──
const boneOf = (id) => SKELETONS.body.bones.find((b) => b.id === id);
let selJoint = null;
function pickJoint(obj) {
  selJoint = obj;
  M.joint = obj?.userData.bone.id ?? null;
  // (the tracks and the curve: one of this joint's, unless one is picked already)
  if (M.joint && CHANNELS[selLane.value]?.bone !== M.joint) selLane.value = lanes.value.find((l) => l.bone === M.joint)?.name ?? Object.keys(CHANNELS).find((n) => CHANNELS[n].bone === M.joint);
  if (aim) aim.visible = false;
  clearRings();
  if (!obj) return mover?.detach();
  makeRings(obj);
  const b = boneOf(obj.userData.bone.id);
  // a ball joint that hangs down and turns X, then Z (the shoulder): the ball at the bone it carries, to drag
  const kid = SKELETONS.body.bones.find((c) => c.parent === b.id);
  if (b.ball && b.order === "XZY" && kid && !kid.at[0] && !kid.at[2] && kid.at[1] < 0) {
    const j = obj.userData.bone.j, k = ch.bones[kid.id];
    aim.userData = { joint: obj, kid: j === undefined ? k : k[j] };
    aim.userData.kid.getWorldPosition(aim.position);
    aim.visible = true;
    mover.setMode("translate");
    return mover.attach(aim, { move: true, lift: true });
  }
  if (b.id === "body") { mover.setMode("translate"); mover.attach(obj, { move: false, lift: true }); }
  else mover.detach();   // (its rings are ours: one per number)
}

// ── the rings: one per way the picked bone turns (its skeleton's axes), each round the axis that number really turns
// about: the first in the bone's order round its parent's, the next as the ones before leave it (the shoulder: forward
// round the body's side axis, then out round where forward left it, then twist round the arm), so dragging a ring
// changes only its own number. Red x, green y, blue z; Shift: free (else 5° steps) ──
const RING = { x: "#D33A2C", y: "#2E7D4F", z: "#3D6FC4" };
let rings = null, ringDrag = null;
function clearRings() {
  if (!rings) return;
  scene.remove(rings);
  rings.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  rings = null;
}
function makeRings(obj) {
  const b = boneOf(obj.userData.bone.id);
  rings = new THREE.Group();
  rings.userData.joint = obj;
  for (const [axis, a] of Object.entries(b.axes)) {
    if (!a.turn) continue;
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 96), new THREE.MeshBasicMaterial({ color: RING[a.turn], transparent: true, opacity: 0.8, depthTest: false }));
    m.renderOrder = 9;
    m.userData.ring = { letter: a.turn, label: a.label || axis };
    rings.add(m);
  }
  scene.add(rings);
  placeRings();
}
// the axis a bone's number `letter` turns about now (world)
function ringAxis(obj, letter) {
  const q = obj.parent.getWorldQuaternion(new THREE.Quaternion());
  for (const L of obj.rotation.order.toLowerCase()) {
    const unit = new THREE.Vector3(+(L === "x"), +(L === "y"), +(L === "z"));
    if (L === letter) return unit.applyQuaternion(q).normalize();
    q.multiply(new THREE.Quaternion().setFromAxisAngle(unit, obj.rotation[L]));
  }
  return new THREE.Vector3(1, 0, 0);
}
const _z = new THREE.Vector3(0, 0, 1);
function placeRings() {
  const obj = rings.userData.joint, b = boneOf(obj.userData.bone.id), kid = SKELETONS.body.bones.find((c) => c.parent === b.id);
  const along = kid && "xyz"[kid.at.findIndex((v) => Math.abs(v) > 1e-6)], len = kid ? Math.hypot(...kid.at) : 0.15;
  rings.children.forEach((m, n) => {
    const { letter } = m.userData.ring;
    // (round the bone itself: halfway along it, small; the others round the joint, one a little bigger than the next)
    const twist = letter === along;
    if (twist) obj.localToWorld(m.position.set(...kid.at.map((v) => v / 2)));
    else obj.getWorldPosition(m.position);
    m.scale.setScalar(twist ? Math.max(0.05, len * 0.3) : Math.max(0.1, len * 0.62) + n * 0.03);
    m.quaternion.setFromUnitVectors(_z, ringAxis(obj, letter));
  });
}
// dragging a ring: the angle round its axis, from where it was taken
const ringRay = new THREE.Raycaster(), ringNdc = new THREE.Vector2();
function ringHit(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ringNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ringRay.setFromCamera(ringNdc, camera);
  return ringRay;
}
function ringPoint(e, d) {
  const p = ringHit(e).ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(d.axis, d.center), new THREE.Vector3());
  return p && p.sub(d.center);
}
function ringDown(e) {
  if (!rings || e.button !== 0 || e.altKey) return;
  const hit = ringHit(e).intersectObjects(rings.children, false)[0];
  if (!hit) return;
  e.stopImmediatePropagation();   // (not the camera, not the gizmo, not a pick)
  const obj = rings.userData.joint, { letter } = hit.object.userData.ring;
  const d = { obj, letter, axis: ringAxis(obj, letter), center: hit.object.position.clone(), start: obj.rotation[letter] };
  d.from = ringPoint(e, d);
  if (!d.from) return;
  renderer.domElement.setPointerCapture(e.pointerId);
  ringDrag = d;
  dragging = true;
  controls.enabled = false;
}
function ringMove(e) {
  if (!ringDrag) {   // (over a ring: it's brighter, and says what it does)
    if (!rings) return;
    const hit = ringHit(e).intersectObjects(rings.children, false)[0];
    for (const m of rings.children) m.material.opacity = m === hit?.object ? 1 : 0.8;
    renderer.domElement.title = hit ? hit.object.userData.ring.label : "";
    return;
  }
  const v = ringPoint(e, ringDrag);
  if (!v) return;
  const a = ringDrag.from, A = ringDrag.axis;
  let by = Math.atan2(A.dot(new THREE.Vector3().crossVectors(a, v)), a.dot(v));
  if (!e.shiftKey) by = Math.round(by / (5 * Math.PI / 180)) * (5 * Math.PI / 180);
  ringDrag.obj.rotation[ringDrag.letter] = ringDrag.start + by;
  ringDrag.obj.updateMatrixWorld(true);
  if (aim?.visible) aim.userData.kid.getWorldPosition(aim.position);
  placeRings();
  showJoint(ringDrag.obj);
}
function ringUp(e) {
  if (!ringDrag) return;
  e.stopImmediatePropagation();
  const { obj } = ringDrag;
  ringDrag = null;
  controls.enabled = true;
  commitJoint(obj);   // (its numbers, from where it's turned now: saved)
}
const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
// the yellow ball moved: the arm points at it (X then Z, the way it hangs: down; its twist round itself stays)
function aimAt() {
  const S = aim.userData.joint;
  S.parent.updateMatrixWorld(true);
  const d = S.parent.worldToLocal(aim.position.clone()).sub(S.position);
  if (d.lengthSq() < 1e-8) return;
  d.normalize();
  S.rotation.z = Math.asin(Math.max(-1, Math.min(1, d.x)));
  S.rotation.x = Math.atan2(-d.z, -d.y);
}
// that bone's numbers as it's turned now (in the channel's numbers): [name, j, value] for each way it turns
function jointSets(obj) {
  const jb = obj.userData.bone, b = boneOf(jb.id), s = jb.j === 0 ? -1 : 1, base = basePose(pose()), out = [];
  for (const axis of Object.keys(b.axes)) {
    const name = `${b.id}.${axis}`, c = CHANNELS[name], sign = c.k * (c.mirror ? s : 1);
    let v = c.turn ? obj.rotation[c.turn] / (Math.PI / 180) / sign : (obj.position[c.move] - c.at) / sign;
    if (c.add) v -= base[name];
    if (c.loop) v = wrapAngle(v);   // (all the way round: −180…180)
    out.push([name, c.pair ? jb.j : -1, c.move ? r3(v) : r1(v)]);
  }
  return out;
}
// while it's dragged: the panel, the tracks and the curve show its numbers at once (not saved yet)
function showJoint(obj) {
  if (!obj?.userData.bone || M.key === null) return;
  live.work = draftAt(mv.value.keys[M.key].at, jointSets(obj));
}
// let go: every way of that bone that changed goes into the picked key
function commitJoint(obj) {
  dragging = false;
  const jb = obj.userData.bone;
  if (!jb || M.key === null) { live.work = null; return; }
  const b = boneOf(jb.id), at = mv.value.keys[M.key].at;
  const what = jb.j === undefined ? b.label : `${jb.j ? "left" : "right"} ${b.label.toLowerCase()}`;
  const sets = jointSets(obj);
  A.editMoveKey((k, ensure) => {
    for (const [name, j, v] of sets) {
      const c = CHANNELS[name], was = A.channelAt(mv.value, name, at), old = j >= 0 ? was[j] : was;
      if (Math.abs(v - old) < (c.move ? 0.002 : 0.2)) continue;
      ensure(name);
      if (j >= 0) k[name][j] = v; else k[name] = v;
    }
  }, `${what} in key ${M.key + 1}`);
  live.work = null;
}
// a click on them: that joint (a key is made at the playhead if none is picked)
let down = null;
function onDown(e) { down = [e.clientX, e.clientY]; }
function onUp(e) {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || mover.busy() || !ch) return;
  const r = renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const hit = ray.intersectObject(ch.root, true).find((h) => h.object.isMesh);
  let joint = null;
  for (let x = hit?.object; x && !joint; x = x.parent) if (x.userData.bone) joint = x;
  if (!joint) return pickJoint(null);
  if (M.key === null) A.addMoveKey(now());
  M.playing = false;
  pickJoint(joint);
}

// ── a track per joint movement: the ones this animation moves (or every one: "all"), each with the keys that set it ──
const LETTER = { x: "#D33A2C", y: "#2E7D4F", z: "#3D6FC4" };
const allLanes = ref(false), selLane = ref(null);

// ── the panel under them: how tall (drag its top edge), and in it what the tracks leave the curve (drag the line
// between); what's shown: "both" (◆ the tracks above :audio-waveform: the picked one's curve) | "tracks" | "curves"; kept for next time ──
const PANEL = { edit: 340, lanes: 130, view: "both" };
const P = reactive({ ...PANEL, ...(() => { try { return JSON.parse(localStorage.getItem("moves-panels")) || {}; } catch { return {}; } })() });
const view = computed({ get: () => P.view, set: (v) => { P.view = v; keepPanel(); } });
const root = ref(null), panes = ref(null);
const keepPanel = () => { try { localStorage.setItem("moves-panels", JSON.stringify(P)); } catch {} };
const clampTo = (v, a, b) => Math.round(Math.max(a, Math.min(b, v)));
function resizePanel(which, e) {
  const g = e.currentTarget;
  g.setPointerCapture(e.pointerId);
  const move = (ev) => {
    if (which === "edit") { const r = root.value.getBoundingClientRect(); P.edit = clampTo(r.bottom - ev.clientY, 150, r.height - 140); }
    else { const r = panes.value.getBoundingClientRect(); P.lanes = clampTo(ev.clientY - r.top, 40, r.height - 150); }
  };
  const up = () => { g.removeEventListener("pointermove", move); g.removeEventListener("pointerup", up); keepPanel(); };
  g.addEventListener("pointermove", move);
  g.addEventListener("pointerup", up);
}
const unsizePanel = (which) => { P[which] = PANEL[which]; keepPanel(); };
// another animation, from here (the list under the view is gone: this, or :folder-open: at the top)
const moveList = computed(() => (state.version, MOVE_LIST));
const openMove = (id) => open(moveFile(id));
const curveLane = computed(() => lanes.value.find((l) => l.name === selLane.value) || lanes.value[0] || null);
const seek = (at) => { M.playing = false; M.t = t = at; };
const short = (label) => (label || "").replace(/\s*\(.*$/, "");
const lanes = computed(() => {
  const keys = mv.value.keys || [];
  return Object.entries(CHANNELS).map(([name, c]) => ({
    name, bone: c.bone, label: `${c.boneLabel} · ${short(c.label)}`, color: c.turn ? LETTER[c.turn] : "#8A8F9C",
    keys: keys.map((k, i) => ({ i, at: k.at })).filter(({ i }) => keys[i][name] !== undefined),
  })).filter((l) => allLanes.value || l.keys.length);
});
// a ◆ on a track: that key and that joint (its rings); dragged: that joint's key alone moves in time
let laneDrag = null;
const laneAt = ref(null);   // (where the dragged one is now)
function laneDown(e, lane) {
  e.currentTarget.setPointerCapture(e.pointerId);
  const b = e.target.closest("[data-i]");
  M.playing = false;
  selLane.value = lane.name;
  if (!b) { M.key = null; M.t = t = timeOf(e); laneDrag = { scrub: true }; return; }
  const i = Number(b.dataset.i);
  M.key = i;
  M.t = t = mv.value.keys[i].at;
  const bone = ch?.bones[lane.bone];
  if (bone) pickJoint(Array.isArray(bone) ? bone[0] : bone);
  laneDrag = { lane: lane.name, i, x: e.clientX, moved: false };
}
function laneMove(e) {
  if (!laneDrag) return;
  if (laneDrag.scrub) { M.t = t = timeOf(e); return; }
  if (Math.abs(e.clientX - laneDrag.x) > 3) laneDrag.moved = true;
  if (laneDrag.moved) laneAt.value = r3(Math.min(loop.value - 0.01, timeOf(e)));
}
function laneUp() {
  if (laneDrag?.moved && laneAt.value !== null) A.moveChannelKey(laneDrag.lane, laneDrag.i, laneAt.value);
  laneAt.value = null;
  laneDrag = null;
}
// each track's number now (what they show at the playhead): type one, it's set there (in the key there, or a key of it alone)
const valOf = (name, j) => { const v = shown.value[name], c = CHANNELS[name]; const x = j >= 0 ? v?.[j] : v; return x === undefined ? "" : c.move ? r3(x) : r1(x); };
const keyedNow = (lane) => lane.keys.some((k) => Math.abs(k.at - M.now) < 0.005);
function typeVal(name, j, e) {
  const v = Number(e.target.value);
  if (e.target.value !== "" && Number.isFinite(v)) A.setChannelAt(name, j, v, M.now);
}
const laneKeyAt = (lane, k) => (laneAt.value !== null && laneDrag?.lane === lane.name && laneDrag.i === k.i ? laneAt.value : k.at);

// ── the timeline: click = go there (paused), a ◆ = that key; drag a ◆ to move it in time ──
let drag = null;
const timeOf = (e) => { const r = track.value.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * loop.value; };
function trackDown(e) {
  track.value.setPointerCapture(e.pointerId);
  const b = e.target.closest("[data-i]");
  M.playing = false;
  selLane.value = null;
  if (b) { M.key = Number(b.dataset.i); drag = { x: e.clientX, moved: false }; return; }
  M.key = null;
  M.t = t = timeOf(e);
  drag = { scrub: true };
}
function trackMove(e) {
  if (!drag) return;
  if (drag.scrub) { M.t = t = timeOf(e); return; }
  if (Math.abs(e.clientX - drag.x) > 3) drag.moved = true;
  if (drag.moved) dragAt.value = r3(Math.min(loop.value - 0.01, timeOf(e)));
}
function trackUp() {
  if (drag?.moved && dragAt.value !== null) A.setMoveKeyAt(dragAt.value);
  dragAt.value = null;
  drag = null;
}

// a joint picked elsewhere (the panel, a track): its rings here
watch(() => M.joint, (id) => {
  if (!ch || (selJoint?.userData.bone.id ?? null) === id) return;
  const bone = id && ch.bones[id];
  pickJoint(bone ? (Array.isArray(bone) ? bone[0] : bone) : null);
});

// keys: Space plays, K a key here, M mirrors it, Del deletes it, ← → from key to key, Esc lets go
function keys(e) {
  if (state.doc !== "move" || e.target.matches?.("input, select, textarea") || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (e.key === " ") { e.preventDefault(); M.playing = !M.playing; }
  else if (k === "k") A.addMoveKey(now());
  else if (k === "m") A.moveKeyOp("mirror");
  else if ((e.key === "Delete" || e.key === "Backspace") && selLane.value && M.key !== null) A.removeChannelKey(selLane.value, M.key);
  else if (e.key === "Delete" || e.key === "Backspace") A.moveKeyOp("del");
  else if (e.key === "Escape") { pickJoint(null); M.key = null; selLane.value = null; }
  else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && mv.value.keys.length) {
    M.playing = false;
    const n = mv.value.keys.length;
    M.key = M.key === null ? (e.key === "ArrowRight" ? 0 : n - 1) : (M.key + (e.key === "ArrowRight" ? 1 : -1) + n) % n;
    M.t = t = mv.value.keys[M.key].at;
    if (selJoint) pickJoint(selJoint);
  }
}

onMounted(() => {
  renderer = createRenderer({ quality: "high" });   // (engine/core/renderer.js: WebGPU, or WebGL)
  el.value.appendChild(renderer.domElement);
  scene = new THREE.Scene();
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
  camera = new THREE.PerspectiveCamera(32, 1, 0.02, 100);
  camera.position.set(2.2, 1.6, 3.4);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.75, 0);
  controls.enableDamping = true;
  // (Blender's mouse, as in the view: middle-drag turns round, Shift + middle or right pans, Alt + left stands in for the middle)
  controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
  renderer.domElement.addEventListener("pointerdown", (e) => { controls.mouseButtons.LEFT = e.altKey ? THREE.MOUSE.ROTATE : null; }, { capture: true });
  renderer.domElement.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); });
  mover = createMover({ camera, dom: renderer.domElement, scene, orbit: controls, onDrag: (o) => { dragging = true; if (o === aim) aimAt(); showJoint(o === aim ? aim.userData.joint : o); }, onCommit: (o) => commitJoint(o === aim ? aim.userData.joint : o), step: 0.01, turnStep: 5, space: "local" });
  aim = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshBasicMaterial({ color: "#F0BE1E", depthTest: false }));
  aim.renderOrder = 10;
  aim.visible = false;
  scene.add(aim);
  const resize = () => {
    const w = el.value.clientWidth || 1, h = el.value.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  ro = new ResizeObserver(resize);
  ro.observe(el.value);
  resize();
  renderer.domElement.addEventListener("pointerdown", ringDown, { capture: true });
  renderer.domElement.addEventListener("pointermove", ringMove);
  renderer.domElement.addEventListener("pointerup", ringUp, { capture: true });
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointerup", onUp);
  addEventListener("keydown", keys);
  refresh();
  character();
  seatProp();
  tick();
  if (import.meta.env.DEV) window.__mv = { get ch() { return ch; }, get rings() { return rings; }, camera, renderer, get t() { return t; } };   // (for tests)
});
onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  removeEventListener("keydown", keys);
  ro?.disconnect();
  mover?.dispose();
  controls?.dispose();
  renderer?.dispose();
});
</script>

<template>
  <div ref="root" class="moves" :style="{ gridTemplateRows: `minmax(0, 1fr) ${P.edit}px` }">
    <div class="stage">
      <div ref="el" class="canvas" />
      <p class="banner soft">Click a joint, drag a ring (the arm: <b style="color: #D33A2C">in front</b> · <b style="color: #3D6FC4">to the side</b> · <b style="color: #2E7D4F">round itself</b>; <kbd>Shift</kbd> free) · <kbd>Space</kbd> play · <kbd><Icon name="arrow-left" /></kbd> <kbd><Icon name="arrow-right" /></kbd> keys · <kbd>M</kbd> mirror</p>
    </div>
    <div class="tools">
      <select class="which" :value="mv.id" title="Another animation (or at the top)" aria-label="Which animation" @change="openMove($event.target.value)">
        <option v-for="m in moveList" :key="m.id" :value="m.id">{{ badgeText(m) }} {{ m.label || m.id }}</option>
      </select>
      <span class="what"><small>anyone does it as <code>{{ mv.id }}</code></small></span>
      <button class="btn" :class="{ on: M.playing }" title="Space" @click="M.playing = !M.playing"><Label :text="M.playing ? ':pause: Pause' : ':play: Play'" /></button>
      <span class="seg">
        <button v-for="s in [0.25, 0.5, 1]" :key="s" :class="{ on: M.speed === s }" @click="M.speed = s">{{ s === 1 ? "1 ×" : s === 0.5 ? "½ ×" : "¼ ×" }}</button>
      </span>
      <button class="btn" title="A key where the playhead is (K)" @click="A.addMoveKey(now())"><Icon name="plus" /> Key <kbd>K</kbd></button>
      <button class="btn" :class="{ on: lookMe }" title="Their head follows you round (a look-at, on top of the animation: it isn't saved in it)" @click="lookMe = !lookMe"><Icon name="scan-eye" /> Look at me</button>
    </div>
    <div class="editor">
    <div class="gutter" title="Drag: taller or lower (double-click: as it was)" @pointerdown="resizePanel('edit', $event)" @dblclick="unsizePanel('edit')" />
    <div class="timeline">
      <span class="time">{{ time.toFixed(2) }} s <small>/ {{ loop }} s</small></span>
      <div ref="track" class="track" @pointerdown="trackDown" @pointermove="trackMove" @pointerup="trackUp">
        <template v-for="x in ticks" :key="x">
          <i :style="{ left: `${(x / loop) * 100}%` }" /><span class="tick" :style="{ left: `${(x / loop) * 100}%` }">{{ x }}</span>
        </template>
        <b v-for="(k, i) in mv.keys" :key="i" :data-i="i" class="key" :class="{ on: i === M.key }" :title="`Key ${i + 1} · ${k.at} s`"
          :style="{ left: `${((dragAt !== null && i === M.key ? dragAt : k.at) / loop) * 100}%` }" />
        <div class="head" :style="{ left: `${head}%` }" />
      </div>
      <label class="all" title="Every joint movement, not only the ones this animation moves (double-click a track: a key of it alone)"><input v-model="allLanes" type="checkbox"> all</label>
    </div>
    <div class="views">
      <button :class="{ on: view === 'both' }" title="The tracks, and under them the picked one's curve" @click="view = 'both'"><Icon name="diamond" /><Icon name="audio-waveform" /> Both</button>
      <button :class="{ on: view === 'tracks' }" title="Each joint movement's keys" @click="view = 'tracks'"><Icon name="diamond" /> Tracks</button>
      <button :class="{ on: view === 'curves' }" title="The picked track's curve: how it goes from key to key (ease, auto, bézier…)" @click="view = 'curves'"><Icon name="audio-waveform" /> Curves</button>
      <select v-if="view !== 'tracks' && lanes.length" :value="curveLane?.name" title="Whose curve (or click a track)" aria-label="Which joint's curve" @change="selLane = $event.target.value">
        <option v-for="l in lanes" :key="l.name" :value="l.name">{{ l.label }}</option>
      </select>
    </div>
    <div ref="panes" class="panes" :class="view">
    <div v-if="view !== 'curves'" class="lanes" :style="view === 'both' ? { height: `${P.lanes}px` } : null">
      <div v-for="lane in lanes" :key="lane.name" class="lane-row" :class="{ on: selLane === lane.name }">
        <span class="lane-name" :class="{ joint: lane.bone === M.joint }" :title="lane.name"><i :style="{ background: lane.color }" />{{ lane.label }}</span>
        <span class="lane-val" :class="{ keyed: keyedNow(lane) }" :title="keyedNow(lane) ? 'Its number here (a key: ◆ at the playhead)' : 'Its number here (type one: a key of it here)'">
          <input v-for="j in (CHANNELS[lane.name].pair ? [0, 1] : [-1])" :key="j" type="number" :step="CHANNELS[lane.name].move ? 0.01 : 1" :value="valOf(lane.name, j)"
            :aria-label="`${lane.label}${j >= 0 ? (j ? ' (L)' : ' (R)') : ''}`" :title="j >= 0 ? (j ? 'their left' : 'their right') : ''"
            @focus="M.playing = false; selLane = lane.name" @change="typeVal(lane.name, j, $event)" @keydown.stop>
        </span>
        <div class="lane" title="Click: go there · double-click: a key of this alone · drag a ◆: it alone moves in time · Del: out of the key"
          @pointerdown="laneDown($event, lane)" @pointermove="laneMove" @pointerup="laneUp" @dblclick="A.addChannelKey(lane.name, timeOf($event))">
          <b v-for="k in lane.keys" :key="k.i" :data-i="k.i" class="key small" :class="{ on: k.i === M.key && selLane === lane.name }" :style="{ left: `${(laneKeyAt(lane, k) / loop) * 100}%`, background: lane.color }"
            :title="`${lane.label} · ${k.at} s`" />
          <div class="head" :style="{ left: `${head}%` }" />
        </div>
      </div>
      <p v-if="!lanes.length" class="hint none">No joint moves yet: click one on them and drag a ring (or tick <b>all</b>).</p>
    </div>
    <div v-if="view === 'both'" class="split" title="Drag: more tracks or more curve (double-click: as it was)" @pointerdown="resizePanel('lanes', $event)" @dblclick="unsizePanel('lanes')" />
    <div v-if="view !== 'tracks'" class="curvebox">
      <CurveEditor v-if="curveLane" :key="curveLane.name" :name="curveLane.name" :color="curveLane.color" :head="head" @seek="seek" />
      <p v-else class="hint none">No joint moves yet: click one on them and drag a ring.</p>
    </div>
    </div>
    </div>
  </div>
</template>

<style scoped>
.moves { position: relative; overflow: hidden; display: grid; }
/* under them: the timeline, the tabs, and the tracks and / or the curve, filling what's left */
.editor { position: relative; display: flex; flex-direction: column; min-height: 0; background: var(--panel); }
.editor > .gutter { position: absolute; z-index: 5; left: 0; right: 0; top: -3px; height: 6px; cursor: row-resize; }
.gutter:hover, .split:hover { background: var(--accent-soft); }
.panes { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.panes.tracks .lanes { flex: 1; }
.split { flex: none; height: 5px; cursor: row-resize; border-top: 1px solid var(--line); }
.which { width: auto; max-width: 220px; height: 24px; font-weight: 600; }
.stage { position: relative; min-height: 0; }
.canvas { position: absolute; inset: 0; }
.canvas :deep(canvas) { display: block; width: 100%; height: 100%; }
.tools { position: absolute; top: 10px; left: 10px; right: 10px; width: max-content; max-width: calc(100% - 20px); display: flex; flex-wrap: wrap; gap: 10px; align-items: center;
  background: var(--float); padding: 5px 10px; border-radius: 4px; box-shadow: 0 1px 4px rgba(0,0,0,.1); font-weight: 600; font-size: 12px; }
.tools .btn { padding: 2px 9px; border-radius: 4px; }
.what small { color: var(--ink-2); font-weight: 500; }
.seg { display: inline-flex; background: var(--panel-3); border-radius: 4px; padding: 2px; }
.seg button { border: 0; background: none; padding: 2px 9px; border-radius: 4px; font-weight: 600; cursor: pointer; color: var(--ink-2); }
.seg button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.timeline { display: flex; align-items: center; gap: 10px; padding: 0 14px; background: var(--panel); border-top: 1px solid var(--line); }
.time { font: 600 12px ui-monospace, Consolas, monospace; color: var(--ink-2); width: 264px; flex: none; }
.time small { font-weight: 400; }
.timeline { height: 50px; flex: none; }
.views { flex: none; }
.all { display: flex; gap: 4px; align-items: center; width: 40px; font-size: 11px; color: var(--ink-2); }
/* a track per joint movement: its name (a dot of its ring's colour), its keys */
.lanes { flex: none; min-height: 0; overflow-y: auto; background: var(--panel); border-top: 1px solid var(--line); padding: 2px 0 6px; }
.lane-row { display: flex; align-items: center; gap: 10px; padding: 0 64px 0 14px; height: 20px; }
.lane-row:hover, .lane-row.on { background: var(--panel-2); }
.lane-name { width: 150px; flex: none; font-size: 11px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; gap: 6px; }
.lane-row.on .lane-name { color: var(--ink); font-weight: 600; }
.lane-name.joint { color: var(--ink); }
/* its number at the playhead (pairs: their right, their left); yellow: a key of it here */
.lane-val { width: 104px; flex: none; display: flex; gap: 2px; }
.lane-val input { flex: 1; min-width: 0; height: 17px; padding: 0 3px; font: 10.5px var(--mono); text-align: right; border: 1px solid var(--line); border-radius: 2px; background: var(--field); color: var(--ink); }
.lane-val.keyed input { background: color-mix(in srgb, var(--yellow) 32%, var(--field)); border-color: var(--yellow); }
.lane-name i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.lane { position: relative; flex: 1; height: 20px; cursor: pointer; touch-action: none; border-bottom: 1px solid var(--line); }
.lane .key.small { top: 5px; width: 9px; height: 9px; margin-left: -4.5px; }
.lane .key.small.on { box-shadow: 0 0 0 2px var(--panel), 0 0 0 3.5px var(--ink); }
.none { margin: 6px 14px; }
.views { display: flex; gap: 2px; align-items: center; padding: 3px 14px; background: var(--panel-2); border-top: 1px solid var(--line); }
.views button { border: 0; background: none; padding: 2px 10px; border-radius: 3px; font-size: 11.5px; font-weight: 600; color: var(--ink-2); cursor: pointer; }
.views button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.views select { width: auto; margin-left: 8px; height: 22px; font-size: 11.5px; }
.curvebox { flex: 1; min-height: 0; background: var(--panel); }
.track { position: relative; flex: 1; height: 34px; cursor: pointer; touch-action: none; }
.track i { position: absolute; top: 0; height: 8px; border-left: 1px solid var(--line); }
.track .tick { position: absolute; top: 9px; transform: translateX(-50%); font-size: 10px; color: var(--ink-2); pointer-events: none; }
.track::after { content: ""; position: absolute; left: 0; right: 0; top: 24px; border-top: 2px solid var(--line); }
.key { position: absolute; top: 18px; width: 12px; height: 12px; margin-left: -6px; background: var(--accent); transform: rotate(45deg); z-index: 2; cursor: grab; }
.key.on { background: var(--red); box-shadow: 0 0 0 2px #FFF, 0 0 0 3px var(--red); }
.head { position: absolute; top: 0; bottom: 0; border-left: 2px solid var(--red); pointer-events: none; z-index: 3; }
.banner { position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%); white-space: nowrap; margin: 0; padding: 5px 12px; border-radius: 4px; font-size: 12px;
  background: var(--float); color: var(--ink-2); box-shadow: 0 1px 4px rgba(0,0,0,.1); }
</style>
