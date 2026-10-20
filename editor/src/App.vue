<script setup>
// The editor's layout: the bar at the top, the scene's things on the left, the 3D view in the middle with the asset
// library under it, the selected thing's settings on the right. Keys: Ctrl Z / Ctrl Y undo and redo, Del deletes,
// Ctrl D copies, M mirrors a part (an asset), Esc lets go, F frames.
import { onMounted, onBeforeUnmount } from "vue";
import { state, start, undo, redo, select } from "./store.js";
import { removeItem, copyItem, removePart, copyPart, removeLocal, copyLocal, removeWall, removeRoom, removeGroup, copyGroup, removeStep, removeNode, removePlacePoint, mirrorPart } from "./actions.js";
import TopBar from "./components/TopBar.vue";
import Outliner from "./components/Outliner.vue";
import Viewport from "./components/Viewport.vue";
import Properties from "./components/Properties.vue";
import AssetBrowser from "./components/AssetBrowser.vue";

const COPY = { item: copyItem, part: copyPart, local: copyLocal, group: copyGroup };
const REMOVE = { item: removeItem, part: removePart, local: removeLocal, wall: removeWall, room: removeRoom, group: removeGroup, route: (_, s) => removeStep(s.key, s.j), node: removeNode,
  place: (_, s) => s.k !== undefined && removePlacePoint(s.name, s.owner, s.k) };
const key = (sel) => sel.i ?? sel.id ?? sel.name;
function keys(e) {
  if (e.target.matches?.("input, select, textarea")) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); redo(); }
  else if (mod && e.key.toLowerCase() === "d" && COPY[state.sel?.kind]) { e.preventDefault(); COPY[state.sel.kind](key(state.sel)); }
  else if ((e.key === "Delete" || e.key === "Backspace") && REMOVE[state.sel?.kind]) { e.preventDefault(); REMOVE[state.sel.kind](key(state.sel), state.sel); }
  else if (!mod && e.key.toLowerCase() === "m" && state.doc === "asset" && state.sel?.kind === "part") mirrorPart(state.sel.i);
  else if (e.key === "Escape") {
    if (state.linking) state.linking = null;
    else if (state.tool && state.draft) state.draft = null;   // a wall being drawn: ends there
    else if (state.tool) state.tool = null;
    else if (state.placing) state.placing = null;
    else select(null);
  }
}
onMounted(() => { addEventListener("keydown", keys); start().catch((e) => { state.error = e.message; }); });
onBeforeUnmount(() => removeEventListener("keydown", keys));
</script>

<template>
  <div class="app">
    <TopBar class="top" />
    <Outliner class="left" />
    <Viewport class="view" />
    <AssetBrowser class="bottom" />
    <Properties class="right" />
  </div>
</template>

<style scoped>
.app {
  height: 100vh;
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr) 300px;
  grid-template-rows: 48px minmax(0, 1fr) 168px;
  grid-template-areas: "top top top" "left view right" "left bottom right";
}
.top { grid-area: top; }
.left { grid-area: left; }
.view { grid-area: view; }
.bottom { grid-area: bottom; }
.right { grid-area: right; }
</style>
