<script setup>
// The bar at the top: where you are (your project or the engine's starter pack), the kinds of file (the last one of a
// kind opened, in its tab), the files open in tabs (FileTabs.vue), Browse (+), undo / redo, how saving is going, Find,
// Settings. Under it, the file's workspaces, Play and Export (WorkspaceBar.vue).
import { view } from "../viewapi.js";
import { computed } from "vue";
import { state, open, undo, redo, isCast, moveFile, askNew } from "../store.js";
import { CHARACTERS, MOVE_LIST } from "@engine/index.js";
import FileTabs from "./FileTabs.vue";

const lastUndo = computed(() => state.undo.at(-1));
const lastRedo = computed(() => state.redo.at(-1));
const character = (c) => CHARACTERS[c.id] || { label: c.id };
// (the cast first, then the others by name)
const characters = computed(() => [...state.characters].sort((a, b) => (isCast(b.id) - isCast(a.id)) || character(a).label.localeCompare(character(b).label)));
// where you are: your project, or the engine's starter pack (cat run engine)
const where = computed(() => (state.config?.solo
  ? { icon: "toolbox", text: "Engine · starter pack", tip: "The engine on its own: what you make and change goes into its starter pack (content/)" }
  : { icon: "folder", text: state.config?.name || "Project", tip: "Your project: what you make and change is saved here. The starter pack's things are read-only: change one and it's copied into your project" }));
const KINDS = [
  { doc: "scene", icon: "clapperboard", tip: "Scenes: the house, the islands" },
  { doc: "asset", icon: "box", tip: "The asset library: the things placed in the scenes" },
  { doc: "material", icon: "palette", tip: "The materials: what things are made of (oak, linen, brass…), for any asset or scene" },
  { doc: "character", icon: "cat", tip: "The characters: the cast, and anyone a scene has as a local", needs: "characters" },
  { doc: "move", icon: "person", tip: "The animations: how they move when they do something (cheer, dance…)" },
  { doc: "script", icon: "script", tip: "Scripts: pieces of story, as boxes and arrows (or code). A world plays them, one after the other" },
];
// a kind: its tab if one is open (the last one used), else its first file in a new tab
function openKind(doc) {
  state.page = null;
  if (doc === state.doc) return;
  const tab = state.tabs.find((t) => t.doc === doc);
  if (tab) return open(tab.file);
  const first = { asset: state.assets.find((a) => a.data)?.file, material: state.materials[0]?.file, character: characters.value[0]?.file,
    move: MOVE_LIST[0] && moveFile(MOVE_LIST[0].id), script: state.scripts[0]?.file, scene: (state.scenes.find((s) => s.id === "house") || state.scenes[0])?.file }[doc];
  if (first) open(first);
  else if (doc === "script") askNew("script");   // (none yet: the first one)
}
// Browse (+): every file, with pictures; picked: in a tab
function browse() { state.browse.kind = state.doc === "script" ? "scene" : state.doc; state.browse.group = null; state.page = state.page === "browse" ? null : "browse"; }
const toggle = (page) => { state.page = state.page === page ? null : page; };
</script>

<template>
  <header class="bar">
    <strong class="name" :title="where.tip"><Icon name="cat" :size="16" /></strong>
    <span v-if="state.config" class="where" :class="{ solo: state.config.solo }" :title="where.tip"><Icon :name="where.icon" :size="12" /> {{ where.text }}</span>
    <span class="kinds">
      <template v-for="k in KINDS" :key="k.doc">
        <button v-if="!k.needs || state.config?.content?.[k.needs]" class="ib" :class="{ on: !state.page && state.doc === k.doc }" :title="k.tip" :aria-label="k.tip" @click="openKind(k.doc)"><Icon :name="k.icon" :size="15" /></button>
      </template>
      <button class="ib" :class="{ on: state.page === 'world' }" title="The world: where the scenes go, how their paths join" aria-label="World" @click="toggle('world')"><Icon name="earth" :size="15" /></button>
    </span>
    <span class="sep" />
    <FileTabs class="files" />
    <button class="ib add" :class="{ on: state.page === 'browse' }" title="Open: every scene, asset, material, character and animation, with pictures; picked, it opens in a tab (Ctrl O)" aria-label="Open" @click="browse"><Icon name="plus" :size="15" /></button>
    <span class="spacer" />
    <button class="ib" :disabled="!state.undo.length" :title="lastUndo ? `Undo: ${lastUndo} (Ctrl Z)` : 'Nothing to undo'" aria-label="Undo" @click="undo"><Icon name="undo" :size="15" /></button>
    <button class="ib" :disabled="!state.redo.length" :title="lastRedo ? `Redo: ${lastRedo} (Ctrl Y)` : 'Nothing to redo'" aria-label="Redo" @click="redo"><Icon name="redo" :size="15" /></button>
    <span class="status" :class="{ off: !state.status.ok }" :title="state.status.text">{{ state.status.text }}</span>
    <button class="ib" title="Find anything to do: a tool, a mode, a floor, a scene to open… (F3 · Ctrl K)" aria-label="Find" @click="view.search?.()"><Icon name="search" :size="15" /></button>
    <button class="ib" :class="{ on: state.page === 'settings' }" title="The editor's own settings: its theme, hints, snapping" aria-label="Settings" @click="toggle('settings')"><Icon name="settings" :size="15" /></button>
  </header>
</template>

<style scoped>
.bar { display: flex; align-items: stretch; gap: 6px; min-width: 0; overflow: hidden; padding: 0 6px 0 10px; background: var(--chrome); color: var(--chrome-ink); border-bottom: 1px solid var(--chrome-line); }
.bar > * { align-self: center; }
.name { display: flex; align-items: center; color: var(--chrome-ink); }
.where { display: flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 3px; background: var(--panel-3); white-space: nowrap; cursor: default; max-width: 180px; overflow: hidden; text-overflow: ellipsis; }
.where.solo { background: var(--hot); color: var(--hot-ink); }
.kinds { display: flex; gap: 1px; }
.files { align-self: stretch; flex: 0 1 auto; min-width: 0; }
.spacer { flex: 1; }
.sep { width: 1px; height: 18px; background: var(--line-2); opacity: .8; }
.ib { display: grid; place-items: center; flex: none; border: 0; background: none; width: 28px; height: 26px; border-radius: 3px; cursor: pointer; color: var(--chrome-ink-2); }
.ib:hover:not(:disabled) { background: var(--panel-3); color: var(--chrome-ink); }
.ib.on { color: var(--chrome-ink); background: var(--panel-3); box-shadow: inset 0 -2px 0 var(--chrome-tab); }
.ib:disabled { opacity: .35; cursor: default; }
.status { font-size: 11px; font-weight: 500; color: var(--chrome-ink-2); max-width: 260px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin: 0 4px; }
.status::before { content: "● "; color: var(--good); }
.status.off::before { color: var(--red); }
@media (max-width: 1250px) { .where { display: none; } .status { max-width: 140px; } }
</style>
