<script setup>
// Under the top bar: the workspaces of the file in front (workspaces.js: a scene's Layout, Plan, Paths… an asset's
// Layout, Animate), then where the file is, and a scene's Rehearse (its play page: alive, to tell it what to do) and
// Export.
import { computed, ref } from "vue";
import { state, isStarter, shownPath } from "../store.js";
import { workspacesOf, workspaceNow, applyWorkspace } from "../workspaces.js";
import ExportDialog from "./ExportDialog.vue";

const exporting = ref(false);
const list = computed(() => workspacesOf(state.doc));
const now = computed(() => workspaceNow()?.id);
const use = (w) => { state.page = null; applyWorkspace(w.id); };
const scene = computed(() => state.doc === "scene" && !!state.scene);
</script>

<template>
  <div class="wsbar">
    <nav class="ws" aria-label="Workspaces">
      <button v-for="w in list" :key="w.id" :class="{ on: !state.page && now === w.id }" :title="w.tip" @click="use(w)"><Icon :name="w.icon" :size="13" /><span class="t">{{ w.label }}</span></button>
    </nav>
    <span class="spacer" />
    <span v-if="state.file && isStarter(state.file)" class="starter" title="The starter pack's: your first change makes your own copy in the project (theirs stays as it was)">starter pack · a change makes it yours</span>
    <code v-if="state.file" class="file" :title="state.file">{{ shownPath(state.file) }}</code>
    <button v-if="scene" class="btn" :class="{ on: state.page === 'play' }" title="Rehearse: the scene alive, on a page of its own, to tell it what to do (buttons, examples, a script of your own, kept next to the scene). The view's Play only runs it where it is" @click="state.page = state.page === 'play' ? null : 'play'"><Icon name="clapperboard" :size="12" /> Rehearse</button>
    <button v-if="scene" class="btn" title="A picture, a video, a web page that plays it" @click="exporting = true"><Icon name="download" :size="12" /> Export</button>
    <ExportDialog v-if="exporting" @close="exporting = false" />
  </div>
</template>

<style scoped>
.wsbar { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; padding: 0 6px 0 0; background: var(--panel); border-bottom: 1px solid var(--line); }
.ws { display: flex; align-self: stretch; container-type: inline-size; min-width: 0; }
.ws button { display: flex; align-items: center; gap: 6px; flex: none; border: 0; border-right: 1px solid var(--line); background: none; padding: 0 12px; font-weight: 600; color: var(--ink-2); cursor: pointer; white-space: nowrap; }
.ws button:hover { color: var(--ink); background: var(--panel-2); }
.ws button.on { color: var(--ink); background: var(--panel-2); box-shadow: inset 0 -2px 0 var(--hot); }
.spacer { flex: 1; }
.file { color: var(--ink-3); background: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; max-width: 320px; }
.starter { font-size: 10.5px; padding: 1px 6px; border-radius: 3px; background: var(--panel-3); color: var(--ink-2); white-space: nowrap; }
.btn { display: flex; align-items: center; gap: 5px; flex: none; }
/* (a narrow window: the workspaces as icons, their names in the tooltips; the file's path out of the way) */
@media (max-width: 1250px) { .ws .t { display: none; } .ws button { padding: 0 10px; } .file, .starter { display: none; } }
</style>
