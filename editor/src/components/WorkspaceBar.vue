<script setup>
// Under the top bar: the workspaces of the file in front (workspaces.js: a scene's Layout, Plan, Paths… an asset's
// Layout, Animate), then where the file is, and a scene's Rehearse (its play page: alive, to tell it what to do) and
// Export.
import { menuEntries, runEntry } from "../plugins.js";
import { computed, ref } from "vue";
import { state, isStarter, shownPath } from "../store.js";
import { workspacesOf, workspaceNow, applyWorkspace } from "../workspaces.js";
import ExportDialog from "./ExportDialog.vue";
import { view } from "../viewapi.js";
import { windows, live } from "../panels.js";

const exporting = ref(false);
const list = computed(() => workspacesOf(state.doc));
const now = computed(() => workspaceNow()?.id);
const use = (w) => { state.page = null; applyWorkspace(w.id); };
// (panels in windows the browser wouldn't open without a click: this click opens them)
const blocked = computed(() => windows.filter((w) => live[w.id]?.blocked));
const reopen = () => { for (const w of blocked.value) live[w.id].retry = Date.now(); };
const scene = computed(() => state.doc === "scene" && !!state.scene);
</script>

<template>
  <div class="wsbar">
    <nav class="wsk" aria-label="Workspaces">
      <button v-for="w in list" :key="w.id" :class="{ on: !state.page && now === w.id }" :title="w.tip" @click="use(w)"><Icon :name="w.icon" :size="15" /><span class="t">{{ w.label }}</span></button>
    </nav>
    <span class="spacer" />
    <span v-if="state.file && isStarter(state.file)" class="starter" title="The starter pack's: your first change makes your own copy in the project (theirs stays as it was)">starter pack · a change makes it yours</span>
    <code v-if="state.file" class="file" :title="state.file">{{ shownPath(state.file) }}</code>
    <!-- the plugins' buttons (docs/plugins.md: menu "top-bar") -->
    <button v-for="x in menuEntries('top-bar')" :key="x.plugin + x.entry.label" class="btn" :title="x.entry.tip || x.entry.label" @click="runEntry(x)"><Icon :name="x.entry.icon" :size="12" /> {{ x.entry.label }}</button>
    <button v-if="scene" class="btn" :class="{ on: state.page === 'play' }" title="Rehearse: the scene alive, on a page of its own, to tell it what to do (buttons, examples, a script of your own, kept next to the scene). The view's Play only runs it where it is" @click="state.page = state.page === 'play' ? null : 'play'"><Icon name="clapperboard" :size="12" /> Rehearse</button>
    <button v-if="scene" class="btn" title="A picture, a video, a web page that plays it" @click="exporting = true"><Icon name="download" :size="12" /> Export</button>
    <button v-if="blocked.length" class="btn on" title="The browser didn't let them open by themselves: a click opens them" @click="reopen"><Icon name="app-window" :size="12" /> Open {{ blocked.length }} {{ blocked.length > 1 ? "windows" : "window" }}</button>
    <button class="btn pk" title="Panels: show one, put one in a window of its own, this workspace's back as they first were (drag a panel's tab to move it)" aria-label="Panels" @click="view.panels?.()"><Icon name="panels-top-left" :size="14" /></button>
    <ExportDialog v-if="exporting" @close="exporting = false" />
  </div>
</template>

<style scoped>
.wsbar { display: flex; align-items: center; gap: 8px; min-width: 0; overflow: hidden; padding: 0 2px; }
/* the workspaces: a groove with one raised block in it */
.wsk { display: flex; align-self: center; gap: 2px; padding: 4px; border-radius: 12px; background: var(--groove); box-shadow: var(--groove-shadow); min-width: 0; }
.wsk button { display: flex; align-items: center; gap: 7px; flex: none; height: 28px; border: 0; border-radius: 9px; background: none; padding: 0 12px; font-weight: 500; color: var(--ink-2); cursor: pointer; white-space: nowrap; }
.wsk button:hover { color: var(--ink); }
.wsk button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); font-weight: 600; }
.spacer { flex: 1; }
.pk { padding: 0 9px; }
.file { color: var(--ink-3); background: none; box-shadow: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; max-width: 320px; }
.starter { font-size: 10.5px; padding: 3px 8px; border-radius: 6px; background: var(--screen); color: var(--active); box-shadow: var(--screen-shadow); white-space: nowrap; }
.btn { display: flex; align-items: center; gap: 6px; flex: none; height: 30px; padding: 0 12px; border-radius: 9px; }
/* (a narrow window: the workspaces as icons, their names in the tooltips; the file's path out of the way) */
@media (max-width: 1250px) { .wsk .t { display: none; } .wsk button { padding: 0 10px; } .file, .starter { display: none; } }
</style>
