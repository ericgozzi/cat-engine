<script setup>
// The 3D view (viewport.js), kept in step with the store: it rebuilds when the scene changes, follows the selection,
// and turns clicks into picking, moving and placing.
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from "vue";
import { state, select, clone, tlOf } from "../store.js";
import { moveItem, movePart, moveLocal, movePlace, moveSpot, placeAsset, addLocal, addPart, moveGroup, moveStep, movePlacePoint, moveNode, addNode, linkNodes, moveWall, moveWallEnd, moveRoom, addWall, addRoom,
  meshPick, meshMoved, setMesh, CHAR_POSES, setClip, paintPart } from "../actions.js";
import { defaultLook, timelineTime, withCast as castIn } from "@engine/index.js";
import { view } from "../viewapi.js";
import { createOutline } from "@engine/workshops/outline.js";
import { createViewport } from "../viewport.js";

const el = ref(null);
const failed = ref(null);
let vp = null, shownFile = null;
const frame = () => vp?.frame();
const keys = (e) => {
  if (e.ctrlKey || e.metaKey || e.target.matches?.("input, select, textarea, button") || state.doc === "move") return;
  if (e.key === "f") frame();
  if (e.key === " ") {
    e.preventDefault();
    // (paused in a scene with a timeline: the playhead stays where it was)
    if (state.playing && tlOf() && vp) state.tl.t = Math.round(timelineTime(tlOf(), vp.time) * 100) / 100;
    state.playing = !state.playing;
  }
};

onMounted(() => {
  addEventListener("keydown", keys);
  vp = createViewport(el.value, {
    onPick: (sel) => {
      if (state.doc === "material") return;   // (the shapes it's shown on aren't the file's)
      // painting with a material (picked in the library): the part clicked is made of it
      if (state.placing?.startsWith("@mat:")) { if (sel?.kind === "part") { paintPart(sel.i, state.placing.slice(5)); state.sel = sel; } return; }
      // linking: the walking point clicked next gets linked to the picked one
      if (state.linking && sel?.kind === "node") { const from = state.linking; state.linking = null; if (from !== sel.name) linkNodes(from, sel.name); select({ kind: "node", name: from }); return; }
      select(sel);
    },
    onMoved: (sel, c) => {
      if (sel.kind === "item") moveItem(sel.i, c);
      else if (sel.kind === "part") movePart(sel.i, c);
      else if (sel.kind === "group") moveGroup(sel.name, c);
      else if (sel.kind === "route") moveStep(sel.key, sel.j, c);
      else if (sel.kind === "local") moveLocal(sel.i, c);
      else if (sel.kind === "place" && sel.k !== undefined) movePlacePoint(sel.name, sel.owner, sel.k, c);
      else if (sel.kind === "place") movePlace(sel.name, c);
      else if (sel.kind === "node") moveNode(sel.name, c);
      else if (sel.kind === "spot") moveSpot(sel.name, c);
      else if (sel.kind === "wall" && sel.end) moveWallEnd(sel.i, sel.end, [c.x, c.z]);
      else if (sel.kind === "wall") moveWall(sel.i, c.dx, c.dz);
      else if (sel.kind === "room") moveRoom(sel.id, c.x, c.z);
      else if (sel.kind === "clip") setClip(sel.t, sel.i, { go: [c.x, c.z], face: Math.abs(c.turn) > 0.01 ? c.turn : undefined }, "moved where they go");
    },
    // drawing: a wall goes on from where the last one ended (Esc stops); a room is two corners
    onDraw: (p) => {
      if (!state.draft) { state.draft = p; return; }
      if (state.tool === "wall") { addWall(state.draft, p); state.draft = p; }
      else if (state.tool === "room") { addRoom(state.draft, p); state.draft = null; }
    },
    onPlace: (at) => {
      if (state.placing === "@local") addLocal(at);
      else if (state.placing === "@node") addNode([at.x, at.z], state.placeInto);
      else if (state.placing?.startsWith("@shape:")) addPart(state.placing.slice(7), at, state.placeInto);
      else if (state.placing) placeAsset(state.placing, at);
    },
    // ✏️ editing a mesh's shape: points or faces picked, points moved
    onMeshPick: (ids, add, box) => meshPick(ids, add, box),
    onMeshMoved: (pts, what) => meshMoved(pts, what),
  });
  vp.setShow(state.show);
  view.vp = vp;
  if (import.meta.env.DEV) window.__vp = vp;   // (for poking at it from the console)
});
onBeforeUnmount(() => { removeEventListener("keydown", keys); vp?.dispose(); });

watch(() => state.version, () => {
  if (!vp || !state.scene) return;
  if (shownFile === state.file && seeking()) return seekNow();   // (paused in the timeline: that moment, as it is now)
  try {
    vp.show(clone(state.scene), showing(shownFile === state.file));   // (a plain copy: the engine keeps parts of it)
    failed.value = null;
  } catch (e) {
    failed.value = `Couldn't build the scene: ${e.message}`;
  }
  shownFile = state.file;
  vp.select(state.sel);
});
watch(() => state.sel, (s) => vp?.select(s), { deep: true });
watch(() => state.mesh, (m) => vp?.setMeshEdit(m ? clone(m) : null), { deep: true });
// a turned or cut-out mesh being edited: its outline, drawn in a panel over the view (engine/workshops/outline.js)
const outlineEl = ref(null);
const outlined = computed(() => {
  const p = state.mesh && state.scene?.parts?.[state.mesh.part], md = p && state.scene.meshes?.[p.mesh];
  return md && md.kind !== "poly" ? { name: p.mesh, md } : null;
});
let outline = null;
watch(() => outlined.value && `${outlined.value.name}/${outlined.value.md.kind}`, async (k) => {
  outline = null;
  if (!k) return;
  await nextTick();
  const { name, md } = outlined.value;
  outline = createOutline(outlineEl.value, {
    points: md.points, closed: md.kind === "extrude", axis: md.kind === "lathe", curve: !!md.curve,
    onChange: (pts, done) => {
      const now = state.scene.meshes?.[name];
      if (!now) return;
      const next = { ...now, points: pts.map((p) => p.map((v, k) => (k < 2 ? Math.round(v * 1000) / 1000 : v))) };
      if (done) setMesh(name, next, "its outline"); else vp?.liveMesh(next);
    },
  });
});
// (undone, or changed elsewhere: the outline follows)
watch(() => outlined.value && JSON.stringify([outlined.value.md.points, outlined.value.md.curve]), () => { if (outline && outlined.value) outline.set(outlined.value.md.points, !!outlined.value.md.curve); });
watch(() => state.placing, (p) => vp?.setPlacing(p === "@node" ? "floor" : !!p && !p.startsWith("@mat:")));
watch(() => state.show, (s) => vp?.setShow(s), { deep: true });
watch(() => state.mode, (m) => {
  state.tool = null; state.draft = null; state.placing = null;
  if (m === "things" && (state.sel?.kind === "wall" || state.sel?.kind === "room")) select(null);
  vp?.setMode(m);
});
watch(() => [state.tool, state.draft], ([t, d]) => vp?.setTool(t, d ? [...d] : null), { deep: true });
const tool = (t) => { state.draft = null; state.tool = state.tool === t ? null : t; };
// ▶ Play: the locals and what moves on its own run, and the cast walk their steps; stopped, everything goes back to
// its first pose
// (a scene with a timeline: ▶ goes on from the playhead; paused, it shows that moment)
// (an asset: the same, with the animation being shown)
watch(() => state.playing, (on) => {
  if (!vp || !state.scene) return;
  const scene = state.doc === "scene", from = on && timed() ? state.tl.t : 0;
  if (!on && timed() && state.tl.t > 0) seekNow();
  else if (from > 0) vp.seek(forView(clone(state.scene)), from, showing(true));
  else vp.show(on && scene ? withCast(clone(state.scene)) : clone(state.scene), showing(true));
  vp.select(state.sel);
  vp.setPlaying(on, from);
});
// the timeline's playhead, moved (paused): the scene at that moment
function seekNow() {
  try { vp.seek(forView(clone(state.scene)), state.tl.t, showing(true)); failed.value = null; } catch (e) { failed.value = `Couldn't build the scene: ${e.message}`; }
  vp.select(state.sel);
}
// a timeline to play and seek: a scene's, or an asset's animation
const timed = () => (state.doc === "scene" || state.doc === "asset") && !!tlOf();
const forView = (json) => (state.doc === "scene" ? withCast(json) : json);
const seeking = () => timed() && state.tl.t > 0 && !state.playing;
watch(() => state.tl.t, () => {
  if (!vp || !state.scene || state.playing || !timed()) return;
  if (seeking()) seekNow(); else { vp.show(clone(state.scene), showing(true)); vp.select(state.sel); }
});
watch(() => state.tl.cam, (on) => vp?.setFollowCamera(on));
watch(() => state.doc, (d) => { if (d !== "scene") state.tl.cam = false; });
// how the file is shown: a scene, an asset on its own, a character in a pose
const showing = (keepCamera) => ({ keepCamera, doc: state.doc, pose: CHAR_POSES[state.charPose], anim: state.anim });
watch(() => state.charPose, () => { if (vp && state.doc === "character") { vp.show(clone(state.scene), showing(true)); vp.setPlaying(state.playing); } });
// the cast (engine.config.json), as the app shows them: their timeline track, else their steps (the second one: steps2,
// else the first's from halfway)
// (the engine's: engine/scene/player.js, as an exported page has them)
const withCast = (json) => castIn(json, (state.config?.cast || []).map((c) => ({ id: c.id, look: defaultLook(c.id) })));
defineExpose({ frame });
</script>

<template>
  <div class="viewport">
    <div ref="el" class="canvas" />
    <div class="tools">
      <span v-if="state.doc === 'scene'" class="seg">
        <button :class="{ on: state.mode === 'things' }" title="What's in the scene" @click="state.mode = 'things'">🪑 Things</button>
        <button :class="{ on: state.mode === 'walls' }" title="Its plan: rooms, walls, doors, windows" @click="state.mode = 'walls'">🧱 Walls</button>
      </span>
      <span v-else-if="state.doc === 'asset'" class="what">🧩 {{ state.scene?.label }} <small>· the 🐱 shows how big it is · blue: its front</small></span>
      <span v-else-if="state.doc === 'material'" class="what">{{ state.scene?.emoji }} {{ state.scene?.label }} <small>· on a ball, a cube, a pot, a board and a wall · grid squares: 10 cm</small></span>
      <span v-else class="what">{{ state.scene?.emoji }} {{ state.scene?.label }} <small>· {{ CHAR_POSES[state.charPose]?.label }}</small></span>
      <template v-if="state.mode === 'walls'">
        <button class="btn" :class="{ on: state.tool === 'wall' }" title="Draw walls: click where one starts, then where it ends; it goes on from there (Esc stops)" @click="tool('wall')">＋ Wall</button>
        <button class="btn" :class="{ on: state.tool === 'room' }" title="Draw a room: click two opposite corners" @click="tool('room')">＋ Room</button>
      </template>
      <button class="btn" :class="{ on: state.playing }" title="Run the scene: the locals, what moves on its own (Space)" @click="state.playing = !state.playing">{{ state.playing ? "⏸ Stop" : "▶ Play" }}</button>
      <button class="btn" title="Look at it all, or at what's picked (F)" @click="frame">⛶ Frame</button>
      <template v-if="state.doc === 'scene'">
        <label><input v-model="state.show.paths" type="checkbox"> Paths</label>
        <label><input v-model="state.show.spots" type="checkbox"> Spots</label>
        <label><input v-model="state.show.places" type="checkbox"> Places</label>
      </template>
      <label><input v-model="state.show.grid" type="checkbox"> Grid</label>
    </div>
    <div v-if="outlined" class="outline">
      <b>{{ outlined.md.kind === "lathe" ? "🏺 Its outline: spun round the dashed line" : "💗 Its outline, seen from the front" }}</b>
      <canvas :key="`${outlined.name}/${outlined.md.kind}`" ref="outlineEl" />
      <small>Drag a point · click the line: a new one · double-click: corner ↔ round · right-click: delete it · <kbd>Shift</kbd> free</small>
    </div>
    <p v-if="state.mesh?.emode === 'sculpt' && !outlined" class="banner">🖌 Sculpting: drag on it ({{ state.mesh.brush }}) · off it, the view turns · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> pick again · <kbd>Tab</kbd> done</p>
    <p v-else-if="state.mesh && !outlined" class="banner">✏️ Its shape: click {{ state.mesh.emode }}s (<kbd>Shift</kbd> more, <kbd>Ctrl</kbd>-drag a box) · drag the arrows · <kbd>E</kbd> extrude · <kbd>Tab</kbd> done</p>
    <p v-else-if="state.mesh" class="banner">✏️ Its shape: draw its outline on the right · <kbd>Tab</kbd> done</p>
    <p v-else-if="state.tool === 'wall'" class="banner">{{ state.draft ? "Click where the wall ends (it goes on from there)" : "Click where the wall starts" }} · snaps to the walls' ends · <kbd>Esc</kbd> {{ state.draft ? "ends it" : "stops" }}</p>
    <p v-else-if="state.tool === 'room'" class="banner">{{ state.draft ? "Click the opposite corner" : "Click one corner of the room" }} · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.linking" class="banner">Click the walking point to link {{ state.linking }} to · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.placing === '@node'" class="banner">Click where the walking point goes{{ state.placeInto ? ` (linked to ${state.placeInto})` : "" }} · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.placing?.startsWith('@mat:')" class="banner">🎨 Click a part: it's made of {{ state.placing.slice(5) }} · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.placing" class="banner">Click where it goes{{ state.placeInto ? ` (in ${state.placeInto})` : "" }} · <kbd>Esc</kbd> to stop</p>
    <p v-else-if="state.sel && state.sel.kind !== 'scene'" class="banner soft">Drag the arrows to move · <kbd>R</kbd> turn{{ state.sel.kind === "part" || state.sel.kind === "group" ? " · S size" : "" }} · <kbd>W</kbd> move · <kbd>Shift</kbd> no snapping</p>
    <pre v-if="state.error || failed" class="error">{{ state.error || failed }}</pre>
  </div>
</template>

<style scoped>
.viewport { position: relative; overflow: hidden; background: radial-gradient(circle at 50% 40%, #FFFDF8, var(--bg)); }
.canvas { position: absolute; inset: 0; }
.canvas :deep(canvas) { display: block; width: 100%; height: 100%; }
.tools { position: absolute; top: 10px; left: 10px; display: flex; gap: 10px; align-items: center; background: rgba(255,255,255,.92);
  padding: 5px 10px; border-radius: 999px; box-shadow: 0 1px 4px rgba(0,0,0,.1); font-weight: 600; font-size: 12px; }
.tools label { display: flex; gap: 4px; align-items: center; cursor: pointer; }
.tools .btn { padding: 2px 9px; border-radius: 999px; }
.what small { color: var(--ink-2); font-weight: 500; }
.outline { position: absolute; right: 12px; top: 56px; width: 300px; display: grid; gap: 6px; padding: 10px; background: rgba(255,255,255,.96);
  border-radius: 12px; box-shadow: 0 2px 10px rgba(0,0,0,.15); font-size: 12px; }
.outline canvas { width: 100%; height: 300px; border: 1px solid var(--line); border-radius: 8px; background: #FFFDF8; cursor: crosshair; }
.outline small { color: var(--ink-2); }
.seg { display: inline-flex; background: var(--panel-2); border-radius: 999px; padding: 2px; }
.seg button { border: 0; background: none; padding: 2px 10px; border-radius: 999px; font-weight: 600; cursor: pointer; color: var(--ink-2); }
.seg button.on { background: var(--panel); color: var(--ink); box-shadow: 0 1px 3px rgba(0,0,0,.15); }
.tools { flex-wrap: wrap; right: 10px; width: max-content; max-width: calc(100% - 20px); }
.banner { position: absolute; bottom: 14px; left: 50%; transform: translateX(-50%); white-space: nowrap; margin: 0; background: var(--accent); color: #FFF; padding: 5px 12px; border-radius: 999px; font-weight: 600; font-size: 12px; }
.banner.soft { background: rgba(255,255,255,.92); color: var(--ink-2); font-weight: 500; box-shadow: 0 1px 4px rgba(0,0,0,.1); }
.banner kbd { color: var(--ink); }
.error { position: absolute; left: 12px; right: 12px; bottom: 12px; max-height: 40%; overflow: auto; margin: 0; padding: 10px 12px; background: #FFF1EF;
  color: var(--red); border: 2px solid var(--red); border-radius: 10px; font: 12px/1.45 ui-monospace, Consolas, monospace; white-space: pre-wrap; }
</style>
