<script setup>
// A picked fence, in the inspector (the fences plugin's part: docs/plugins.md): its plan (its points, the one picked, its
// gates: click a point to pick it), its floor, kind, height and colour; its gates (where, how wide, by themselves, which
// way, their names); a point more, this point out, a gate, delete it. Every change: one undo step (ed.change).
import { computed } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import { KINDS, kindOf, lengthOf, alongTo } from "./state.js";

const ed = useEditor();
const sel = computed(() => ed.picked.find((p) => p.kind === "fence") || null);
const fence = computed(() => (sel.value ? ed.scene?.fences?.[sel.value.i] : null));
const K = computed(() => kindOf(fence.value));
const length = computed(() => lengthOf(fence.value?.points));
const OPTS = Object.entries(KINDS).map(([id, k]) => ({ id, icon: k.icon, label: k.label }));
const PALETTE = ["#5C5F66", "#2E3136", "#F2EFE8", "#4E7D3E", "#C9B79C", "#8A6A4A"];
const r2 = (x) => Math.round(x * 100) / 100;

// edits: one undo step each
const set = (patch, what = "changed a fence") => ed.change(what, (s) => { const f = s.fences[sel.value.i]; for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete f[k]; else f[k] = v; } });
const setGate = (j, patch) => ed.change("changed a gate", (s) => { const g = s.fences[sel.value.i].gates[j]; for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "" || v === false) delete g[k]; else g[k] = v; } });
const addGate = () => { const at = sel.value.k !== undefined ? alongTo(fence.value.points, sel.value.k) : length.value / 2; ed.change("a gate", (s) => { (s.fences[sel.value.i].gates ??= []).push({ at: r2(at), width: 1 }); }); };
const removeGate = (j) => ed.change("took a gate out", (s) => { const f = s.fences[sel.value.i]; f.gates.splice(j, 1); if (!f.gates.length) delete f.gates; });
const addPoint = () => ed.change("a point on a fence", (s) => { const P = s.fences[sel.value.i].points, a = P.at(-2), b = P.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; P.push([r2(b[0] + ((b[0] - a[0]) / l) * 2), r2(b[1] + ((b[1] - a[1]) / l) * 2), ...b.slice(2)]); });
function removePoint() {
  if (fence.value.points.length <= 2) return ed.status("A fence has two points at least", false);
  const { i, k } = sel.value;
  ed.select({ kind: "fence", i });
  ed.change("took a point off a fence", (s) => { s.fences[i].points.splice(k, 1); });
}
function remove() { const { i } = sel.value; ed.select(null); ed.change("deleted a fence", (s) => { s.fences.splice(i, 1); if (!s.fences.length) delete s.fences; }); }

// its floor (a file with several)
const floors = computed(() => ed.floors);
const ground = computed(() => floors.value.find((f) => f.ground)?.id ?? floors.value[0]?.id);
const floorOpts = computed(() => floors.value.map((f) => ({ id: f.id, label: f.label })));

// its plan: the points fitted in the box
const W = 260, H = 110, PAD = 14, TOP = 26;   // (room at the top for its label)
const fit = computed(() => {
  const P = fence.value?.points || [];
  const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const s = Math.min((W - 2 * PAD) / Math.max(0.5, x1 - x0), (H - TOP - PAD) / Math.max(0.5, z1 - z0));
  const ox = (W - (x1 - x0) * s) / 2, oz = TOP + (H - TOP - PAD - (z1 - z0) * s) / 2;
  return (p) => [ox + (p[0] - x0) * s, oz + (p[1] - z0) * s];
});
const line = computed(() => (fence.value?.points || []).map((p) => fit.value(p).map((v) => v.toFixed(1)).join(",")).join(" "));
function at(d) {   // (a point d along it)
  const P = fence.value.points;
  let n = 0;
  for (let q = 1; q < P.length; q++) { const l = Math.hypot(P[q][0] - P[q - 1][0], P[q][1] - P[q - 1][1]); if (n + l >= d) { const f = (d - n) / (l || 1); return [P[q - 1][0] + (P[q][0] - P[q - 1][0]) * f, P[q - 1][1] + (P[q][1] - P[q - 1][1]) * f]; } n += l; }
  return P.at(-1);
}
</script>

<template>
  <template v-if="fence">
    <h2><Icon :name="K.icon" /> {{ K.label }} {{ sel.i + 1 }} <small class="kind">{{ length.toFixed(1) }} m · {{ fence.points.length }} points</small></h2>
    <svg class="scope" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`The ${K.label.toLowerCase()} from above`">
      <polyline :points="line" fill="none" :stroke="fence.color || K.color" stroke-width="3" stroke-linejoin="round" />
      <circle v-for="(p, k) in fence.points" :key="`p${k}`" :cx="fit(p)[0]" :cy="fit(p)[1]" :r="sel.k === k ? 5.5 : 4" :class="['pt', { on: sel.k === k, first: k === 0 }]" @click="ed.select({ kind: 'fence', i: sel.i, k })"><title>Point {{ k + 1 }}</title></circle>
      <circle v-for="(g, j) in fence.gates || []" :key="`g${j}`" :cx="fit(at(g.at))[0]" :cy="fit(at(g.at))[1]" r="3.5" class="gate"><title>Gate {{ j + 1 }}: {{ g.at }} m along</title></circle>
      <text :x="10" :y="16" class="t">{{ K.label.toUpperCase() }} · {{ length.toFixed(1) }} M · {{ (fence.height ?? K.height).toFixed(2) }} M HIGH</text>
    </svg>
    <div class="ctl">
      <div v-if="floors.length > 1" class="r"><span class="l">Floor</span><Seg :value="fence.level ?? ground" :options="floorOpts" label="Floor" @change="(id) => ed.moveToFloor(sel, id)" /></div>
      <div class="r col"><span class="l">Kind</span><Seg :value="fence.kind || 'railing'" :options="OPTS" label="Kind" @change="(v) => set({ kind: v })" /></div>
      <div class="r"><span class="l">High</span><Fader :value="fence.height ?? K.height" :min="0.2" :max="3" :step="0.05" unit="m" label="High" @change="(v) => set({ height: v })" /></div>
      <div class="r"><span class="l">Colour</span><Swatches :value="fence.color || K.color" :palette="PALETTE" label="Fence colour" @change="(c) => set({ color: c })" /></div>
    </div>
    <h2>Gates <small class="kind">they open like doors: world.door(name)</small></h2>
    <div v-for="(g, j) in fence.gates || []" :key="j" class="card">
      <div class="r"><span class="l">Where</span><Fader :value="g.at" :min="0" :max="Number(length.toFixed(1))" :step="0.1" unit="m" label="Where along it" @change="(v) => setGate(j, { at: v })" /><button class="x" title="Take it out" aria-label="Take it out" @click="removeGate(j)"><Icon name="x" :size="13" /></button></div>
      <div class="r"><span class="l">Wide</span><Fader look="slot" :value="g.width ?? 1" :min="0.3" :max="4" :step="0.1" unit="m" color="#FFD23F" label="Wide" @change="(v) => setGate(j, { width: v })" /></div>
      <div class="r"><Toggle :value="!!g.auto" label="By itself" @change="(v) => setGate(j, { auto: v })" /><button class="mini" :class="{ on: g.swing === 'right' }" :aria-pressed="g.swing === 'right'" title="Opens the other way" @click="setGate(j, { swing: g.swing === 'right' ? undefined : 'right' })"><Icon name="move-vertical" :size="12" /> Side</button><input type="text" :value="g.name || ''" :placeholder="`fence${sel.i}.${j}`" title="Its name (world.door(name))" @change="setGate(j, { name: $event.target.value.trim().replace(/[^\w-]/g, '') || undefined })"></div>
    </div>
    <div class="keys">
      <button class="btn small" :title="sel.k !== undefined ? 'At the point picked' : 'In the middle of it'" @click="addGate"><Icon name="plus" /> Gate</button>
      <button class="btn small" @click="addPoint"><Icon name="plus" /> Point at the end</button>
      <button v-if="sel.k !== undefined" class="btn small danger" @click="removePoint"><Icon name="x" /> This point</button>
      <span class="sp" /><button class="btn small danger" title="Delete it (Del)" aria-label="Delete it" @click="remove"><Icon name="trash" /></button>
    </div>
  </template>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.scope { display: block; width: calc(100% - 24px); margin: 0 12px 8px; aspect-ratio: 260 / 110; border-radius: 10px; background: var(--screen); box-shadow: var(--screen-shadow); }
.pt { fill: #1E4FB8; stroke: var(--screen-ink); stroke-width: 1.2; cursor: pointer; }
.pt.first { fill: #2BE38B; }
.pt.on { fill: #FFD23F; }
.gate { fill: #FFD23F; stroke: #040506; stroke-width: 1; }
.t { fill: var(--screen-ink-2); font: 600 8.5px var(--mono); }
.ctl { display: grid; gap: 8px; padding: 2px 12px 8px; }
.r { display: flex; align-items: center; gap: 8px; min-width: 0; }
.r > :not(.l):not(.x):not(.mini) { flex: 1; min-width: 0; }
.r.col { align-items: flex-start; }
.r.col .l { padding-top: 7px; }
.l { flex: none; width: 62px; font-size: 11px; font-weight: 600; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.card { display: grid; gap: 8px; margin: 4px 12px; padding: 8px; border-radius: 10px; background: var(--panel-2); box-shadow: inset 0 0 0 1px var(--line); }
.keys { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; margin: 8px 12px 4px; }
.sp { flex: 1; }
.x { flex: none; display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 7px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.mini { display: inline-flex; align-items: center; gap: 4px; flex: none; height: 24px; padding: 0 8px; border: 0; border-radius: 7px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.mini.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
</style>
