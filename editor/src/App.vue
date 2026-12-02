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
import { slotEntries, componentOf, toolEntry, docEntry, docKnown, pluginLabel } from "./plugins.js";
const docPart = computed(() => docEntry(state.doc));   // (a plugin's kind of file: its own view, docs/plugins.md)
import { mirrorPart, editMesh, setEmode, meshOp, parentPicked, unparentPicked, finishShape, copyTlKeys, pasteTlKeys, hasKeyClip } from "./actions.js";
import { COPY, REMOVE, copyPicked, copyAndMove, removePicked, addItems, allCommands, keyPicked, contextItems } from "./commands.js";
import TopBar from "./components/TopBar.vue";
import WorkspaceBar from "./components/WorkspaceBar.vue";
import Viewport from "./components/Viewport.vue";
import DockStack from "./components/DockStack.vue";
import PanelWindow from "./components/PanelWindow.vue";
import { stacksOf, layout, windows, drag, setSize, unsize, resetAll, panelItems, titleOf } from "./panels.js";
import { Palette } from "catuix";
import Settings from "./components/Settings.vue";
import Browser from "./components/Browser.vue";
import PlayPage from "./components/PlayPage.vue";
import WorldPage from "./components/WorldPage.vue";
import ScriptView from "./components/ScriptView.vue";
import BadgePicker from "./components/BadgePicker.vue";
import NetworkMap from "./components/NetworkMap.vue";
import { ColorPicker } from "catuix";
import HelpPage from "./components/HelpPage.vue";

// the theme (Pro gray, Storybook, as the computer), kept in the browser with the other settings
const dark = matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => { const t = state.settings.theme; document.documentElement.dataset.theme = t === "auto" ? (dark.matches ? "dark" : "light") : t; };
watch(() => state.settings, (s) => { applyTheme(); try { localStorage.setItem("editor-settings", JSON.stringify(s)); } catch {} }, { deep: true, immediate: true });
dark.addEventListener("change", applyTheme);
const SNAP_LABEL = { increment: "by steps", grid: "grid", surface: "surface", corner: "corner" };
const pickedText = computed(() => { const n = picked().length; return n > 1 ? `${n} picked` : n ? "1 picked" : ""; });

// the docks round the view (panels.js): left, right and under it, each up to two stacks of panels; a dock with
// nothing for the file in front takes no room. Drag the lines between them (double-click: as it was); their sizes, the
// split between two stacks and what's where are kept per workspace.
const left = computed(() => stacksOf("left")), right = computed(() => stacksOf("right")), bottom = computed(() => stacksOf("bottom"));
const docks = computed(() => ({ left: left.value, right: right.value, bottom: bottom.value }));
const sz = computed(() => layout.value.sizes);
// (the modules: 8 px apart and from the edge; the top bar 50, the workspaces 38, the status line 22)
const grid = computed(() => {
  const L = left.value.length, R = right.value.length, B = bottom.value.length;
  const row = (mid) => `"${[L && "left", mid, R && "right"].filter(Boolean).join(" ")}"`;
  const span = (a) => `"${Array(1 + !!L + !!R).fill(a).join(" ")}"`;
  return {
    gridTemplateColumns: [L && `${sz.value.left}px`, "minmax(0, 1fr)", R && `${sz.value.right}px`].filter(Boolean).join(" "),
    gridTemplateRows: `50px 38px minmax(0, 1fr) ${B ? sz.value.bottom : 0}px 22px`,
    gridTemplateAreas: [span("top"), span("ws"), row("view"), row(B ? "bottom" : "view"), span("status")].join(" "),
  };
});
function resize(dock, e) {
  const el = e.currentTarget;
  el.setPointerCapture(e.pointerId);
  const move = (ev) => setSize(dock, dock === "left" ? ev.clientX - 12 : dock === "right" ? innerWidth - ev.clientX - 12 : innerHeight - ev.clientY - 42);
  const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
}
// two stacks in a dock: the line between them
function split(dock, e) {
  const el = e.currentTarget, box = el.parentElement.getBoundingClientRect();
  el.setPointerCapture(e.pointerId);
  const move = (ev) => { const f = dock === "bottom" ? (ev.clientX - box.left) / box.width : (ev.clientY - box.top) / box.height; layout.value.split[dock] = Math.round(Math.max(0.15, Math.min(0.85, f)) * 100) / 100; };
  const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
}
const flexOf = (dock, k, n) => (n < 2 ? "1 1 0" : `${k ? 1 - layout.value.split[dock] : layout.value.split[dock]} 1 0`);
const resetSizes = () => resetAll();   // (Settings: every workspace's panels as they first were)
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
view.search = () => openSearch();
view.panelMenu = (items, at) => { palette.value = { title: "", placeholder: "Where it goes…", items, at }; };   // (a panel's tab, right-clicked)
view.panels = () => { palette.value = { title: "Panels", placeholder: "Show a panel…", items: panelItems(), at: null }; };   // (the workspace bar's key)   // (the top bar's :search:)
const openSearch = () => { palette.value = { title: "", placeholder: "What to do… (type: top, undo, add chair, open cinema)", items: [...allCommands(), ...panelItems()], at: null }; };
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
  if (!mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "a" && !docPart.value?.view) { e.preventDefault(); openAdd(); return; }
  if (!mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "c" && !docPart.value?.view) { e.preventDefault(); view.vp?.cursorHome(); return; }
  if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); redo(); }
  else if (mod && e.key.toLowerCase() === "d" && COPY[state.sel?.kind]) { e.preventDefault(); copyPicked(); }
  // a timeline's keys: Ctrl C the picked ones, Ctrl V them at the playhead
  else if (mod && !e.shiftKey && e.key.toLowerCase() === "c" && state.sel?.kind === "tkey") { e.preventDefault(); copyTlKeys(picked().filter((p) => p.kind === "tkey")); }
  else if (mod && !e.shiftKey && e.key.toLowerCase() === "v" && hasKeyClip() && (state.doc === "scene" || state.doc === "asset")) { e.preventDefault(); pasteTlKeys(state.tl.t); }
  // Ctrl P: what's picked onto the active one (picked last); Alt P: off what it's on
  else if (mod && !e.altKey && e.key.toLowerCase() === "p" && !docPart.value?.view) { e.preventDefault(); parentPicked(state.multi, state.sel); }
  else if (!mod && e.altKey && e.key.toLowerCase() === "p" && !docPart.value?.view) { e.preventDefault(); unparentPicked(picked()); }
  else if (!mod && e.shiftKey && e.key.toLowerCase() === "d" && COPY[state.sel?.kind] && !docPart.value?.view) { e.preventDefault(); copyAndMove(); }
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
  else if (e.key === "Enter" && (state.tool === "outline" || state.tool === "paint" || state.tool === "road" || toolEntry(state.tool) || state.tool === "roomPoly" || state.tool === "roofPoly" || ["terrace", "pool", "bed"].includes(state.tool))) { e.preventDefault(); finishShape(); }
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
    <div v-for="dock in ['left', 'right', 'bottom']" v-show="docks[dock].length" :key="dock" class="dock" :class="dock">
      <template v-for="(st, k) in docks[dock]" :key="`${dock}${st.i}`">
        <div v-if="k" class="split" :class="dock === 'bottom' ? 'cols' : 'rows'" title="Drag: more for one, less for the other" @pointerdown="split(dock, $event)" />
        <DockStack :where="dock" :stack="st" :style="{ flex: flexOf(dock, k, docks[dock].length) }" />
      </template>
    </div>
    <Viewport v-show="state.doc !== 'move' && state.doc !== 'script'" class="view module" data-view />
    <!-- (an animation: its view in the view's place, for its keys and curves) -->
    <!-- (a script: its page takes all of the work's space: its list and boxes, the graph, its code) -->
    <ScriptView v-if="state.doc === 'script'" :key="state.file" class="view module" />
    <component :is="componentOf(docPart, 'view')" v-else-if="docPart?.view" :key="state.doc" class="view module" data-view />
    <div v-else-if="docKnown(state.doc) && !docPart" class="view module needs" data-view><p><Icon name="puzzle" :size="18" /> This kind of file needs the {{ pluginLabel(docKnown(state.doc).plugin) }} plugin, off in this project (Settings → Plugins).</p></div>
    <div v-if="left.length" class="gutter cols" :style="{ left: `${sz.left + 6}px` }" title="Drag: wider or narrower (double-click: as it was)" @pointerdown="resize('left', $event)" @dblclick="unsize('left')" />
    <div v-if="right.length" class="gutter cols" :style="{ right: `${sz.right + 6}px` }" title="Drag: wider or narrower (double-click: as it was)" @pointerdown="resize('right', $event)" @dblclick="unsize('right')" />
    <div v-if="bottom.length" class="gutter rows" :style="{ left: `${left.length ? sz.left + 16 : 8}px`, right: `${right.length ? sz.right + 16 : 8}px`, bottom: `${sz.bottom + 36}px` }" title="Drag: taller or lower (double-click: as it was)" @pointerdown="resize('bottom', $event)" @dblclick="unsize('bottom')" />
    <!-- a tab being dragged: where it would go -->
    <div v-if="drag.id && drag.box" class="dropzone" :style="{ left: `${drag.box.left}px`, top: `${drag.box.top}px`, width: `${drag.box.width}px`, height: `${drag.box.height}px` }" />
    <div v-if="drag.id" class="dragchip" :style="{ left: `${Math.min(drag.x + 12, 99999)}px`, top: `${drag.y + 10}px` }">{{ titleOf(drag.id) }}<small>{{ drag.to?.window ? " · a window of its own" : drag.to ? "" : " · let go outside the window: a window of its own" }}</small></div>
    <PanelWindow v-for="w in windows" :key="w.id" :win="w" />
    <NetworkMap v-if="state.netMap && state.doc === 'scene'" />
    <ColorPicker />
    <HelpPage />
    <Settings v-if="state.page === 'settings'" class="page module" @reset-panels="resetSizes" />
    <Browser v-else-if="state.page === 'browse'" class="page module" />
    <PlayPage v-else-if="state.page === 'play' && state.doc === 'scene' && state.scene" :key="state.file" class="page module" />
    <WorldPage v-else-if="state.page === 'world'" class="page module" />
    <footer class="status">
      <b v-if="pickedText">{{ pickedText }}</b>
      <span id="hints" class="hints" />
      <component :is="componentOf(x.entry)" v-for="x in slotEntries('status')" :key="x.plugin" class="plugstat" />   <!-- (the plugins': docs/plugins.md) -->
      <span class="right snapnow" :class="{ off: !state.snap.on }"><Icon name="magnet" :size="12" /> {{ state.snap.on ? SNAP_LABEL[state.snap.to] : "off" }}</span>
    </footer>
    <Palette v-if="palette" v-bind="palette" @close="palette = null">
      <template #icon="{ item }"><Badge v-if="item.badge" :of="item" :size="14" /><Icon v-else :name="item.icon" :size="14" /></template>
    </Palette>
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
.page { grid-row: 3 / 5; grid-column: 1 / -1; z-index: 10; }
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
.view { grid-area: view; }
/* the docks: their stacks one over the other (under the view: side by side), 8 px apart */
.dock { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; position: relative; }
.dock.left { grid-area: left; }
.dock.right { grid-area: right; }
.dock.bottom { grid-area: bottom; flex-direction: row; }
.split { flex: none; margin: -7px 0; height: 6px; cursor: row-resize; border-radius: 3px; z-index: 5; }
.split.cols { margin: 0 -7px; width: 6px; height: auto; cursor: col-resize; }
.split:hover { background: var(--accent-soft); }
/* dragging a panel's tab: the zone it'd go to, lit; a chip with its name by the pointer */
.dropzone { position: fixed; z-index: 60; pointer-events: none; border-radius: var(--radius); background: color-mix(in srgb, var(--active) 18%, transparent); box-shadow: inset 0 0 0 2px var(--active); transition: all .08s; }
.dragchip { position: fixed; z-index: 61; pointer-events: none; padding: 4px 9px; border-radius: 7px; background: var(--float, var(--panel)); color: var(--ink); box-shadow: var(--module-shadow), var(--shadow, none); font-weight: 600; white-space: nowrap; }
.dragchip small { font-weight: 400; color: var(--ink-2); }
/* a plugin's kind of file with its plugin off: what it needs, in the middle */
.needs { display: grid; place-items: center; color: var(--ink-2); font-size: 13px; }
.needs p { display: flex; gap: 8px; align-items: center; max-width: 420px; text-align: center; }
</style>
