<script setup>
// A material's graph (the material's Nodes workspace, under its preview): on the left the boxes there are (click one:
// in the middle; or drag it in), in the middle the graph, read left to right into its Output. Drag from a box's
// right dot to another's left dot to join them (one thing into each way in); Del takes out what's picked. Each
// box's values are on it (NodeBox.vue). A material without a graph: a button to start one.
import { ref, computed, watch } from "vue";
import { VueFlow, useVueFlow } from "@vue-flow/core";
import { Background } from "@vue-flow/background";
import { Controls } from "@vue-flow/controls";
import "@vue-flow/core/dist/style.css";
import "@vue-flow/core/dist/theme-default.css";
import "@vue-flow/controls/dist/style.css";
import { state } from "../store.js";
import * as A from "../actions.js";
import { NODE_KINDS, NODE_GROUPS, nodesProblems, canNodes } from "@engine/core/nodes.js";
import NodeBox from "./NodeBox.vue";

const FLOW = "material-nodes";
const { screenToFlowCoordinate, fitView } = useVueFlow(FLOW);
const g = computed(() => (state.version, state.scene?.nodes || null));
const palette = Object.entries(NODE_GROUPS).map(([grp, title]) => ({ grp, title, items: Object.entries(NODE_KINDS).filter(([, K]) => K.group === grp) }));
const problems = computed(() => {
  const out = {}, all = [];
  nodesProblems(g.value || undefined, (path, message) => {
    all.push(`${path.replace(/^nodes\./, "")}: ${message}`);
    const m = /^nodes\.boxes\[(\d+)\]/.exec(path), b = m && g.value.boxes[Number(m[1])];
    if (b) out[b.id] = message;
  });
  return { byBox: out, all };
});

const nodes = ref([]), edges = ref([]);
function sync() {
  const G = g.value;
  if (!G) { nodes.value = []; edges.value = []; return; }
  const ids = new Set(G.boxes.map((b) => b.id));
  nodes.value = G.boxes.map((b) => ({
    id: b.id, type: "mat", position: { x: b.at?.[0] ?? 0, y: b.at?.[1] ?? 0 },
    data: { box: b, joined: new Set((G.links || []).filter((l) => l.to === b.id).map((l) => l.in)), bad: problems.value.byBox[b.id] || "" },
  }));
  edges.value = (G.links || []).filter((l) => ids.has(l.from) && ids.has(l.to)).map((l) => ({
    id: `${l.from}|${l.out}|${l.to}|${l.in}`, source: l.from, sourceHandle: l.out, target: l.to, targetHandle: l.in, data: l,
    class: NODE_KINDS[G.boxes.find((b) => b.id === l.from)?.kind]?.outs?.[l.out] || "",
  }));
}
watch(g, sync, { immediate: true, deep: true });
let fitted = false;
const ready = () => { if (!fitted && nodes.value.length) { fitted = true; setTimeout(() => fitView({ padding: 0.25, maxZoom: 1 }), 30); } };

const pane = ref(null);
function middle() {
  const r = pane.value.getBoundingClientRect();
  const { x, y } = screenToFlowCoordinate({ x: r.left + r.width / 2 - 90, y: r.top + r.height / 3 });
  return [x, y];
}
const add = (kind) => A.addMaterialNode(kind, middle());
const dragStart = (e, kind) => { e.dataTransfer.setData("text/x-material-node", kind); e.dataTransfer.effectAllowed = "copy"; };
function drop(e) {
  const kind = e.dataTransfer.getData("text/x-material-node");
  if (!NODE_KINDS[kind]) return;
  const { x, y } = screenToFlowCoordinate({ x: e.clientX, y: e.clientY });
  A.addMaterialNode(kind, [x - 90, y - 12]);
}
const dragStop = ({ nodes: moved }) => A.moveMaterialNodes(Object.fromEntries(moved.map((n) => [n.id, [n.position.x, n.position.y]])));
const connect = (c) => A.linkMaterialNodes(c.source, c.sourceHandle, c.target, c.targetHandle);
function nodesChange(changes) { const gone = changes.filter((c) => c.type === "remove").map((c) => c.id); if (gone.length) A.removeMaterialNodes({ boxes: gone }); }
function edgesChange(changes) {
  const gone = changes.filter((c) => c.type === "remove").map((c) => edges.value.find((e) => e.id === c.id)?.data).filter(Boolean);
  if (gone.length) A.removeMaterialNodes({ links: gone });
}
const start = () => { A.useMaterialNodes(true); fitted = false; };
</script>

<template>
  <div class="ngraph">
    <aside class="boxes">
      <template v-for="p in palette" :key="p.grp">
        <h3>{{ p.title }}</h3>
        <button v-for="[kind, K] in p.items" :key="kind" class="add" :class="p.grp" draggable="true" :disabled="!g || (kind === 'output')" :title="K.note || K.label"
          @click="add(kind)" @dragstart="dragStart($event, kind)"><Icon :name="K.icon" :size="12" /> {{ K.label }}</button>
      </template>
    </aside>
    <div ref="pane" class="graph" @dragover.prevent @drop.prevent="drop">
      <VueFlow v-if="g" :id="FLOW" :nodes="nodes" :edges="edges" :delete-key-code="['Delete', 'Backspace']" :default-edge-options="{ type: 'default' }"
        :snap-to-grid="true" :snap-grid="[10, 10]" :min-zoom="0.2" :max-zoom="2"
        @nodes-initialized="ready" @node-drag-stop="dragStop" @connect="connect" @nodes-change="nodesChange" @edges-change="edgesChange">
        <template #node-mat="p"><NodeBox v-bind="p" /></template>
        <Background :gap="20" />
        <Controls :show-interactive="false" />
      </VueFlow>
      <div v-else class="empty">
        <p>No graph yet: the material is its colour, finish and pattern. A graph adds boxes in front of its Output: noise, stripes, gradients, time, maths…</p>
        <button class="btn go" @click="start"><Icon name="workflow" /> Use nodes</button>
      </div>
      <p v-if="g && problems.all.length" class="problems">{{ problems.all.join(" · ") }}</p>
      <p v-if="g && !canNodes()" class="problems">This view can't draw node materials (WebGL): it shows the material without its graph.</p>
      <button v-if="g" class="btn small off" title="Take the graph out: the material as it is again" @click="A.useMaterialNodes(false)"><Icon name="trash" :size="12" /> No nodes</button>
    </div>
  </div>
</template>

<style scoped>
.ngraph { position: relative; display: grid; grid-template-columns: 150px minmax(0, 1fr); min-height: 0; min-width: 0; overflow: hidden; }
.boxes { min-height: 0; overflow: auto; padding: 6px 8px 10px; display: flex; flex-direction: column; gap: 3px; border-right: 1px solid var(--line); }
h3 { margin: 6px 0 1px; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink-2); }
.add { text-align: left; border: 1px solid var(--line-2); border-left: 4px solid var(--c); background: var(--field); border-radius: 6px; padding: 3px 7px; cursor: grab; font-size: 11.5px; color: var(--ink); }
.add.input { --c: #3B7DD8; } .add.pattern { --c: #3FA266; } .add.maths { --c: #D9A920; } .add.output { --c: #D2457A; }
.graph { position: relative; min-height: 0; overflow: hidden; background: var(--panel-2); }
.empty { position: absolute; inset: 0; margin: auto; width: min(440px, 80%); height: fit-content; padding: 12px 14px; text-align: center; background: var(--panel); border: 1px solid var(--line); border-radius: 10px; }
.empty p { margin: 0 0 10px; color: var(--ink-2); }
.problems { position: absolute; left: 8px; bottom: 6px; margin: 0; max-width: 70%; font-size: 11px; color: var(--red); background: var(--panel); padding: 2px 6px; border-radius: 4px; z-index: 5; }
.off { position: absolute; right: 8px; top: 6px; z-index: 5; }
.graph :deep(.vue-flow__edge-path) { stroke: var(--ink-3); stroke-width: 2; }
.graph :deep(.vue-flow__edge.color .vue-flow__edge-path) { stroke: #E3B341; }
.graph :deep(.vue-flow__edge.vec3 .vue-flow__edge-path) { stroke: #6C7CE0; }
.graph :deep(.vue-flow__edge.selected .vue-flow__edge-path) { stroke: var(--accent); stroke-width: 3; }
.graph :deep(.vue-flow__node-mat) { padding: 0; border: 0; background: none; box-shadow: none; width: auto; }
.graph :deep(.vue-flow__controls-button) { background: var(--panel); border-bottom-color: var(--line); fill: var(--ink-2); }
.graph :deep(.vue-flow__background) { color: var(--line-2); }
</style>
