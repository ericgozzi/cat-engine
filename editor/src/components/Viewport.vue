<script setup>
// The 3D view (viewport.js), kept in step with the store: it rebuilds when the scene changes, follows the selection,
// and turns clicks into picking, moving and placing.
import { ref, onMounted, onBeforeUnmount, watch } from "vue";
import { state, select, clone } from "../store.js";
import { moveItem, movePart, moveLocal, movePlace, moveSpot, placeAsset, addLocal, addPart, moveGroup, moveStep, movePlacePoint, moveNode, addNode, linkNodes, moveWall, moveWallEnd, moveRoom, addWall, addRoom } from "../actions.js";
import { defaultLook } from "@engine/index.js";
import { createViewport } from "../viewport.js";

const el = ref(null);
const failed = ref(null);
let vp = null, shownFile = null;
const frame = () => vp?.frame();
const keys = (e) => {
  if (e.ctrlKey || e.metaKey || e.target.matches?.("input, select, textarea, button")) return;
  if (e.key === "f") frame();
  if (e.key === " ") { e.preventDefault(); state.playing = !state.playing; }
};

onMounted(() => {
  addEventListener("keydown", keys);
  vp = createViewport(el.value, {
    onPick: (sel) => {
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
  });
  vp.setShow(state.show);
  if (import.meta.env.DEV) window.__vp = vp;   // (for poking at it from the console)
});
onBeforeUnmount(() => { removeEventListener("keydown", keys); vp?.dispose(); });

watch(() => state.version, () => {
  if (!vp || !state.scene) return;
  try {
    vp.show(clone(state.scene), { keepCamera: shownFile === state.file, asset: state.doc === "asset" });   // (a plain copy: the engine keeps parts of it)
    failed.value = null;
  } catch (e) {
    failed.value = `Couldn't build the scene: ${e.message}`;
  }
  shownFile = state.file;
  vp.select(state.sel);
});
watch(() => state.sel, (s) => vp?.select(s), { deep: true });
watch(() => state.placing, (p) => vp?.setPlacing(p === "@node" ? "floor" : !!p));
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
watch(() => state.playing, (on) => {
  const asset = state.doc === "asset";
  if (vp && state.scene) { vp.show(on && !asset ? withCast(clone(state.scene)) : clone(state.scene), { keepCamera: true, asset }); vp.select(state.sel); }
  vp?.setPlaying(on);
});
// the cast (engine.config.json), as the app shows them: the second one with steps2, else the first's from halfway
function withCast(json) {
  const cast = state.config?.cast || [];
  if (!json.steps?.length || !cast.length) return json;
  const h = json.steps.length > 2 ? Math.floor(json.steps.length / 2) : 0;
  const routes = [json.steps, json.steps2?.length ? json.steps2 : [...json.steps.slice(h), ...json.steps.slice(0, h)]];
  cast.slice(0, 2).forEach((c, n) => {
    const first = routes[n][0], [x, z] = first.go || first.at;
    (json.locals ??= []).push({ look: defaultLook(c.id), at: first.y ? [x, z, first.y] : [x, z], steps: routes[n], ...(json.props ? { props: json.props } : {}) });
  });
  return json;
}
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
      <span v-else class="what">🧩 {{ state.scene?.label }} <small>· the 🐱 shows how big it is · blue: its front</small></span>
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
    <p v-if="state.tool === 'wall'" class="banner">{{ state.draft ? "Click where the wall ends (it goes on from there)" : "Click where the wall starts" }} · snaps to the walls' ends · <kbd>Esc</kbd> {{ state.draft ? "ends it" : "stops" }}</p>
    <p v-else-if="state.tool === 'room'" class="banner">{{ state.draft ? "Click the opposite corner" : "Click one corner of the room" }} · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.linking" class="banner">Click the walking point to link {{ state.linking }} to · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.placing === '@node'" class="banner">Click where the walking point goes{{ state.placeInto ? ` (linked to ${state.placeInto})` : "" }} · <kbd>Esc</kbd> stops</p>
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
