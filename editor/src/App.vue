<script setup>
// The editor's layout: the bar at the top, the scene's things on the left, the 3D view in the middle with the asset
// library under it, the selected thing's settings on the right. Keys: Ctrl Z / Ctrl Y undo and redo, Del deletes,
// Ctrl D copies (Shift D: and moves the copy with the mouse), A picks everything, Alt A nothing, Shift A adds
// something at the 3D cursor (Shift C: the cursor back in the middle), H hides what's picked in the view (Shift H:
// all else, Alt H: all back), I keys what's picked at the playhead, F3 finds anything to do, M mirrors a part
// (an asset), Tab edits a mesh's shape, Esc lets go; the view's own (Viewport.vue): G R S, the numpad, F frames.
import { computed, ref, reactive, onMounted, onBeforeUnmount } from "vue";
import { state, start, undo, redo, select, pickMany, hidePicked, hideOthers, showAll } from "./store.js";
import { view } from "./viewapi.js";
import { mirrorPart, editMesh, setEmode, meshOp } from "./actions.js";
import { COPY, REMOVE, copyPicked, copyAndMove, removePicked, addItems, allCommands, keyPicked, contextItems } from "./commands.js";
import TopBar from "./components/TopBar.vue";
import Outliner from "./components/Outliner.vue";
import Viewport from "./components/Viewport.vue";
import MovesView from "./components/MovesView.vue";
import Properties from "./components/Properties.vue";
import AssetBrowser from "./components/AssetBrowser.vue";
import TimelinePanel from "./components/TimelinePanel.vue";
import Palette from "./components/Palette.vue";

// under the view: a scene's timeline, or an asset's animation (else the library)
const timeline = computed(() => (state.doc === "scene" || state.doc === "asset") && state.bottom === "timeline");
// the panels' sizes: drag the lines between them (double-click: back as they were); kept for next time
const SIZES = { left: 260, right: 300, bottom: 168, tall: 250 };   // (tall: under the view with the timeline, room for its tracks)
const sizes = reactive({ ...SIZES, ...(() => { try { return JSON.parse(localStorage.getItem("editor-panels")) || {}; } catch { return {}; } })() });
const below = computed(() => (timeline.value ? "tall" : "bottom"));
const grid = computed(() => ({ gridTemplateColumns: `${sizes.left}px minmax(0, 1fr) ${sizes.right}px`, gridTemplateRows: `48px minmax(0, 1fr) ${sizes[below.value]}px` }));
const clamp = (v, a, b) => Math.round(Math.max(a, Math.min(b, v)));
const keepSizes = () => { try { localStorage.setItem("editor-panels", JSON.stringify(sizes)); } catch {} };
function resize(which, e) {
  const el = e.currentTarget;
  el.setPointerCapture(e.pointerId);
  const move = (ev) => {
    if (which === "left") sizes.left = clamp(ev.clientX, 160, innerWidth * 0.4);
    else if (which === "right") sizes.right = clamp(innerWidth - ev.clientX, 220, innerWidth * 0.45);
    else sizes[below.value] = clamp(innerHeight - ev.clientY, 80, innerHeight * 0.7);
  };
  const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); keepSizes(); };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
}
const unsize = (which) => { if (which === "bottom") sizes[below.value] = SIZES[below.value]; else sizes[which] = SIZES[which]; keepSizes(); };
// Shift A (by the mouse) or F3 (at the top): a menu to type in
const palette = ref(null);
const mouse = { x: 0, y: 0 };
const trackMouse = (e) => { mouse.x = e.clientX; mouse.y = e.clientY; };
function openAdd() {
  const items = addItems();
  if (items.length) palette.value = { title: "Add (at the 3D cursor)", placeholder: "Add…", items, at: { ...mouse } };
}
// right-click (the view, a row): what can be done with what's picked
const openMenu = (at) => { const items = contextItems(); if (items.length) palette.value = { title: "", placeholder: "Do…", items, at }; };
view.menu = openMenu;
view.add = () => setTimeout(openAdd);   // (from the menu: after it's closed)
const openSearch = () => { palette.value = { title: "", placeholder: "What to do… (type: top, undo, add chair, open cinema)", items: allCommands(), at: null }; };
// ✏️ editing a mesh's shape: Tab done, 1 points, 2 edges, 3 faces, 4 sculpt, E extrude, I inset, M merge, X / Del delete, A all,
// Ctrl R loop cut, O soft (the points nearby follow), Esc lets go
const MESH_KEYS = { e: "extrude", i: "inset", m: "merge", x: "delete", delete: "delete", backspace: "delete", a: "all" };
function meshKeys(e) {
  const k = e.key.toLowerCase();
  if (e.key === "Tab") { e.preventDefault(); editMesh(false); return true; }
  if (e.key === "Escape") { if (state.mesh.sel.length) state.mesh.sel = []; else editMesh(false); return true; }
  if ((e.ctrlKey || e.metaKey) && k === "r") { e.preventDefault(); meshOp("loopcut"); return true; }   // (not the page again)
  if (e.ctrlKey || e.metaKey) return false;
  if (k === "o" && !e.altKey) { state.mesh.soft = !state.mesh.soft; return true; }
  if (e.altKey && k === "a") { e.preventDefault(); state.mesh.sel = []; return true; }
  if (["1", "2", "3", "4"].includes(e.key)) { setEmode(["point", "edge", "face", "sculpt"][Number(e.key) - 1]); return true; }
  if (MESH_KEYS[k]) { e.preventDefault(); meshOp(MESH_KEYS[k]); return true; }
  return false;
}
function keys(e) {
  if (e.target.matches?.("input, select, textarea")) return;
  if (state.mesh && meshKeys(e)) return;
  if (e.key === "Tab" && state.sel?.kind === "part" && state.scene?.parts?.[state.sel.i]?.shape === "mesh") { e.preventDefault(); editMesh(true); return; }
  const mod = e.ctrlKey || e.metaKey;
  if (e.key === "F3") { e.preventDefault(); openSearch(); return; }
  if (!mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "a" && state.doc !== "move") { e.preventDefault(); openAdd(); return; }
  if (!mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "c" && state.doc !== "move") { e.preventDefault(); view.vp?.cursorHome(); return; }
  if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); redo(); }
  else if (mod && e.key.toLowerCase() === "d" && COPY[state.sel?.kind]) { e.preventDefault(); copyPicked(); }
  else if (!mod && e.shiftKey && e.key.toLowerCase() === "d" && COPY[state.sel?.kind] && state.doc !== "move") { e.preventDefault(); copyAndMove(); }
  else if (!mod && !e.shiftKey && e.key.toLowerCase() === "a" && (state.doc === "scene" || state.doc === "asset") && state.mode === "things" && view.vp) {
    e.preventDefault();
    if (e.altKey) select(null); else pickMany(view.vp.everything());
  }
  else if (!mod && e.key.toLowerCase() === "h" && (state.doc === "scene" || state.doc === "asset") && view.vp) {
    e.preventDefault();
    if (e.altKey) showAll(); else if (e.shiftKey) hideOthers(view.vp.everything()); else hidePicked();
  }
  else if (!mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "i" && state.sel && (state.doc === "scene" || state.doc === "asset")) { e.preventDefault(); keyPicked(); }
  else if ((e.key === "Delete" || e.key === "Backspace") && REMOVE[state.sel?.kind]) { e.preventDefault(); removePicked(); }
  else if (!mod && e.key.toLowerCase() === "m" && state.doc === "asset" && state.sel?.kind === "part") mirrorPart(state.sel.i);
  else if (e.key === "Escape") {
    if (state.linking) state.linking = null;
    else if (state.tool && state.draft) state.draft = null;   // a wall being drawn: ends there
    else if (state.tool) state.tool = null;
    else if (state.placing) state.placing = null;
    else select(null);
  }
}
onMounted(() => { addEventListener("keydown", keys); addEventListener("pointermove", trackMouse, { passive: true }); start().catch((e) => { state.error = e.message; }); });
onBeforeUnmount(() => { removeEventListener("keydown", keys); removeEventListener("pointermove", trackMouse); });
</script>

<template>
  <div class="app" :style="grid">
    <TopBar class="top" />
    <Outliner class="left" />
    <Viewport v-show="state.doc !== 'move'" class="view" />
    <MovesView v-if="state.doc === 'move'" class="view" />
    <TimelinePanel v-if="timeline" class="bottom" />
    <AssetBrowser v-else class="bottom" />
    <Properties class="right" />
    <div class="gutter cols" :style="{ left: `${sizes.left - 3}px` }" title="Drag: wider or narrower (double-click: as it was)" @pointerdown="resize('left', $event)" @dblclick="unsize('left')" />
    <div class="gutter cols" :style="{ right: `${sizes.right - 3}px` }" title="Drag: wider or narrower (double-click: as it was)" @pointerdown="resize('right', $event)" @dblclick="unsize('right')" />
    <div class="gutter rows" :style="{ left: `${sizes.left}px`, right: `${sizes.right}px`, bottom: `${sizes[below] - 3}px` }" title="Drag: taller or lower (double-click: as it was)" @pointerdown="resize('bottom', $event)" @dblclick="unsize('bottom')" />
    <Palette v-if="palette" v-bind="palette" @close="palette = null" />
  </div>
</template>

<style scoped>
.app {
  position: relative;
  height: 100vh;
  display: grid;
  grid-template-areas: "top top top" "left view right" "left bottom right";
}
.gutter { position: absolute; z-index: 5; }
.gutter.cols { top: 48px; bottom: 0; width: 6px; cursor: col-resize; }
.gutter.rows { height: 6px; cursor: row-resize; }
.gutter:hover { background: rgba(36, 69, 154, .18); }
.top { grid-area: top; }
.left { grid-area: left; }
.view { grid-area: view; }
.bottom { grid-area: bottom; }
.right { grid-area: right; }
</style>
