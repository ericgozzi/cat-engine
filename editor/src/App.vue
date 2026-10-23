<script setup>
// The editor's layout: the bar at the top, the scene's things on the left, the 3D view in the middle with the asset
// library under it, the selected thing's settings on the right. Keys: Ctrl Z / Ctrl Y undo and redo, Del deletes,
// Ctrl D copies, M mirrors a part (an asset), Tab edits a mesh's shape, Esc lets go, F frames.
import { computed, onMounted, onBeforeUnmount } from "vue";
import { state, start, undo, redo, select } from "./store.js";
import { removeItem, copyItem, removePart, copyPart, removeLocal, copyLocal, removeWall, removeRoom, removeGroup, copyGroup, removeStep, removeNode, removePlacePoint, mirrorPart, editMesh, setEmode, meshOp,
  removeClip, removeTlKey, removeTrack } from "./actions.js";
import TopBar from "./components/TopBar.vue";
import Outliner from "./components/Outliner.vue";
import Viewport from "./components/Viewport.vue";
import MovesView from "./components/MovesView.vue";
import Properties from "./components/Properties.vue";
import AssetBrowser from "./components/AssetBrowser.vue";
import TimelinePanel from "./components/TimelinePanel.vue";

// under the view: a scene's timeline, or an asset's animation (else the library)
const timeline = computed(() => (state.doc === "scene" || state.doc === "asset") && state.bottom === "timeline");
const COPY = { item: copyItem, part: copyPart, local: copyLocal, group: copyGroup };
const REMOVE = { item: removeItem, part: removePart, local: removeLocal, wall: removeWall, room: removeRoom, group: removeGroup, route: (_, s) => removeStep(s.key, s.j), node: removeNode,
  place: (_, s) => s.k !== undefined && removePlacePoint(s.name, s.owner, s.k),
  clip: (_, s) => removeClip(s.t, s.i), tkey: (_, s) => removeTlKey(s.t, s.i), track: (_, s) => removeTrack(s.t) };
const key = (sel) => sel.i ?? sel.id ?? sel.name;
// ✏️ editing a mesh's shape: Tab done, 1 points, 2 edges, 3 faces, 4 sculpt, E extrude, I inset, M merge, X / Del delete, A all, Esc lets go
const MESH_KEYS = { e: "extrude", i: "inset", m: "merge", x: "delete", delete: "delete", backspace: "delete", a: "all" };
function meshKeys(e) {
  const k = e.key.toLowerCase();
  if (e.key === "Tab") { e.preventDefault(); editMesh(false); return true; }
  if (e.key === "Escape") { if (state.mesh.sel.length) state.mesh.sel = []; else editMesh(false); return true; }
  if (e.ctrlKey || e.metaKey) return false;
  if (["1", "2", "3", "4"].includes(e.key)) { setEmode(["point", "edge", "face", "sculpt"][Number(e.key) - 1]); return true; }
  if (MESH_KEYS[k]) { e.preventDefault(); meshOp(MESH_KEYS[k]); return true; }
  return false;
}
function keys(e) {
  if (e.target.matches?.("input, select, textarea")) return;
  if (state.mesh && meshKeys(e)) return;
  if (e.key === "Tab" && state.sel?.kind === "part" && state.scene?.parts?.[state.sel.i]?.shape === "mesh") { e.preventDefault(); editMesh(true); return; }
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
  <div class="app" :class="{ tall: timeline }">
    <TopBar class="top" />
    <Outliner class="left" />
    <Viewport v-show="state.doc !== 'move'" class="view" />
    <MovesView v-if="state.doc === 'move'" class="view" />
    <TimelinePanel v-if="timeline" class="bottom" />
    <AssetBrowser v-else class="bottom" />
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
.app.tall { grid-template-rows: 48px minmax(0, 1fr) 250px; }   /* (the timeline: room for its tracks) */
.top { grid-area: top; }
.left { grid-area: left; }
.view { grid-area: view; }
.bottom { grid-area: bottom; }
.right { grid-area: right; }
</style>
