<script setup>
// The bar at the top: scenes or assets, which one, undo / redo, and how saving is going. ＋ New asset makes one (a
// file in the library, no parts yet).
import { computed } from "vue";
import { state, open, undo, redo, newAsset, status } from "../store.js";
import { LIBRARY_BY_ID } from "@engine/index.js";

const groups = computed(() => {
  const g = {};
  for (const s of state.scenes) (g[s.file.split("/").slice(0, -1).join("/")] ||= []).push(s);
  return g;
});
const lastUndo = computed(() => state.undo.at(-1));
const lastRedo = computed(() => state.redo.at(-1));
// (the one being edited: its working copy, as it changes; the library isn't something Vue watches)
const asset = (a) => (a.file === state.file && state.scene ? state.scene : LIBRARY_BY_ID[a.id] || { emoji: "🧩", label: a.id });
// the other kind: the last one of it opened, else the first
const last = { scene: null, asset: null };
function switchTo(doc) {
  if (doc === state.doc) return;
  last[state.doc] = state.file;
  const file = last[doc] || (doc === "asset" ? state.assets.find((a) => a.data)?.file : (state.scenes.find((s) => s.id === "house") || state.scenes[0])?.file);
  if (file) open(file);
}
async function makeAsset() {
  const label = prompt("A new asset: its name (a stool, a lamp…)")?.trim();
  if (!label) return;
  const id = label.toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : "")).replace(/^[^a-z]+/, "");
  const emoji = prompt("And an emoji for it", "🧩")?.trim() || "🧩";
  try { await newAsset(id, emoji, label); } catch (e) { status(`Couldn't make it: ${e.message}`, false); }
}
</script>

<template>
  <header class="bar">
    <strong class="name">🎬 Editor</strong>
    <span class="seg">
      <button :class="{ on: state.doc === 'scene' }" title="Scenes: the house, the islands" @click="switchTo('scene')">🎬 Scenes</button>
      <button :class="{ on: state.doc === 'asset' }" title="The asset library: the things placed in the scenes" @click="switchTo('asset')">🧩 Assets</button>
    </span>
    <select v-if="state.doc === 'scene'" :value="state.file" aria-label="Scene" @change="open($event.target.value)">
      <optgroup v-for="(list, dir) in groups" :key="dir" :label="dir">
        <option v-for="s in list" :key="s.file" :value="s.file">{{ s.emoji }} {{ s.label }}</option>
      </optgroup>
    </select>
    <template v-else>
      <select :value="state.file" aria-label="Asset" @change="open($event.target.value)">
        <option v-for="a in state.assets" :key="a.file" :value="a.file" :disabled="!a.data" :title="a.data ? '' : 'written as code: Make it editable in the asset workshop first'">
          {{ asset(a).emoji }} {{ asset(a).label }}{{ a.data ? "" : " (code)" }}
        </option>
      </select>
      <button class="btn" title="A new asset: a file of its own in the library" @click="makeAsset">＋ New asset</button>
    </template>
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
.seg { display: inline-flex; background: var(--panel-2); border-radius: 999px; padding: 2px; }
.seg button { border: 0; background: none; padding: 3px 10px; border-radius: 999px; font-weight: 600; cursor: pointer; color: var(--ink-2); white-space: nowrap; }
.seg button.on { background: var(--panel); color: var(--ink); box-shadow: 0 1px 3px rgba(0,0,0,.15); }
.status { font-size: 12px; font-weight: 600; color: var(--ink-2); max-width: 340px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.status::before { content: "● "; color: var(--good); }
.status.off::before { color: var(--red); }
@media (max-width: 1100px) { .file { display: none; } }
</style>
