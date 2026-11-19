<script setup>
// The files open in tabs: each with its icon (the user's emoji, else its kind's), its name, × to close it (a
// middle-click too). Drag one to move it. Closing is always safe: everything is saved as it's changed. The tab in front
// keeps its look while a page (Browse, Settings…) covers the work.
import { ref } from "vue";
import { state, switchTab, closeTab, moveTab, isStarter } from "../store.js";

const KIND_ICON = { scene: "clapperboard", asset: "box", material: "palette", character: "cat", move: "person", script: "script" };
const KIND_NAME = { scene: "a scene", asset: "an asset", material: "a material", character: "a character", move: "an animation", script: "a script" };
const dragging = ref(-1), over = ref(-1);
const front = (i) => { state.page = null; switchTab(i); };
const tip = (t) => `${t.label} · ${KIND_NAME[t.doc] || "a file"}\n${t.file}${isStarter(t.file) ? "\nThe starter pack's: your first change makes your own copy in the project" : ""}`;
function drop(i) { if (dragging.value >= 0) moveTab(dragging.value, i); dragging.value = over.value = -1; }
</script>

<template>
  <nav class="filetabs" aria-label="Open files">
    <div
      v-for="(t, i) in state.tabs" :key="t.file" class="ft" :class="{ on: i === state.tab, over: over === i && dragging !== i }" :title="tip(t)"
      draggable="true" role="tab" :aria-selected="i === state.tab"
      @click="front(i)" @auxclick.prevent="$event.button === 1 && closeTab(i)" @mousedown.middle.prevent
      @dragstart="dragging = i" @dragover.prevent="over = i" @dragleave="over === i && (over = -1)" @drop.prevent="drop(i)" @dragend="dragging = over = -1"
    >
      <Icon :name="t.emoji || KIND_ICON[t.doc] || 'square-dashed'" :size="13" />
      <span class="lbl">{{ t.label }}</span>
      <i v-if="isStarter(t.file)" class="starter" title="The starter pack's: a change makes it yours" />
      <button v-if="state.tabs.length > 1" class="x" :title="`Close ${t.label} (middle-click)`" :aria-label="`Close ${t.label}`" @click.stop="closeTab(i)"><Icon name="x" :size="11" /></button>
    </div>
  </nav>
</template>

<style scoped>
/* the open files: keys, the one in front pressed in */
.filetabs { display: flex; align-items: center; gap: 4px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; padding: 4px 2px; }
.filetabs::-webkit-scrollbar { display: none; }
.ft { display: flex; align-items: center; gap: 7px; flex: 0 1 auto; min-width: 70px; max-width: 200px; height: 32px; padding: 0 6px 0 11px; border-radius: 9px; color: var(--chrome-ink-2); cursor: pointer; white-space: nowrap; user-select: none; }
.ft:hover { color: var(--chrome-ink); background: var(--panel-2); }
.ft.on { color: var(--chrome-ink); background: var(--key-down); box-shadow: var(--key-down-shadow); }
.ft.over { box-shadow: inset 2px 0 0 var(--active); }
.lbl { overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
.ft.on .lbl { font-weight: 600; }
.starter { flex: none; width: 5px; height: 5px; border-radius: 50%; background: var(--active); }
.x { display: grid; place-items: center; flex: none; width: 20px; height: 20px; margin-left: auto; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer; opacity: 0; }
.ft:hover .x, .ft.on .x { opacity: .7; }
.x:hover { opacity: 1 !important; background: var(--key); box-shadow: var(--key-shadow); }
</style>
