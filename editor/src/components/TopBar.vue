<script setup>
// The bar at the top: which scene, undo / redo, and how saving is going.
import { computed } from "vue";
import { state, open, undo, redo } from "../store.js";

const groups = computed(() => {
  const g = {};
  for (const s of state.scenes) (g[s.file.split("/").slice(0, -1).join("/")] ||= []).push(s);
  return g;
});
const lastUndo = computed(() => state.undo.at(-1));
const lastRedo = computed(() => state.redo.at(-1));
</script>

<template>
  <header class="bar">
    <strong class="name">🎬 Scene editor</strong>
    <select :value="state.file" aria-label="Scene" @change="open($event.target.value)">
      <optgroup v-for="(list, dir) in groups" :key="dir" :label="dir">
        <option v-for="s in list" :key="s.file" :value="s.file">{{ s.emoji }} {{ s.label }}</option>
      </optgroup>
    </select>
    <code v-if="state.file" class="file">{{ state.file }}</code>
    <span class="spacer" />
    <button class="btn" :disabled="!state.undo.length" :title="lastUndo ? `Undo: ${lastUndo} (Ctrl Z)` : 'Nothing to undo'" @click="undo">↶ Undo</button>
    <button class="btn" :disabled="!state.redo.length" :title="lastRedo ? `Redo: ${lastRedo} (Ctrl Y)` : 'Nothing to redo'" @click="redo">↷ Redo</button>
    <span class="status" :class="{ off: !state.status.ok }">{{ state.status.text }}</span>
  </header>
</template>

<style scoped>
.bar { display: flex; align-items: center; gap: 10px; padding: 0 12px; background: var(--panel); border-bottom: 1px solid var(--line); }
.name { font-size: 14px; white-space: nowrap; }
select { width: auto; min-width: 200px; font-weight: 600; }
.file { color: var(--ink-2); }
.spacer { flex: 1; }
.status { font-size: 12px; font-weight: 600; color: var(--ink-2); max-width: 340px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.status::before { content: "● "; color: var(--good); }
.status.off::before { color: var(--red); }
@media (max-width: 900px) { .file { display: none; } }
</style>
