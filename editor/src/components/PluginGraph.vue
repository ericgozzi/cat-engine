<script setup>
// The plugins as a graph (docs/plugins.md, "Plugins that need others"): read top to bottom, the engine's core at the top,
// each plugin under what it needs (catEngine.needs in its package.json; none: the core alone), each with its icon and
// its name. One that's off (or whose need is off) is faint, its lines dashed. Settings → Plugins shows it.
import { computed } from "vue";
import { CATALOG, isOn } from "../plugins.js";

const props = defineProps({ on: { type: Array, default: null } });   // (the project's choice: drawn again when it changes)
const COL = 170, ROW = 78, NODE_H = 38, PAD = 16;

const graph = computed(() => {
  void props.on;
  const byId = new Map(CATALOG.map((p) => [p.id, p])), depth = new Map(), problems = [];
  const deep = (p, path = []) => {
    if (depth.has(p.id)) return depth.get(p.id);
    if (path.includes(p.id)) { problems.push(`${[...path, p.id].join(" → ")}: a loop`); return 1; }
    let d = 1;
    for (const n of p.needs) { const q = byId.get(n); if (!q) { problems.push(`${p.label} needs "${n}": not there`); continue; } d = Math.max(d, deep(q, [...path, p.id]) + 1); }
    depth.set(p.id, d);
    return d;
  };
  for (const p of CATALOG) deep(p);
  // rows: the core, then each depth; in a row, those whose needs sit further left go first (fewer lines crossing)
  const rows = [[{ id: "", label: "The core", icon: "cat", needs: [], about: "The renderer and the stage, scene files, the registry of plugins, the floors, the timeline and the clock, the world API." }]];
  for (const p of CATALOG) (rows[depth.get(p.id)] ??= []).push(p);
  const at = new Map([["", 0]]);
  for (let r = 1; r < rows.length; r++) {
    rows[r] ??= [];
    const key = (p) => (p.needs.length ? p.needs.reduce((s, n) => s + (at.get(n) ?? 0), 0) / p.needs.length : 0);
    rows[r].sort((a, b) => key(a) - key(b) || a.label.localeCompare(b.label));
    rows[r].forEach((p, k) => at.set(p.id, k - (rows[r].length - 1) / 2));
  }
  const wide = Math.max(...rows.map((r) => r.length)), W = wide * COL + PAD * 2, H = PAD * 2 + (rows.length - 1) * ROW + NODE_H;
  const pos = new Map();
  rows.forEach((row, r) => row.forEach((p, k) => pos.set(p.id, { x: W / 2 + (k - (row.length - 1) / 2) * COL, y: PAD + r * ROW + NODE_H / 2 })));
  const nodes = rows.flat().map((p) => ({ ...p, ...pos.get(p.id), core: !p.id, off: !!p.id && !isOn(p.id) }));
  const edges = nodes.filter((n) => !n.core).flatMap((n) => (n.needs.length ? n.needs : [""]).filter((m) => pos.has(m)).map((m) => {
    const a = pos.get(m), b = pos.get(n.id), y0 = a.y + NODE_H / 2, y1 = b.y - NODE_H / 2, mid = (y0 + y1) / 2;
    return { key: `${m}>${n.id}`, d: `M${a.x} ${y0} C${a.x} ${mid} ${b.x} ${mid} ${b.x} ${y1}`, off: n.off || (!!m && !isOn(m)) };
  }));
  return { nodes, edges, W, H, problems };
});
</script>

<template>
  <figure class="pgraph" :style="{ aspectRatio: `${graph.W} / ${graph.H}`, maxWidth: `${graph.W}px` }" role="img" aria-label="The plugins, each under what it needs; the core at the top">
    <svg class="lines" :viewBox="`0 0 ${graph.W} ${graph.H}`" preserveAspectRatio="none" aria-hidden="true">
      <path v-for="e in graph.edges" :key="e.key" :d="e.d" :class="{ off: e.off }" vector-effect="non-scaling-stroke" />
    </svg>
    <div v-for="n in graph.nodes" :key="n.id || 'core'" class="node" :class="{ core: n.core, off: n.off }" :style="{ left: `${(n.x / graph.W) * 100}%`, top: `${(n.y / graph.H) * 100}%` }" :title="n.core ? n.about : `${n.label}${n.off ? ' (off)' : ''}: ${n.about}${n.needs.length ? `\nNeeds: ${n.needs.join(', ')}` : ''}`">
      <Icon :name="n.icon" :size="15" /><span>{{ n.label }}</span>
    </div>
  </figure>
  <p v-for="p in graph.problems" :key="p" class="bad">{{ p }}</p>
</template>

<style scoped>
.pgraph { position: relative; width: 100%; margin: 4px auto 14px; }
.lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.lines path { fill: none; stroke: var(--ink-3); stroke-width: 1.5; }
.lines path.off { stroke-dasharray: 4 4; opacity: .5; }
.node { position: absolute; transform: translate(-50%, -50%); display: flex; align-items: center; gap: 7px; height: 38px; max-width: 160px; padding: 0 12px; border-radius: 10px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 12px; font-weight: 600; white-space: nowrap; }
.node span { overflow: hidden; text-overflow: ellipsis; }
.node :deep(svg) { flex: none; color: var(--active); }
.node.core { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.node.core :deep(svg) { color: inherit; }
.node.off { opacity: .5; }
.node.off :deep(svg) { color: var(--ink-3); }
.bad { margin: 0 0 6px; font-size: 11.5px; color: var(--red); }
</style>
