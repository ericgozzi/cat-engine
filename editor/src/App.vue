<script setup>
// The editor's layout: the bar at the top, the scene's things on the left, the 3D view in the middle with the asset
// library under it, the selected thing's settings on the right. Keys: Ctrl Z / Ctrl Y undo and redo, Del deletes,
// Ctrl D copies (Shift D: and moves the copy with the mouse), A picks everything, Alt A nothing, Shift A adds
// something at the 3D cursor (Shift C: the cursor back in the middle), H hides what's picked in the view (Shift H:
// all else, Alt H: all back), I keys what's picked at the playhead, F3 finds anything to do, M mirrors a part
// (an asset), Tab edits a mesh's shape, Esc lets go; the view's own (Viewport.vue): G R S, the numpad, F frames.
// Along the bottom, the status bar: what's picked, the keys for what you can do now (the view puts them there), how
// snapping is set. :settings: Settings (the top bar) covers the work with the editor's own settings: the theme…
import { computed, ref, reactive, watch, onMounted, onBeforeUnmount } from "vue";
import { state, start, undo, redo, cycleTab, select, pickMany, picked, hidePicked, hideOthers, showAll } from "./store.js";
import { view } from "./viewapi.js";
import { mirrorPart, editMesh, setEmode, meshOp, parentPicked, unparentPicked, finishShape } from "./actions.js";
import { COPY, REMOVE, copyPicked, copyAndMove, removePicked, addItems, allCommands, keyPicked, contextItems } from "./commands.js";
import TopBar from "./components/TopBar.vue";
import WorkspaceBar from "./components/WorkspaceBar.vue";
import Outliner from "./components/Outliner.vue";
import Viewport from "./components/Viewport.vue";
import MovesView from "./components/MovesView.vue";
import Properties from "./components/Properties.vue";
import TimelinePanel from "./components/TimelinePanel.vue";
import Palette from "./components/Palette.vue";
import Settings from "./components/Settings.vue";
import Browser from "./components/Browser.vue";
import PlayPage from "./components/PlayPage.vue";
import WorldPage from "./components/WorldPage.vue";
import ScriptView from "./components/ScriptView.vue";
import BadgePicker from "./components/BadgePicker.vue";

// the theme (Pro gray, Storybook, as the computer), kept in the browser with the other settings
const dark = matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => { const t = state.settings.theme; document.documentElement.dataset.theme = t === "auto" ? (dark.matches ? "dark" : "light") : t; };
watch(() => state.settings, (s) => { applyTheme(); try { localStorage.setItem("editor-settings", JSON.stringify(s)); } catch {} }, { deep: true, immediate: true });
dark.addEventListener("change", applyTheme);
const SNAP_LABEL = { increment: "by steps", grid: "grid", surface: "surface", corner: "corner" };
const pickedText = computed(() => { const n = picked().length; return n > 1 ? `${n} picked` : n ? "1 picked" : ""; });

// under the view: a scene's timeline, or an asset's animation (else nothing: the view goes down to the bottom; the
// library is the inspector's, its rail's Library key)
const timeline = computed(() => (state.doc === "scene" || state.doc === "asset") && state.bottom === "timeline");
// the panels' sizes: drag the lines between them (double-click: back as they were); kept for next time
const SIZES = { left: 260, right: 340, bottom: 168, tall: 250 };   // (tall: under the view with the timeline, room for its tracks)
const sizes = reactive({ ...SIZES, ...(() => { try { return JSON.parse(localStorage.getItem("editor-panels")) || {}; } catch { return {}; } })() });
const below = computed(() => (timeline.value ? "tall" : "bottom"));
// (the modules: 8 px apart and from the edge; the top bar 50, the workspaces 38, the status line 22)
const grid = computed(() => ({ gridTemplateColumns: `${sizes.left}px minmax(0, 1fr) ${sizes.right}px`, gridTemplateRows: `50px 38px minmax(0, 1fr) ${timeline.value ? sizes.tall : 0}px 22px` }));
const clamp = (v, a, b) => Math.round(Math.max(a, Math.min(b, v)));
const keepSizes = () => { try { localStorage.setItem("editor-panels", JSON.stringify(sizes)); } catch {} };
function resize(which, e) {
  const el = e.currentTarget;
  el.setPointerCapture(e.pointerId);
  const move = (ev) => {
    if (which === "left") sizes.left = clamp(ev.clientX - 12, 160, innerWidth * 0.4);
    else if (which === "right") sizes.right = clamp(innerWidth - ev.clientX - 12, 240, innerWidth * 0.45);
    else sizes[below.value] = clamp(innerHeight - ev.clientY - 42, 80, innerHeight * 0.7);
  };
  const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); keepSizes(); };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
}
const resetSizes = () => { Object.assign(sizes, SIZES); keepSizes(); };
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
view.search = () => openSearch();   // (the top bar's :search:)
const openSearch = () => { palette.value = { title: "", placeholder: "What to do… (type: top, undo, add chair, open cinema)", items: allCommands(), at: null }; };
// :pencil: editing a mesh's shape: Tab done, 1 points, 2 edges, 3 faces, 4 sculpt, E extrude, I inset, M merge, X / Del delete, A all,
// Ctrl R loop cut, O soft (the points nearby follow), Esc lets go
const MESH_KEYS = { e: "extrude", i: "inset", m: "merge", x: "delete", delete: "delete", backspace: "delete", a: "all" };
function meshKeys(e) {
  const k = e.key.toLowerCase();
  if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); editMesh(false); return true; }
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
  if (state.badgePick) return;   // (the badge picker has the keys)
  // Ctrl O: :folder-open: the browser (on what's open), again: back
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "o") { e.preventDefault(); if (state.page === "browse") state.page = null; else { state.browse.kind = state.doc === "script" ? "scene" : state.doc; state.browse.group = null; state.page = "browse"; } return; }
  // the tabs: Ctrl Tab / Ctrl Shift Tab (the desktop app), Alt Page Down / Alt Page Up (a browser keeps Ctrl Tab)
  if ((e.ctrlKey && e.key === "Tab") || (e.altKey && (e.key === "PageDown" || e.key === "PageUp"))) { e.preventDefault(); state.page = null; cycleTab(e.shiftKey || e.key === "PageUp" ? -1 : 1); return; }
  if (state.page && e.key === "Escape") { state.page = null; return; }
  if (e.target.matches?.("input, select, textarea")) return;
  if (state.page) { if (e.key === "Escape") state.page = null; return; }   // (:settings: Settings: the work's keys wait)
  if (state.mesh && meshKeys(e)) return;
  if (e.key === "Tab" && !e.shiftKey && state.sel?.kind === "part" && state.scene?.parts?.[state.sel.i]?.shape === "mesh") { e.preventDefault(); editMesh(true); return; }
  const mod = e.ctrlKey || e.metaKey;
  if (e.key === "F3" || ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K" || (e.shiftKey && (e.key === "p" || e.key === "P"))))) { e.preventDefault(); openSearch(); return; }   // (F3, Ctrl K, Ctrl Shift P)
  if (state.doc === "script" && !mod) return;   // (a script: its page has the keys; Ctrl Z / Ctrl Y still undo and redo)
  if (!mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "a" && state.doc !== "move") { e.preventDefault(); openAdd(); return; }
  if (!mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "c" && state.doc !== "move") { e.preventDefault(); view.vp?.cursorHome(); return; }
  if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); redo(); }
  else if (mod && e.key.toLowerCase() === "d" && COPY[state.sel?.kind]) { e.preventDefault(); copyPicked(); }
  // Ctrl P: what's picked onto the active one (picked last); Alt P: off what it's on
  else if (mod && !e.altKey && e.key.toLowerCase() === "p" && state.doc !== "move") { e.preventDefault(); parentPicked(state.multi, state.sel); }
  else if (!mod && e.altKey && e.key.toLowerCase() === "p" && state.doc !== "move") { e.preventDefault(); unparentPicked(picked()); }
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
  else if (e.key === "Enter" && (state.tool === "outline" || state.tool === "paint" || state.tool === "road" || state.tool === "fence" || state.tool === "roomPoly" || state.tool === "roofPoly" || ["terrace", "pool", "bed"].includes(state.tool))) { e.preventDefault(); finishShape(); }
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
    <TopBar class="top module" />
    <WorkspaceBar class="ws" />
    <Outliner v-if="state.doc !== 'script'" class="left module" />
    <Viewport v-show="state.doc !== 'move' && state.doc !== 'script'" class="view module" :class="{ tall: !timeline }" />
    <!-- (an animation: its view takes the space under it too, for its keys and curves) -->
    <!-- (a script: its page takes all of the work's space: its list and boxes, the graph, its code) -->
    <ScriptView v-if="state.doc === 'script'" :key="state.file" class="work module" />
    <MovesView v-else-if="state.doc === 'move'" class="view tall module" />
    <TimelinePanel v-else-if="timeline" class="bottom module" />
    <Properties v-if="state.doc !== 'script'" class="right module" />
    <div v-if="state.doc !== 'script'" class="gutter cols" :style="{ left: `${sizes.left + 6}px` }" title="Drag: wider or narrower (double-click: as it was)" @pointerdown="resize('left', $event)" @dblclick="unsize('left')" />
    <div v-if="state.doc !== 'script'" class="gutter cols" :style="{ right: `${sizes.right + 6}px` }" title="Drag: wider or narrower (double-click: as it was)" @pointerdown="resize('right', $event)" @dblclick="unsize('right')" />
    <div v-if="timeline" class="gutter rows" :style="{ left: `${sizes.left + 16}px`, right: `${sizes.right + 16}px`, bottom: `${sizes[below] + 36}px` }" title="Drag: taller or lower (double-click: as it was)" @pointerdown="resize('bottom', $event)" @dblclick="unsize('bottom')" />
    <Settings v-if="state.page === 'settings'" class="page module" @reset-panels="resetSizes" />
    <Browser v-else-if="state.page === 'browse'" class="page module" />
    <PlayPage v-else-if="state.page === 'play' && state.doc === 'scene' && state.scene" :key="state.file" class="page module" />
    <WorldPage v-else-if="state.page === 'world'" class="page module" />
    <footer class="status">
      <b v-if="pickedText">{{ pickedText }}</b>
      <span id="hints" class="hints" />
      <span class="right snapnow" :class="{ off: !state.snap.on }"><Icon name="magnet" :size="12" /> {{ state.snap.on ? SNAP_LABEL[state.snap.to] : "off" }}</span>
    </footer>
    <Palette v-if="palette" v-bind="palette" @close="palette = null" />
    <BadgePicker v-if="state.badgePick" />
  </div>
</template>

<style scoped>
.app {
  position: relative;
  height: 100vh;
  display: grid;
  grid-template-areas: "top top top" "ws ws ws" "left view right" "left bottom right" "status status status";
  gap: 8px;
  padding: 8px;
  box-sizing: border-box;
  background: var(--bg);
}
/* the modules: rounded, their insides kept in */
.module { overflow: hidden; min-width: 0; min-height: 0; }
.page { grid-area: 3 / 1 / 5 / 4; z-index: 10; }
/* the status bar: what's picked, the keys for now, snapping */
.status { grid-area: status; display: flex; align-items: center; gap: 14px; padding: 0 6px; background: var(--status); color: var(--status-ink); font-size: 11px; white-space: nowrap; overflow: hidden; }
.status b { color: var(--status-strong); font-weight: 600; }
.hints { display: flex; align-items: center; gap: 4px; overflow: hidden; text-overflow: ellipsis; }
.status .right { margin-left: auto; }
.snapnow { display: flex; align-items: center; gap: 4px; }
.snapnow.off { opacity: .6; }
.status :deep(kbd) { background: var(--status-kbd); color: var(--status-strong); border: 0; padding: 0 5px; }
.gutter { position: absolute; z-index: 5; }
.gutter.cols { top: 112px; bottom: 38px; width: 6px; cursor: col-resize; border-radius: 3px; }
.gutter.rows { height: 6px; cursor: row-resize; border-radius: 3px; }
.gutter:hover { background: var(--accent-soft); }
.top { grid-area: top; }
.ws { grid-area: ws; }
.left { grid-area: left; }
.view { grid-area: view; }
.view.tall { grid-area: 3 / 2 / 5 / 3; }
.work { grid-area: 3 / 1 / 5 / 4; }
.bottom { grid-area: bottom; }
.right { grid-area: right; }
</style>
