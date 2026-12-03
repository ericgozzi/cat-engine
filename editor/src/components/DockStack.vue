<script setup>
// A stack of panels (panels.js): its tab bar (icon + title; drag a tab to move it, right-click for where it can go;
// ⧉ its own window, × close) and the one in front. In a dock (where: left, right, bottom) or in a window of its own
// (where: "window": ⤓ back into the editor instead).
import { computed } from "vue";
import { state } from "../store.js";
import { view } from "../viewapi.js";
import { componentOf } from "../plugins.js";
import { PANELS, titleOf, front, startDrag, popOut, closePanel, dockBack, tabItems, windows, drag } from "../panels.js";
import Outliner from "./Outliner.vue";
import Properties from "./Properties.vue";
import AssetBrowser from "./AssetBrowser.vue";
import SkyPanel from "./SkyPanel.vue";
import RenderPanel from "./RenderPanel.vue";
import TimelinePanel from "./TimelinePanel.vue";
import NodeGraph from "./NodeGraph.vue";

const COMPS = { outliner: Outliner, inspector: Properties, library: AssetBrowser, sky: SkyPanel, render: RenderPanel, timeline: TimelinePanel, nodes: NodeGraph };
const props = defineProps({ where: { type: String, required: true }, stack: { type: Object, required: true } });
const inWin = computed(() => props.where === "window");
// (a window: its panels for the file in front; one not for this kind of file says so)
const tabs = computed(() => (inWin.value ? props.stack.tabs.filter((id) => PANELS[id]?.for(state.doc)) : props.stack.tabs));
const on = computed(() => (tabs.value.includes(props.stack.on) ? props.stack.on : tabs.value[0]));
const key = computed(() => (inWin.value ? props.stack.id : props.stack.i));
const pick = (id) => front(props.where, key.value, id);
const down = (id, e) => { if (inWin.value) pick(id); else startDrag(id, e, () => pick(id)); };
const menu = (id, e) => { if (!inWin.value) view.panelMenu?.(tabItems(id), { x: e.clientX, y: e.clientY }); };
const win = computed(() => (inWin.value ? windows.find((w) => w.id === props.stack.id) : null));
</script>

<template>
  <section class="dstack module" :class="[`at-${where}`, { dragged: drag.id && tabs.includes(drag.id) && tabs.length === 1 }]" :data-stack="inWin ? null : `${where}:${stack.i}`">
    <div class="dtabs" role="tablist">
      <button v-for="id in tabs" :key="id" class="dtab" :class="{ on: id === on }" role="tab" :aria-selected="id === on"
              :title="inWin ? titleOf(id) : `${titleOf(id)}: drag it to move it (let go outside the window: a window of its own); right-click: where it can go`"
              @pointerdown="down(id, $event)" @contextmenu.prevent="menu(id, $event)">
        <Icon :name="PANELS[id].icon" :size="13" /><span class="t">{{ titleOf(id) }}</span>
      </button>
      <span class="sp" />
      <template v-if="on && !inWin">
        <button class="dk" title="Into a window of its own (a second screen…)" aria-label="Into a window of its own" @click="popOut(on)"><Icon name="app-window" :size="13" /></button>
        <button class="dk" title="Close (the Panels key brings it back)" aria-label="Close" @click="closePanel(on)"><Icon name="x" :size="13" /></button>
      </template>
      <button v-else-if="win" class="dk" title="Back into the editor, where it was" aria-label="Back into the editor" @click="dockBack(win)"><Icon name="panel-bottom-close" :size="13" /> <span class="t">Back</span></button>
    </div>
    <div class="dbody">
      <component :is="COMPS[on] || (PANELS[on]?.entry && componentOf(PANELS[on].entry))" v-if="on" :key="on" class="dpanel" />
      <p v-else class="none">Nothing here for a {{ state.doc || "file" }}: {{ stack.tabs.map(titleOf).join(", ") }} {{ stack.tabs.length > 1 ? "are" : "is" }} for other files. It comes back with them.</p>
    </div>
  </section>
</template>

<style scoped>
.dstack { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; }
.dstack.dragged { opacity: .5; }
.dtabs { display: flex; align-items: center; gap: 2px; flex: none; height: 30px; padding: 3px 4px 0; overflow: hidden; }
.dtab { display: flex; align-items: center; gap: 6px; flex: 0 1 auto; min-width: 0; height: 24px; padding: 0 9px; border: 0; border-radius: 7px; background: none; color: var(--ink-2); font: inherit; font-weight: 500; cursor: grab; white-space: nowrap; touch-action: none; }
.dtab .t { overflow: hidden; text-overflow: ellipsis; }
.dtab:hover { color: var(--ink); }
.dtab.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); font-weight: 600; }
.sp { flex: 1; }
.dk { display: flex; align-items: center; gap: 4px; flex: none; height: 22px; min-width: 22px; justify-content: center; padding: 0 4px; border: 0; border-radius: 6px; background: none; color: var(--ink-3); cursor: pointer; font: inherit; }
.dk:hover { color: var(--ink); background: var(--accent-soft); }
.dbody { flex: 1; display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow: hidden; }
.dpanel { flex: 1; min-height: 0; min-width: 0; background: transparent; }
.none { margin: 14px; color: var(--ink-3); font-size: 11px; line-height: 1.5; }
/* (the panels' own titles: the tab says it now) */
.dbody :deep(.outliner > .ptabs:first-child) { display: none; }
.dbody :deep(.timeline > .head > .tabs), .dbody :deep(.timeline > .head > .close) { display: none; }
</style>
