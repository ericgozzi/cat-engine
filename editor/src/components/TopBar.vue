<script setup>
// The bar at the top: scenes, assets, materials, characters or moves, which one, undo / redo, and how saving is
// going. ▶ Play: the scene alive, to rehearse in (PlayPage.vue). ＋ New asset / material / character / animation makes one (a file of its own). ⚙ Settings: the editor's own.
import { view } from "../viewapi.js";
import { computed, ref } from "vue";
import ExportDialog from "./ExportDialog.vue";
const exporting = ref(false);
import { state, open, undo, redo, isCast, isStarter, moveFile, askNew } from "../store.js";
import { LIBRARY_BY_ID, CHARACTERS, MOVE_LIST, MATERIALS } from "@engine/index.js";

const lastUndo = computed(() => state.undo.at(-1));
const lastRedo = computed(() => state.redo.at(-1));
// (the one being edited: its working copy, as it changes; the library isn't something Vue watches)
const character = (c) => (c.file === state.file && state.scene ? state.scene : CHARACTERS[c.id] || { emoji: "🙂", label: c.id });
// the cast first, then the others by name
const characters = computed(() => [...state.characters].sort((a, b) => (isCast(b.id) - isCast(a.id)) || character(a).label.localeCompare(character(b).label)));
// the animations (the engine's: the one being edited as it is now)
const moves = computed(() => (state.version, MOVE_LIST.map((m) => ({ file: moveFile(m.id), ...(state.doc === "move" && state.scene?.id === m.id ? state.scene : m) }))));
// where you are: your project, or the engine's starter pack (cat run engine)
const where = computed(() => (state.config?.solo
  ? { icon: "🧰", text: "Engine · starter pack", tip: "The engine on its own: what you make and change goes into its starter pack (content/)" }
  : { icon: "📁", text: `Project · ${state.config?.name || ""}`, tip: "Your project: what you make and change is saved here. The starter pack's things are read-only: change one and it's copied into your project" }));
// the other kind: the last one of it opened, else the first
const last = { scene: null, asset: null, material: null, character: null, move: null, script: null };
// 📂 the browser, on what's open now
function browse() { state.browse.kind = state.doc === "script" ? "scene" : state.doc; state.browse.group = null; state.page = state.page === "browse" ? null : "browse"; }
function switchTo(doc) {
  state.page = null;
  if (doc === state.doc) return;
  last[state.doc] = state.file;
  const first = { asset: state.assets.find((a) => a.data)?.file, material: state.materials[0]?.file, character: characters.value[0]?.file, move: moves.value[0]?.file, script: state.scripts[0]?.file, scene: (state.scenes.find((s) => s.id === "house") || state.scenes[0])?.file };
  const file = last[doc] || first[doc];
  if (file) open(file);
  else if (doc === "script") askNew("script");   // (none yet: the first one)
}
</script>

<template>
  <header class="bar">
    <strong class="name">🎬 Editor</strong>
    <span v-if="state.config" class="where" :class="{ solo: state.config.solo }" :title="where.tip">{{ where.icon }} {{ where.text }}</span>
    <span class="tabs">
      <button :class="{ on: !state.page && state.doc === 'scene' }" title="Scenes: the house, the islands" @click="switchTo('scene')">🎬 Scenes</button>
      <button :class="{ on: !state.page && state.doc === 'asset' }" title="The asset library: the things placed in the scenes" @click="switchTo('asset')">🧩 Assets</button>
      <button :class="{ on: !state.page && state.doc === 'material' }" title="The materials: what things are made of (oak, linen, brass…), for any asset or scene" @click="switchTo('material')">🎨 Materials</button>
      <button v-if="state.config?.content?.characters" :class="{ on: !state.page && state.doc === 'character' }" title="The characters: the cast, and anyone a scene has as a local" @click="switchTo('character')">🙂 Characters</button>
      <button :class="{ on: !state.page && state.doc === 'move' }" title="The animations: how they move when they do something (cheer, dance…)" @click="switchTo('move')">🕺 Moves</button>
      <button :class="{ on: !state.page && state.doc === 'script' }" title="Scripts: pieces of story, as boxes and arrows (or code). A world plays them, one after the other" @click="switchTo('script')">🧩 Scripts</button>
      <button :class="{ on: state.page === 'world' }" title="The world: where the scenes go, how their paths join" @click="state.page = state.page === 'world' ? null : 'world'">🌍 World</button>
    </span>
    <span class="sep" />
    <button class="pick" title="📂 Browse: every scene, asset, material, character and animation, with pictures (Ctrl O)" @click="browse">
      📂 <span class="cur">{{ state.scene?.emoji }} {{ state.scene?.label || state.scene?.id || "Open…" }}</span> <span class="dd">▾</span>
    </button>
    <button v-if="state.doc === 'scene' && state.scene" class="btn" :class="{ on: state.page === 'play' }" title="▶ Play: the scene alive, to rehearse in (tell it what to do: buttons, examples, a script of your own, kept next to the scene)" @click="state.page = state.page === 'play' ? null : 'play'">▶ Play</button>
    <button v-if="state.doc === 'scene' && state.scene" class="btn" title="A picture, a video, a web page that plays it" @click="exporting = true">⤓ Export</button>
    <ExportDialog v-if="exporting" @close="exporting = false" />
    <code v-if="state.file" class="file">{{ state.file }}</code>
    <span v-if="state.file && isStarter(state.file)" class="starter" title="The starter pack's: your first change makes your own copy in the project (theirs stays as it was)">starter pack · a change makes it yours</span>
    <span class="spacer" />
    <button class="ib" :disabled="!state.undo.length" :title="lastUndo ? `Undo: ${lastUndo} (Ctrl Z)` : 'Nothing to undo'" aria-label="Undo" @click="undo">↶</button>
    <button class="ib" :disabled="!state.redo.length" :title="lastRedo ? `Redo: ${lastRedo} (Ctrl Y)` : 'Nothing to redo'" aria-label="Redo" @click="redo">↷</button>
    <span class="status" :class="{ off: !state.status.ok }">{{ state.status.text }}</span>
    <button class="btn find" title="Find anything to do: a tool, a mode, a floor, a scene to open… (F3 · Ctrl K)" @click="view.search?.()">🔍</button>
    <span class="tabs"><button :class="{ on: state.page === 'settings' }" title="The editor's own settings: its theme, hints, snapping" @click="state.page = state.page === 'settings' ? null : 'settings'">⚙ Settings</button></span>
  </header>
</template>

<style scoped>
.bar { display: flex; align-items: stretch; gap: 8px; padding: 0 0 0 10px; background: var(--chrome); color: var(--chrome-ink); border-bottom: 1px solid var(--chrome-line); }
.bar > * { align-self: center; }
.name { font-size: 13px; white-space: nowrap; padding-right: 6px; }
.pick { display: flex; align-items: center; gap: 6px; height: 24px; min-width: 200px; max-width: 320px; padding: 0 8px; border: 0; border-radius: 4px; background: var(--panel-3); color: var(--chrome-ink); font-weight: 600; cursor: pointer; }
.pick:hover { box-shadow: 0 0 0 1px var(--accent); }
.pick .cur { flex: 1; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pick .dd { color: var(--chrome-ink-2); font-size: 10px; }
.bar :deep(.btn) { background: var(--panel-3); border-color: transparent; color: var(--chrome-ink); }
.file { color: var(--chrome-ink-2); background: none; }
.where { font-size: 11.5px; font-weight: 600; padding: 2px 8px; border-radius: 3px; background: var(--panel-3); white-space: nowrap; cursor: default; }
.where.solo { background: var(--hot); color: var(--hot-ink); }
.starter { font-size: 11px; padding: 1px 6px; border-radius: 3px; background: var(--panel-3); color: var(--chrome-ink-2); white-space: nowrap; }
.spacer { flex: 1; }
.sep { width: 1px; height: 18px; background: var(--chrome-line); opacity: .8; }
/* the workspaces (and ⚙ Settings): tabs, the one in use underlined */
.tabs { display: flex; align-self: stretch; }
.tabs button { border: 0; background: none; padding: 0 10px; font-weight: 500; cursor: pointer; color: var(--chrome-ink-2); white-space: nowrap; box-shadow: inset 0 -2px 0 transparent; }
.tabs button:hover { color: var(--chrome-ink); }
.tabs button.on { color: var(--chrome-ink); font-weight: 600; box-shadow: inset 0 -2px 0 var(--chrome-tab); }
.ib { border: 0; background: none; width: 26px; height: 24px; border-radius: 4px; cursor: pointer; color: var(--chrome-ink); font-size: 14px; }
.ib:hover:not(:disabled) { background: var(--panel-3); }
.ib:disabled { opacity: .35; cursor: default; }
.status { font-size: 11.5px; font-weight: 500; color: var(--chrome-ink-2); max-width: 300px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-right: 4px; }
.status::before { content: "● "; color: var(--good); }
.status.off::before { color: var(--red); }
@media (max-width: 1100px) { .file { display: none; } }
.find { white-space: nowrap; padding: 2px 8px; font-size: 15px; }
</style>
