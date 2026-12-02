<script setup>
// The bar at the top: where you are (your project or the engine's starter pack), the kinds of file (the last one of a
// kind opened, in its tab), the files open in tabs (FileTabs.vue), Browse (+), undo / redo, how saving is going, Find,
// Settings. Under it, the file's workspaces, Play and Export (WorkspaceBar.vue).
import { docEntry, docEntries, editorApi } from "../plugins.js";
import { view } from "../viewapi.js";
import { plainLabel } from "../icons.js";
import { computed } from "vue";
import { state, open, undo, redo, isCast, moveFile, askNew } from "../store.js";
import { CHARACTERS, MOVE_LIST } from "@engine/index.js";
import FileTabs from "./FileTabs.vue";
import { openAppMenu } from "../desktop.js";

const inApp = !!window.catEngine?.menu;   // (the desktop app: the cat opens its menu)

const lastUndo = computed(() => plainLabel(state.undo.at(-1) || ""));
const lastRedo = computed(() => plainLabel(state.redo.at(-1) || ""));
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
  { doc: "script", icon: "script", tip: "Scripts: pieces of story, as boxes and arrows (or code). A world plays them, one after the other" },
];
// (the plugins' kinds of file too, before the scripts: docs/plugins.md, the doc slot)
const kinds = computed(() => [...KINDS.filter((k) => k.doc !== "script"), ...docEntries().map((e) => ({ doc: e.id, icon: e.icon, tip: e.tip || e.label })), ...KINDS.filter((k) => k.doc === "script")]);
// a kind: its tab if one is open (the last one used), else its first file in a new tab
function openKind(doc) {
  state.page = null;
  if (doc === state.doc) return;
  const tab = state.tabs.find((t) => t.doc === doc);
  if (tab) return open(tab.file);
  const first = { asset: state.assets.find((a) => a.data)?.file, material: state.materials[0]?.file, character: characters.value[0]?.file,
    move: MOVE_LIST[0] && moveFile(MOVE_LIST[0].id), script: state.scripts[0]?.file, scene: (state.scenes.find((s) => s.id === "house") || state.scenes[0])?.file }[doc];
  const theirs = docEntry(doc)?.first?.(editorApi);   // (a plugin's kind of file: its first one)
  if (first || theirs) open(first || theirs);
  else if (doc === "script") askNew("script");   // (none yet: the first one)
}
// Browse (+): every file, with pictures; picked: in a tab
function browse() { state.browse.kind = state.doc === "script" ? "scene" : state.doc; state.browse.group = null; state.page = state.page === "browse" ? null : "browse"; }
const toggle = (page) => { state.page = state.page === page ? null : page; };
</script>

<template>
  <header class="bar">
    <button v-if="inApp" class="name app" title="The menu: projects, windows, the docs" aria-label="Menu" @click="openAppMenu($event.currentTarget)"><Icon name="cat" :size="19" /></button>
    <strong v-else class="name" :title="where.tip"><Icon name="cat" :size="19" /></strong>
    <span v-if="state.config" class="where" :class="{ solo: state.config.solo }" :title="where.tip"><Icon :name="where.icon" :size="12" /> {{ where.text }}</span>
    <span class="kinds">
      <template v-for="k in kinds" :key="k.doc">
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
    <!-- how saving is going: an OLED readout -->
    <span class="status" role="status" :class="{ off: !state.status.ok }" :title="plainLabel(state.status.text)"><i /><Label :text="state.status.text" :size="12" /></span>
    <button class="ib" title="Find anything to do: a tool, a mode, a floor, a scene to open… (F3 · Ctrl K)" aria-label="Find" @click="view.search?.()"><Icon name="search" :size="15" /></button>
    <button class="ib" :class="{ on: state.page === 'settings' }" title="The editor's own settings: its theme, hints, snapping" aria-label="Settings" @click="toggle('settings')"><Icon name="settings" :size="15" /></button>
  </header>
</template>

<style scoped>
.bar { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 0 10px 0 14px; color: var(--chrome-ink); }
.name { display: flex; align-items: center; color: var(--chrome-ink); margin-right: 2px; }
.name.app { padding: 4px; margin-left: -4px; border: 0; border-radius: 8px; background: none; cursor: pointer; }
.name.app:hover { background: var(--key); color: var(--active); }
.where { display: flex; align-items: center; gap: 6px; height: 28px; font-size: 11px; font-weight: 600; padding: 0 10px; border-radius: 8px; background: var(--screen); color: var(--screen-ink-2); box-shadow: var(--screen-shadow); white-space: nowrap; cursor: default; max-width: 180px; overflow: hidden; text-overflow: ellipsis; }
.where.solo { color: var(--active); }
.kinds { display: flex; gap: 5px; }
.files { align-self: center; flex: 0 1 auto; min-width: 0; }
.spacer { flex: 1; }
.sep { width: 1px; height: 22px; background: var(--line); }
/* round hardware keys; the one in use a light cap */
.ib { display: grid; place-items: center; flex: none; border: 0; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); }
.ib:hover:not(:disabled) { filter: brightness(1.1); }
.ib.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.ib:disabled { opacity: .4; cursor: default; }
.status { display: flex; align-items: center; gap: 7px; height: 30px; padding: 0 10px; border-radius: 8px; background: var(--screen); color: var(--screen-ink); box-shadow: var(--screen-shadow); font: 500 10.5px var(--mono); max-width: 280px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin: 0 2px; }
.status i { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--good); box-shadow: 0 0 6px var(--good); }
.status.off i { background: var(--red); box-shadow: 0 0 6px var(--red); }
@media (max-width: 1250px) { .where { display: none; } .status { max-width: 150px; } }
</style>
