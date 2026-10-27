<script setup>
// 🕺 An animation, played by someone on their own (the engine's own player: playMove on basePose), with the timeline
// under it: its keys (◆), the playhead. Click a ◆ (or a joint on them: a key is made at the playhead) and bend the
// joints with the rings; drag a ◆ to move it in time; click the timeline to go there. The animation editor of the
// moves workshop (engine/workshops/moves.js), in the editor.
import { ref, computed, onMounted, onBeforeUnmount, watch } from "vue";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createMover } from "@engine/workshops/edit3d.js";
import { buildCharacter, playMove, basePose, applyPose, CHANNELS, SKELETONS, normalizeLook, defaultLook } from "@engine/index.js";
import { state, clone } from "../store.js";
import { M, live } from "../moves.js";
import * as A from "../actions.js";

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

let shown = null;   // the version whose holds are shown
let renderer, scene, camera, controls, mover, ro, holder = null, ch = null, seat = null, work = null, t = 0, dragging = false, raf = 0, last = performance.now();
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
  shown = null;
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
    if (shown !== (live.work || work)) {   // what they hold (the animation's holds)
      shown = live.work || work;
      for (const [name, o] of Object.entries(ch.props)) o.visible = (shown.holds || []).includes(name);
    }
    if (!dragging) {
      applyPose(ch, playMove(live.work || work, basePose(pose()), now(), 0), st, n / 1000, dt);
    }
    head.value = (now() / (work.loop || 2)) * 100;
    time.value = now();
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
  if (!obj) return mover?.detach();
  const b = boneOf(obj.userData.bone.id), turns = Object.values(b.axes).map((a) => a.turn).filter(Boolean).join("");
  if (b.id === "body") { mover.setMode("translate"); mover.attach(obj, { move: false, lift: true }); }
  else { mover.setMode("rotate"); mover.attach(obj, { rings: turns }); }
}
const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
// let go: every way of that bone that changed goes into the picked key (in the channel's numbers)
function commitJoint(obj) {
  dragging = false;
  const jb = obj.userData.bone;
  if (!jb || M.key === null) return;
  const b = boneOf(jb.id), s = jb.j === 0 ? -1 : 1, base = basePose(pose()), at = mv.value.keys[M.key].at;
  const what = jb.j === undefined ? b.label : `${jb.j ? "left" : "right"} ${b.label.toLowerCase()}`;
  A.editMoveKey((k, ensure) => {
    for (const axis of Object.keys(b.axes)) {
      const name = `${b.id}.${axis}`, c = CHANNELS[name], sign = c.k * (c.mirror ? s : 1);
      let v = c.turn ? obj.rotation[c.turn] / (Math.PI / 180) / sign : (obj.position[c.move] - c.at) / sign;
      if (c.add) v -= base[name];
      v = c.move ? r3(v) : r1(v);
      const was = A.channelAt(mv.value, name, at), old = c.pair ? was[jb.j] : was;
      if (Math.abs(v - old) < (c.move ? 0.002 : 0.2)) continue;
      ensure(name);
      if (c.pair) k[name][jb.j] = v; else k[name] = v;
    }
  }, `${what} in key ${M.key + 1}`);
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

// ── the timeline: click = go there (paused), a ◆ = that key; drag a ◆ to move it in time ──
let drag = null;
const timeOf = (e) => { const r = track.value.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * loop.value; };
function trackDown(e) {
  track.value.setPointerCapture(e.pointerId);
  const b = e.target.closest("[data-i]");
  M.playing = false;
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

// keys: Space plays, K a key here, M mirrors it, Del deletes it, ← → from key to key, Esc lets go
function keys(e) {
  if (state.doc !== "move" || e.target.matches?.("input, select, textarea") || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (e.key === " ") { e.preventDefault(); M.playing = !M.playing; }
  else if (k === "k") A.addMoveKey(now());
  else if (k === "m") A.moveKeyOp("mirror");
  else if (e.key === "Delete" || e.key === "Backspace") A.moveKeyOp("del");
  else if (e.key === "Escape") { pickJoint(null); M.key = null; }
  else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && mv.value.keys.length) {
    M.playing = false;
    const n = mv.value.keys.length;
    M.key = M.key === null ? (e.key === "ArrowRight" ? 0 : n - 1) : (M.key + (e.key === "ArrowRight" ? 1 : -1) + n) % n;
    M.t = t = mv.value.keys[M.key].at;
    if (selJoint) pickJoint(selJoint);
  }
}

onMounted(() => {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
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
  mover = createMover({ camera, dom: renderer.domElement, scene, orbit: controls, onDrag: () => { dragging = true; }, onCommit: commitJoint, step: 0.01, turnStep: 5, space: "local" });
  const resize = () => {
    const w = el.value.clientWidth || 1, h = el.value.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  ro = new ResizeObserver(resize);
  ro.observe(el.value);
  resize();
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointerup", onUp);
  addEventListener("keydown", keys);
  refresh();
  character();
  seatProp();
  tick();
  if (import.meta.env.DEV) window.__mv = { get ch() { return ch; }, camera, renderer, get t() { return t; } };   // (for tests)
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
  <div class="moves">
    <div ref="el" class="canvas" />
    <div class="tools">
      <span class="what">{{ mv.emoji }} {{ mv.label }} <small>· anyone does it as <code>{{ mv.id }}</code></small></span>
      <button class="btn" :class="{ on: M.playing }" title="Space" @click="M.playing = !M.playing">{{ M.playing ? "⏸ Pause" : "▶ Play" }}</button>
      <span class="seg">
        <button v-for="s in [0.25, 0.5, 1]" :key="s" :class="{ on: M.speed === s }" @click="M.speed = s">{{ s === 1 ? "1 ×" : s === 0.5 ? "½ ×" : "¼ ×" }}</button>
      </span>
      <button class="btn" title="A key where the playhead is (K)" @click="A.addMoveKey(now())">＋ Key <kbd>K</kbd></button>
    </div>
    <div class="timeline">
      <span class="time">{{ time.toFixed(2) }} s</span>
      <div ref="track" class="track" @pointerdown="trackDown" @pointermove="trackMove" @pointerup="trackUp">
        <template v-for="x in ticks" :key="x">
          <i :style="{ left: `${(x / loop) * 100}%` }" /><span class="tick" :style="{ left: `${(x / loop) * 100}%` }">{{ x }}</span>
        </template>
        <b v-for="(k, i) in mv.keys" :key="i" :data-i="i" class="key" :class="{ on: i === M.key }" :title="`Key ${i + 1} · ${k.at} s`"
          :style="{ left: `${((dragAt !== null && i === M.key ? dragAt : k.at) / loop) * 100}%` }" />
        <div class="head" :style="{ left: `${head}%` }" />
      </div>
      <span class="time">{{ loop }} s</span>
    </div>
    <p class="banner soft">Click a joint on them (a key is made at the playhead) and drag a ring · ◆ a key: drag it in time · <kbd>Space</kbd> play · <kbd>←</kbd> <kbd>→</kbd> keys · <kbd>M</kbd> mirror</p>
  </div>
</template>

<style scoped>
.moves { position: relative; overflow: hidden; display: grid; grid-template-rows: minmax(0, 1fr) 54px; }
.canvas { position: relative; min-height: 0; }
.canvas :deep(canvas) { display: block; width: 100%; height: 100%; }
.tools { position: absolute; top: 10px; left: 10px; right: 10px; width: max-content; max-width: calc(100% - 20px); display: flex; flex-wrap: wrap; gap: 10px; align-items: center;
  background: rgba(255,255,255,.92); padding: 5px 10px; border-radius: 999px; box-shadow: 0 1px 4px rgba(0,0,0,.1); font-weight: 600; font-size: 12px; }
.tools .btn { padding: 2px 9px; border-radius: 999px; }
.what small { color: var(--ink-2); font-weight: 500; }
.seg { display: inline-flex; background: var(--panel-2); border-radius: 999px; padding: 2px; }
.seg button { border: 0; background: none; padding: 2px 9px; border-radius: 999px; font-weight: 600; cursor: pointer; color: var(--ink-2); }
.seg button.on { background: var(--panel); color: var(--ink); box-shadow: 0 1px 3px rgba(0,0,0,.15); }
.timeline { display: flex; align-items: center; gap: 10px; padding: 0 14px; background: var(--panel); border-top: 1px solid var(--line); }
.time { font: 600 12px ui-monospace, Consolas, monospace; color: var(--ink-2); width: 52px; }
.track { position: relative; flex: 1; height: 34px; cursor: pointer; touch-action: none; }
.track i { position: absolute; top: 0; height: 8px; border-left: 1px solid var(--line); }
.track .tick { position: absolute; top: 9px; transform: translateX(-50%); font-size: 10px; color: var(--ink-2); pointer-events: none; }
.track::after { content: ""; position: absolute; left: 0; right: 0; top: 24px; border-top: 2px solid var(--line); }
.key { position: absolute; top: 18px; width: 12px; height: 12px; margin-left: -6px; background: var(--accent); transform: rotate(45deg); z-index: 2; cursor: grab; }
.key.on { background: var(--red); box-shadow: 0 0 0 2px #FFF, 0 0 0 3px var(--red); }
.head { position: absolute; top: 0; bottom: 0; border-left: 2px solid var(--red); pointer-events: none; z-index: 3; }
.banner { position: absolute; bottom: 64px; left: 50%; transform: translateX(-50%); white-space: nowrap; margin: 0; padding: 5px 12px; border-radius: 999px; font-size: 12px;
  background: rgba(255,255,255,.92); color: var(--ink-2); box-shadow: 0 1px 4px rgba(0,0,0,.1); }
</style>
