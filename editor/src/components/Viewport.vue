<script setup>
// The 3D view (viewport.js), kept in step with the store: it rebuilds when the scene changes, follows the selection,
// and turns clicks into picking, moving and placing.
import { ref, onMounted, onBeforeUnmount, watch, toRaw } from "vue";
import { state, select } from "../store.js";
import { moveItem, movePart, moveLocal, movePlace, moveSpot, placeAsset, addLocal } from "../actions.js";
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
    onPick: (sel) => select(sel),
    onMoved: (sel, c) => {
      if (sel.kind === "item") moveItem(sel.i, c);
      else if (sel.kind === "part") movePart(sel.i, c);
      else if (sel.kind === "local") moveLocal(sel.i, c);
      else if (sel.kind === "place") movePlace(sel.name, c);
      else if (sel.kind === "spot") moveSpot(sel.name, c);
    },
    onPlace: (at) => {
      if (state.placing === "@local") addLocal(at);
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
    vp.show(structuredClone(toRaw(state.scene)), { keepCamera: shownFile === state.file });   // (a plain copy: the engine keeps parts of it)
    failed.value = null;
  } catch (e) {
    failed.value = `Couldn't build the scene: ${e.message}`;
  }
  shownFile = state.file;
  vp.select(state.sel);
});
watch(() => state.sel, (s) => vp?.select(s), { deep: true });
watch(() => state.placing, (p) => vp?.setPlacing(!!p));
watch(() => state.show, (s) => vp?.setShow(s), { deep: true });
// ▶ Play: the locals and what moves on its own run; stopped, everything goes back to its first pose
watch(() => state.playing, (on) => {
  vp?.setPlaying(on);
  if (!on && state.scene) { vp.show(structuredClone(toRaw(state.scene)), { keepCamera: true }); vp.select(state.sel); }
});
defineExpose({ frame });
</script>

<template>
  <div class="viewport">
    <div ref="el" class="canvas" />
    <div class="tools">
      <button class="btn" :class="{ on: state.playing }" title="Run the scene: the locals, what moves on its own (Space)" @click="state.playing = !state.playing">{{ state.playing ? "⏸ Stop" : "▶ Play" }}</button>
      <button class="btn" title="Look at it all, or at what's picked (F)" @click="frame">⛶ Frame</button>
      <label><input v-model="state.show.paths" type="checkbox"> Paths</label>
      <label><input v-model="state.show.spots" type="checkbox"> Spots</label>
      <label><input v-model="state.show.places" type="checkbox"> Places</label>
      <label><input v-model="state.show.grid" type="checkbox"> Grid</label>
    </div>
    <p v-if="state.placing" class="banner">Click where it goes · <kbd>Esc</kbd> to stop</p>
    <p v-else-if="state.sel && state.sel.kind !== 'scene'" class="banner soft">Drag the arrows to move · <kbd>R</kbd> turn{{ state.sel.kind === "part" ? " · S size" : "" }} · <kbd>W</kbd> move · <kbd>Shift</kbd> no snapping</p>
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
.banner { position: absolute; top: 10px; right: 10px; margin: 0; background: var(--accent); color: #FFF; padding: 5px 12px; border-radius: 999px; font-weight: 600; font-size: 12px; }
.banner.soft { background: rgba(255,255,255,.92); color: var(--ink-2); font-weight: 500; box-shadow: 0 1px 4px rgba(0,0,0,.1); }
.banner kbd { color: var(--ink); }
.error { position: absolute; left: 12px; right: 12px; bottom: 12px; max-height: 40%; overflow: auto; margin: 0; padding: 10px 12px; background: #FFF1EF;
  color: var(--red); border: 2px solid var(--red); border-radius: 10px; font: 12px/1.45 ui-monospace, Consolas, monospace; white-space: pre-wrap; }
</style>
