<script setup>
// Boxes and arrows, read top to bottom: a script's (ScriptView.vue) or a world's story (WorldPage.vue's :clapperboard: Story).
// On the left the boxes this kind of graph has (click one: under the picked box, joined to it; or drag it in); in
// the middle the graph: drag a box's bottom dot onto another's top dot to join them, drag the boxes about, Del takes
// out what's picked. Each box's settings are on it (ScriptNode.vue). editor: the edits (script.js makeEditor), on doc.
// live: the boxes going now (:play:): they light up, and the graph follows them (followAt: how far down the graph's own
// area the box is kept, 0.5 the middle).
import { ref, computed, watch, provide } from "vue";
import { VueFlow, useVueFlow, MarkerType } from "@vue-flow/core";
import { Background } from "@vue-flow/background";
import { Controls } from "@vue-flow/controls";
import "@vue-flow/core/dist/style.css";
import "@vue-flow/core/dist/theme-default.css";
import "@vue-flow/controls/dist/style.css";
import { state } from "../store.js";
import { SCRIPT_NODES, SCRIPT_GROUPS, boxesFor, outsOf, insOf, missingFields, validateScript } from "@engine/index.js";
import * as S from "../script.js";
import ScriptNode from "./ScriptNode.vue";

const props = defineProps({
  id: { type: String, required: true },      // (Vue Flow's: one per graph on the page)
  doc: { type: Object, default: null },      // { nodes, links }
  editor: { type: Object, required: true },
  kind: { type: String, default: "script" }, // "script" | "world": which boxes
  names: { type: Object, default: () => ({}) },
  live: { type: Object, default: () => new Set() },
  follow: Boolean,
  followAt: { type: Number, default: 0.5 },
});
provide("scriptEditor", props.editor);
const { screenToFlowCoordinate, fitView, setCenter, getViewport } = useVueFlow(props.id);
const nodesOf = computed(() => props.doc?.nodes || []);
const linksOf = computed(() => props.doc?.links || []);
const picked = ref(null);
const pickedNode = computed(() => nodesOf.value.find((n) => n.id === picked.value) || null);
const allowed = computed(() => new Set(boxesFor(props.kind)));
const palette = computed(() => Object.entries(SCRIPT_GROUPS).map(([g, title]) => ({ g, title, items: Object.entries(SCRIPT_NODES).filter(([t, n]) => n.group === g && allowed.value.has(t)) })).filter((g) => g.items.length));

// what's wrong: the graph's check, and what each box still needs (and a box this kind of graph doesn't have)
const problems = computed(() => {
  const out = {};
  for (const p of validateScript(props.doc || {})) {
    const m = /^nodes\[(\d+)\]/.exec(p.path), n = m && nodesOf.value[Number(m[1])];
    if (n) out[n.id] = p.message;
  }
  for (const n of nodesOf.value) {
    if (out[n.id]) continue;
    if (SCRIPT_NODES[n.type] && !allowed.value.has(n.type)) { out[n.id] = props.kind === "world" ? "a script's box: put it in a script, and play that" : "a world's box: it goes in a world's story"; continue; }
    const miss = missingFields(n);
    if (miss.length) out[n.id] = `needs: ${miss.join(", ")}`;
  }
  return out;
});

// Vue Flow's boxes and arrows: made from the graph each time it changes (it moves them while dragging)
const nodes = ref([]), edges = ref([]);
const edgeId = (l) => `${l.from}|${l.out ?? "next"}|${l.to}|${l.in ?? "in"}`;
function sync() {
  const byId = new Map(nodesOf.value.map((n) => [n.id, n]));
  nodes.value = nodesOf.value.map((n) => ({
    id: n.id, type: "box", position: { x: n.at?.[0] ?? 0, y: n.at?.[1] ?? 0 }, selected: n.id === picked.value,
    data: { node: n, bad: problems.value[n.id] || "", live: props.live.has(n.id), lists: props.names },
  }));
  edges.value = linksOf.value.filter((l) => byId.has(l.from) && byId.has(l.to)).map((l) => ({
    id: edgeId(l), source: l.from, target: l.to, sourceHandle: l.out ?? outsOf(byId.get(l.from))[0]?.id, targetHandle: l.in ?? insOf(byId.get(l.to))[0],
    markerEnd: MarkerType.ArrowClosed, class: `${l.out === "no" ? "no" : ""} ${l.out === "off" ? "off" : ""}`, data: l,
  }));
}
watch([() => props.doc, () => props.live, () => props.names], () => { sync(); if (picked.value && !pickedNode.value) picked.value = null; }, { immediate: true, deep: true });
let wantFit = true;
function ready() { if (wantFit && nodes.value.length) { wantFit = false; setTimeout(() => fitView({ padding: 0.2, maxZoom: 1 }), 30); } }
const pane = ref(null);
// (:play:: the graph follows the box that's going)
watch(() => props.live, (on) => {
  const n = nodesOf.value.find((x) => on.has(x.id) && SCRIPT_NODES[x.type]?.group !== "when");
  if (!n || !props.follow || !pane.value) return;
  const { zoom } = getViewport(), h = pane.value.getBoundingClientRect().height;
  setCenter(n.at[0] + 100, n.at[1] + S.heightOf(n.type) / 2 + (0.5 - props.followAt) * h / zoom, { zoom, duration: 400 });
});

// ── adding: a click puts it under the picked box (joined to it), else in the middle; a drag, where it's dropped ──
function middle() {
  const r = pane.value.getBoundingClientRect();
  const { x, y } = screenToFlowCoordinate({ x: r.left + r.width / 2 - 100, y: r.top + r.height / 3 });
  return [x, y];
}
function add(type) {
  const prev = pickedNode.value, joins = prev && SCRIPT_NODES[type].group !== "when" && outsOf(prev).length;
  const below = joins ? linksOf.value.filter((l) => l.from === prev.id).length : 0;   // (beside what's under it already)
  const at = joins ? [prev.at[0] + below * 240, prev.at[1] + S.heightOf(prev.type) + S.GAP] : middle();
  picked.value = props.editor.addNode(type, at, joins ? { id: prev.id } : null);
}
const dragStart = (e, type) => { e.dataTransfer.setData("text/x-script-node", type); e.dataTransfer.effectAllowed = "copy"; };
function drop(e) {
  const type = e.dataTransfer.getData("text/x-script-node");
  if (!SCRIPT_NODES[type] || !allowed.value.has(type)) return;
  const { x, y } = screenToFlowCoordinate({ x: e.clientX, y: e.clientY });
  picked.value = props.editor.addNode(type, [x - 100, y - 16]);
}

// ── the graph's own: moving, joining, taking out, picking ──
const dragStop = ({ nodes: moved }) => props.editor.moveNodes(Object.fromEntries(moved.map((n) => [n.id, [n.position.x, n.position.y]])));
const connect = (c) => props.editor.link(c.source, c.target, c.sourceHandle || "next", c.targetHandle || "in");
function nodesChange(changes) { const gone = changes.filter((c) => c.type === "remove").map((c) => c.id); if (gone.length) props.editor.remove({ nodes: gone }); }
function edgesChange(changes) {
  const gone = changes.filter((c) => c.type === "remove").map((c) => edges.value.find((e) => e.id === c.id)?.data).filter(Boolean);
  if (gone.length) props.editor.remove({ links: gone });
}
const pick = ({ node }) => { picked.value = node.id; };

// an empty graph: a start to change. A script: the first of the cast, to the scene's first spot, waves, says hello.
// A world's story: the first script, then the end.
const emit = defineEmits(["example"]);
function example() {
  let y = 0;
  const ed = props.editor;
  const next = (type, after) => { const id = ed.addNode(type, [0, y], after ? { id: after } : null); y += S.heightOf(type) + S.GAP; return id; };
  emit("example", { next, ed });
  wantFit = true;
  setTimeout(ready, 60);
}
</script>

<template>
  <div class="sgraph">
    <aside class="boxes">
      <h2>Boxes <small>{{ pickedNode ? `under ${pickedNode.id}` : "click or drag in" }}</small></h2>
      <template v-for="grp in palette" :key="grp.g">
        <h3>{{ grp.title }}</h3>
        <button v-for="[type, n] in grp.items" :key="type" class="add" :class="grp.g" draggable="true"
          :title="grp.g === 'when' ? 'Starts a chain: click, or drag it in' : pickedNode ? `Under ${pickedNode.id}, joined to it (or drag it in)` : 'Click: in the middle; or drag it where it goes'"
          @click="add(type)" @dragstart="dragStart($event, type)"><Icon :name="n.icon" /> {{ n.label }}</button>
      </template>
    </aside>
    <div ref="pane" class="graph" @dragover.prevent @drop.prevent="drop">
      <VueFlow :id="id" :nodes="nodes" :edges="edges" :delete-key-code="['Delete', 'Backspace']" :default-edge-options="{ type: 'smoothstep' }"
        :snap-to-grid="true" :snap-grid="[10, 10]" :min-zoom="0.2" :max-zoom="2"
        @nodes-initialized="ready" @node-drag-stop="dragStop" @connect="connect" @nodes-change="nodesChange" @edges-change="edgesChange"
        @node-click="pick" @pane-click="picked = null">
        <template #node-box="p"><ScriptNode v-bind="p" /></template>
        <Background :gap="20" />
        <Controls :show-interactive="false" />
      </VueFlow>
      <div v-if="!nodesOf.length" class="empty">
        <p v-if="kind === 'world'">No story yet. Start with <b><Icon name="play" /> When it starts</b>, then <b><Icon name="script" /> Play a script</b> boxes, one under the other: each one plays once the one before has ended (a script that can end more than one way has a way out for each).</p>
        <p v-else>Nothing happens yet. Start with <b><Icon name="play" /> When it starts</b> on the left, then the boxes for what's done, one under the other. Drag a box's bottom dot onto another's top dot to join them.</p>
        <button class="btn go" @click="example"><Icon name="plus" /> Start with an example</button>
      </div>
      <slot />
    </div>
    <datalist v-for="(list, k) in names" :id="`script-names-${k}`" :key="k"><option v-for="x in list" :key="x" :value="x" /></datalist>
  </div>
</template>

<style scoped>
.sgraph { position: relative; display: grid; grid-template-columns: 180px minmax(0, 1fr); min-height: 0; min-width: 0; }
.boxes { min-height: 0; overflow: auto; padding: 8px 10px 12px; display: flex; flex-direction: column; gap: 3px; border-right: 1px solid var(--line); background: var(--panel); }
h2 { margin: 2px 0; font-size: 12.5px; }
h2 small { color: var(--ink-3); font-weight: 400; }
h3 { margin: 8px 0 1px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink-2); }
.add { text-align: left; border: 1px solid var(--line-2); border-left: 4px solid var(--c); background: var(--field); border-radius: 6px; padding: 4px 8px; cursor: grab; font-size: 12px; color: var(--ink); }
.add:hover { border-color: var(--c); }
.add.when { --c: #E8833A; } .add.story { --c: #D2457A; } .add.someone { --c: #3B7DD8; } .add.world { --c: #3FA266; } .add.camera { --c: #8E5BD8; } .add.flow { --c: #D9A920; }
.graph { position: relative; min-height: 0; background: var(--panel-2); }
.empty { position: absolute; inset: 0; margin: auto; width: min(460px, 80%); height: fit-content; padding: 14px 16px; text-align: center; background: var(--panel); border: 1px solid var(--line); border-radius: 10px; z-index: 5; }
.empty p { margin: 0 0 10px; color: var(--ink-2); }
.btn.go { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
/* Vue Flow, in the editor's colours (light and dark) */
.graph :deep(.vue-flow__edge-path) { stroke: var(--ink-3); stroke-width: 1.8; }
.graph :deep(.vue-flow__edge.selected .vue-flow__edge-path) { stroke: var(--accent); stroke-width: 2.6; }
.graph :deep(.vue-flow__edge.no .vue-flow__edge-path) { stroke: var(--red); stroke-dasharray: 6 4; }
.graph :deep(.vue-flow__edge.off .vue-flow__edge-path) { stroke-dasharray: 2 4; }
.graph :deep(.vue-flow__node-box) { padding: 0; border: 0; background: none; box-shadow: none; width: auto; }
.graph :deep(.vue-flow__controls-button) { background: var(--panel); border-bottom-color: var(--line); fill: var(--ink-2); }
.graph :deep(.vue-flow__background) { color: var(--line-2); }
</style>
