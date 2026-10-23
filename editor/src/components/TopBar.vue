<script setup>
// The bar at the top: scenes, assets, materials, characters or moves, which one, undo / redo, and how saving is
// going. ＋ New asset / material / character / animation makes one (a file of its own).
import { computed, ref } from "vue";
import ExportDialog from "./ExportDialog.vue";
const exporting = ref(false);
import { state, open, undo, redo, newItem, status, isCast } from "../store.js";
import { LIBRARY_BY_ID, CHARACTERS, MOVE_LIST, MATERIALS } from "@engine/index.js";

const groups = computed(() => {
  const g = {};
  for (const s of state.scenes) (g[s.file.split("/").slice(0, -1).join("/")] ||= []).push(s);
  return g;
});
const lastUndo = computed(() => state.undo.at(-1));
const lastRedo = computed(() => state.redo.at(-1));
// (the one being edited: its working copy, as it changes; the library isn't something Vue watches)
const asset = (a) => (a.file === state.file && state.scene ? state.scene : LIBRARY_BY_ID[a.id] || { emoji: "🧩", label: a.id });
const material = (m) => (m.file === state.file && state.scene ? state.scene : MATERIALS[m.id] || { emoji: "🎨", label: m.id });
const character = (c) => (c.file === state.file && state.scene ? state.scene : CHARACTERS[c.id] || { emoji: "🙂", label: c.id });
// the cast first, then the others by name
const characters = computed(() => [...state.characters].sort((a, b) => (isCast(b.id) - isCast(a.id)) || character(a).label.localeCompare(character(b).label)));
// the animations (the engine's: the one being edited as it is now)
const moves = computed(() => (state.version, MOVE_LIST.map((m) => ({ file: `${state.config?.content?.moves}/${m.id}.json`, ...(state.doc === "move" && state.scene?.id === m.id ? state.scene : m) }))));
// the other kind: the last one of it opened, else the first
const last = { scene: null, asset: null, material: null, character: null, move: null };
function switchTo(doc) {
  if (doc === state.doc) return;
  last[state.doc] = state.file;
  const first = { asset: state.assets.find((a) => a.data)?.file, material: state.materials[0]?.file, character: characters.value[0]?.file, move: moves.value[0]?.file, scene: (state.scenes.find((s) => s.id === "house") || state.scenes[0])?.file };
  const file = last[doc] || first[doc];
  if (file) open(file);
}
async function make(kind) {
  const label = prompt({ asset: "A new asset: its name (a stool, a lamp…)", material: "A new material: its name (Cherry wood, Blue velvet…)", character: "A new character: their name (Grandma, the baker…)", move: "A new animation: its name (Cheer, Jump…)" }[kind])?.trim();
  if (!label) return;
  const id = label.toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : "")).replace(/^[^a-z]+/, "");
  const emoji = prompt("And an emoji for it", { asset: "🧩", material: "🎨", character: "🙂", move: "🕺" }[kind])?.trim() || "🧩";
  try { await newItem(kind, id, emoji, label); } catch (e) { status(`Couldn't make it: ${e.message}`, false); }
}
</script>

<template>
  <header class="bar">
    <strong class="name">🎬 Editor</strong>
    <span class="seg">
      <button :class="{ on: state.doc === 'scene' }" title="Scenes: the house, the islands" @click="switchTo('scene')">🎬 Scenes</button>
      <button :class="{ on: state.doc === 'asset' }" title="The asset library: the things placed in the scenes" @click="switchTo('asset')">🧩 Assets</button>
      <button :class="{ on: state.doc === 'material' }" title="The materials: what things are made of (oak, linen, brass…), for any asset or scene" @click="switchTo('material')">🎨 Materials</button>
      <button v-if="state.config?.content?.characters" :class="{ on: state.doc === 'character' }" title="The characters: the cast, and anyone a scene has as a local" @click="switchTo('character')">🙂 Characters</button>
      <button :class="{ on: state.doc === 'move' }" title="The animations: how they move when they do something (cheer, dance…)" @click="switchTo('move')">🕺 Moves</button>
    </span>
    <select v-if="state.doc === 'scene'" :value="state.file" aria-label="Scene" @change="open($event.target.value)">
      <optgroup v-for="(list, dir) in groups" :key="dir" :label="dir">
        <option v-for="s in list" :key="s.file" :value="s.file">{{ s.emoji }} {{ s.label }}</option>
      </optgroup>
    </select>
    <template v-else-if="state.doc === 'asset'">
      <select :value="state.file" aria-label="Asset" @change="open($event.target.value)">
        <option v-for="a in state.assets" :key="a.file" :value="a.file" :disabled="!a.data" :title="a.data ? '' : 'written as code: Make it editable in the asset workshop first'">
          {{ asset(a).emoji }} {{ asset(a).label }}{{ a.data ? "" : " (code)" }}
        </option>
      </select>
      <button class="btn" title="A new asset: a file of its own in the library" @click="make('asset')">＋ New asset</button>
    </template>
    <template v-else-if="state.doc === 'material'">
      <select :value="state.file" aria-label="Material" @change="open($event.target.value)">
        <option v-for="m in state.materials" :key="m.file" :value="m.file">{{ material(m).emoji }} {{ material(m).label }}</option>
      </select>
      <button class="btn" title="A new material: a file of its own, for every asset and scene" @click="make('material')">＋ New material</button>
    </template>
    <template v-else-if="state.doc === 'move'">
      <select :value="state.file" aria-label="Animation" @change="open($event.target.value)">
        <option v-for="m in moves" :key="m.file" :value="m.file">{{ m.emoji }} {{ m.label }}</option>
      </select>
      <button class="btn" title="A new animation: a file of its own" @click="make('move')">＋ New animation</button>
    </template>
    <template v-else>
      <select :value="state.file" aria-label="Character" @change="open($event.target.value)">
        <option v-for="c in characters" :key="c.file" :value="c.file">{{ character(c).emoji }} {{ character(c).label }}{{ isCast(c.id) ? " (the cast)" : "" }}</option>
      </select>
      <button class="btn" title="A new character: a file of their own" @click="make('character')">＋ New character</button>
    </template>
    <button v-if="state.doc === 'scene' && state.scene" class="btn" title="A picture, a video, a web page that plays it" @click="exporting = true">⤓ Export</button>
    <ExportDialog v-if="exporting" @close="exporting = false" />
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
