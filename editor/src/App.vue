<script setup>
// The editor's layout: the bar at the top, the scene's things on the left, the 3D view in the middle with the asset
// library under it, the selected thing's settings on the right. Keys: Ctrl Z / Ctrl Y undo and redo, Del deletes,
// Ctrl D copies, Esc lets go, F frames.
import { onMounted, onBeforeUnmount } from "vue";
import { state, start, undo, redo, select } from "./store.js";
import { removeItem, copyItem } from "./actions.js";
import TopBar from "./components/TopBar.vue";
import Outliner from "./components/Outliner.vue";
import Viewport from "./components/Viewport.vue";
import Properties from "./components/Properties.vue";
import AssetBrowser from "./components/AssetBrowser.vue";

function keys(e) {
  if (e.target.matches?.("input, select, textarea")) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); redo(); }
  else if (mod && e.key.toLowerCase() === "d" && state.sel?.kind === "item") { e.preventDefault(); copyItem(state.sel.i); }
  else if ((e.key === "Delete" || e.key === "Backspace") && state.sel?.kind === "item") { e.preventDefault(); removeItem(state.sel.i); }
  else if (e.key === "Escape") { if (state.placing) state.placing = null; else select(null); }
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
