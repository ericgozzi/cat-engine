<script setup>
// The paths' map (the picked spot, walking point, place or a place's point): the walking network round it from above,
// lines on black. Walking points (dots) and the links between them (one-way ones with an arrow), spots (a square with
// the way they face, a dashed line to the point people come from), places (pins; a place's points: diamonds); the
// picked one in orange, its links lit. On the map: drag the picked one to move it; click another to pick it;
// Shift-click a walking point (or a place on the network) to link the picked point to it, or unlink it. The zoom keys
// on the screen: how much round it (Fit: it and its neighbours; 2, 5, 10, 20 m). Under it the nudge keys (Nudge.vue, without its screen): by
// steps, up and down, a spot turned. One drag, one undo step. Its corner key opens it big (NetworkMap.vue).
import { ref, computed } from "vue";
import { state, select } from "../store.js";
import * as A from "../actions.js";
import { resolveScene } from "@engine/index.js";
import { sender, drag } from "../controls.js";
import Nudge from "./Nudge.vue";

const props = defineProps({ sel: { type: Object, required: true } });
const data = computed(() => (state.version, resolveScene(state.scene)));
const r3 = (v) => Math.round(v * 1000) / 1000;
// a placed thing's own numbers → the scene's (the reverse of actions.js toItem)
const fromItem = (it, x, y, z) => { const t = it.turn || 0, c = Math.cos(t), s = Math.sin(t); return { x: it.x + x * c + z * s, y: (it.y || 0) + y, z: it.z - x * s + z * c }; };
const rawPoint = (v) => { const a = Array.isArray(v) ? v : v?.at || [0, 0]; return a.length === 3 ? [a[0], a[1], a[2]] : [a[0], 0, a[1]]; };

// the picked one: { kind, name, x, y, z, turn (deg, a spot's), label }
const picked = computed(() => {
  const s = props.sel, d = data.value;
  if (s.kind === "node") { const n = d.nodes[s.name]; return n && { kind: "node", name: s.name, x: n[0], z: n[1], y: n[2] || 0, label: s.name }; }
  if (s.kind === "spot") { const p = d.spots[s.name]; return p && { kind: "spot", name: s.name, x: p.x, z: p.z, y: p.y || 0, turn: Math.round(((p.rot || 0) * 180) / Math.PI), label: s.name }; }
  if (s.kind === "place") {
    if (s.k !== undefined) {
      const it = s.owner === null || s.owner === undefined ? null : state.scene.layout[s.owner];
      const raw = (it ? it.places : state.scene.places)?.[s.name]?.points?.[s.k];
      if (raw === undefined) return null;
      const [x, y, z] = rawPoint(raw), w = it ? fromItem(it, x, y, z) : { x, y, z };
      return { kind: "point", name: s.name, ...w, label: `${s.name} · ${s.k + 1}` };
    }
    const p = d.places[s.name]; return p && { kind: "place", name: s.name, x: p.x, z: p.z, y: p.y || 0, turn: Math.round(((p.turn || 0) * 180) / Math.PI), label: s.name };
  }
  return null;
});
const pickedNode = computed(() => (props.sel.kind === "node" || (props.sel.kind === "place" && props.sel.k === undefined && data.value.nodes[props.sel.name]) ? props.sel.name : null));

// moving it (the nudge keys, or a drag on the map)
function moveTo(v) {
  const p = picked.value, s = props.sel;
  if (!p) return;
  if (p.kind === "node") A.moveNode(p.name, { x: r3(v.x), y: r3(v.y), z: r3(v.z) });
  else if (p.kind === "spot") A.moveSpot(p.name, { x: v.x, y: v.y, z: v.z, turn: v.turn === undefined ? undefined : (v.turn * Math.PI) / 180 });
  else if (p.kind === "place") A.movePlace(p.name, { x: r3(v.x), y: r3(v.y), z: r3(v.z), turn: r3(((v.turn ?? p.turn ?? 0) * Math.PI) / 180) });
  else A.movePlacePoint(p.name, s.owner ?? null, s.k, { x: v.x, y: v.y, z: v.z });
}

// the map: 300 × 180, the picked one in the middle unless you drag; how much round it
const W = 300, H = 180;
const ZOOMS = ["fit", 2, 5, 10, 20];
const zoom = ref(0);
// Fit: the picked one and what's next to it (its links, its spot's walking point, its place's points), with room round them
const near = computed(() => {
  const p = picked.value, d = data.value, pts = [];
  if (!p) return 2;
  if (pickedNode.value) for (const [a, b] of d.edges || []) { const o = a === pickedNode.value ? b : b === pickedNode.value ? a : null; if (o && d.nodes[o]) pts.push(d.nodes[o]); }
  if (p.kind === "spot") { const n = d.spots[p.name]?.node; if (n && d.nodes[n]) pts.push(d.nodes[n]); }
  if (p.kind === "point" || p.kind === "place") for (const q of d.places[p.name]?.points || []) pts.push([q.x, q.z]);
  for (const [, n] of Object.entries(d.nodes)) if (Math.hypot(n[0] - p.x, n[1] - p.z) < 1.5) pts.push(n);
  const r = Math.max(0.8, ...pts.map(([x, z]) => Math.max(Math.abs(x - p.x), Math.abs(z - p.z) * (W / H))));
  return r * 1.35;
});
const half = computed(() => (ZOOMS[zoom.value] === "fit" ? near.value : ZOOMS[zoom.value]));
const frame = ref(null);
const F = computed(() => frame.value || { cx: picked.value?.x || 0, cz: picked.value?.z || 0, s: W / (half.value * 2) });
const sx = (x) => W / 2 + (x - F.value.cx) * F.value.s;
const sz = (z) => H / 2 + (z - F.value.cz) * F.value.s;
const inView = (x, z) => { const a = sx(x), b = sz(z); return a > -20 && a < W + 20 && b > -20 && b < H + 20; };
const nodes = computed(() => Object.entries(data.value.nodes).map(([name, n]) => ({ name, x: n[0], z: n[1], place: data.value.placeNodes?.includes(name) })).filter((n) => inView(n.x, n.z)));
const edges = computed(() => (data.value.edges || []).map(([a, b, m]) => {
  const p = data.value.nodes[a], q = data.value.nodes[b];
  if (!p || !q || (!inView(p[0], p[1]) && !inView(q[0], q[1]))) return null;
  const lit = pickedNode.value && (a === pickedNode.value || b === pickedNode.value);
  const x1 = sx(p[0]), y1 = sz(p[1]), x2 = sx(q[0]), y2 = sz(q[1]), mx = (x1 + x2) / 2, my = (y1 + y2) / 2, ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  return { key: `${a}-${b}`, x1, y1, x2, y2, lit, oneWay: !!m?.oneWay, mx, my, ang };
}).filter(Boolean));
const spots = computed(() => Object.entries(data.value.spots).map(([name, p]) => {
  const n = p.node && data.value.nodes[p.node];
  return { name, x: p.x, z: p.z, rot: ((p.rot || 0) * 180) / Math.PI, from: n ? [sx(n[0]), sz(n[1])] : null };
}).filter((p) => inView(p.x, p.z)));
const places = computed(() => Object.entries(data.value.places).flatMap(([name, p]) => (p.points?.length ? p.points.map((q, k) => ({ key: `${name}${k}`, name, x: q.x, z: q.z, point: true })) : [{ key: name, name, x: p.x, z: p.z }])).filter((p) => inView(p.x, p.z)));
const isMe = (kind, name) => {
  const s = props.sel;
  if (kind === "node") return (s.kind === "node" || (s.kind === "place" && s.k === undefined)) && s.name === name;
  return s.kind === kind && s.name === name && s.k === undefined;
};
const links = computed(() => (pickedNode.value ? (state.scene.paths?.edges || []).filter((e) => e.includes(pickedNode.value)).length : null));

// clicks and drags on the map
const svg = ref(null);
const toSvg = (e) => { const r = svg.value.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
let pending = null;
const { send, later } = sender((_, v) => v && moveTo(v), () => pending);
function grabMe(e) {
  const p = picked.value;
  if (!p) return;
  frame.value = { ...F.value };
  const [px0, py0] = toSvg(e), x0 = p.x, z0 = p.z;
  const set = (ev) => { const [px, py] = toSvg(ev); pending = { x: x0 + (px - px0) / frame.value.s, y: p.y, z: z0 + (py - py0) / frame.value.s, turn: p.turn }; later(); };
  drag(e, set, () => { send(); frame.value = null; });
}
function clickNode(name, e) {
  if (e.shiftKey && pickedNode.value && name !== pickedNode.value) {
    const on = (state.scene.paths?.edges || []).some(([a, b]) => (a === name && b === pickedNode.value) || (b === name && a === pickedNode.value));
    if (on) A.unlinkNodes(pickedNode.value, name); else A.linkNodes(pickedNode.value, name);
    return;
  }
  select({ kind: data.value.placeNodes?.includes(name) ? "place" : "node", name });
}
const KIND_LABEL = { node: "WALKING POINT", spot: "SPOT", place: "PLACE", point: "POINT" };
</script>

<template>
  <div v-if="picked" class="pathscope">
    <div class="screen" :title="`Drag the orange ring to move it; click another to pick it${pickedNode ? '; Shift-click a walking point to link it (or unlink it)' : ''}`">
      <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`${picked.label} on the paths' map, at x ${r3(picked.x)}, z ${r3(picked.z)}`">
        <!-- a metre grid -->
        <defs><pattern id="ps-grid" :width="F.s" :height="F.s" patternUnits="userSpaceOnUse" :x="sx(0)" :y="sz(0)"><circle cx="0" cy="0" r=".9" fill="#222225" /></pattern></defs>
        <rect :width="W" :height="H" fill="url(#ps-grid)" />
        <!-- links -->
        <g v-for="l in edges" :key="l.key">
          <line :x1="l.x1" :y1="l.y1" :x2="l.x2" :y2="l.y2" :stroke="l.lit ? '#5ED4E8' : '#4A4A4F'" :stroke-width="l.lit ? 1.8 : 1.1" />
          <path v-if="l.oneWay" :transform="`translate(${l.mx} ${l.my}) rotate(${l.ang})`" d="M-4 -4 L3 0 L-4 4" fill="none" :stroke="l.lit ? '#5ED4E8' : '#8A8A90'" stroke-width="1.4" />
        </g>
        <!-- spots: from their walking point -->
        <g v-for="p in spots" :key="`s${p.name}`" class="mk" @click="select({ kind: 'spot', name: p.name })">
          <line v-if="p.from" :x1="p.from[0]" :y1="p.from[1]" :x2="sx(p.x)" :y2="sz(p.z)" stroke="#FF5C85" stroke-width=".8" stroke-dasharray="2 3" opacity=".6" />
          <g :transform="`translate(${sx(p.x)} ${sz(p.z)}) rotate(${-p.rot})`">
            <rect x="-6" y="-6" width="12" height="12" rx="2" :fill="isMe('spot', p.name) ? 'rgba(255,122,69,.2)' : '#000'" :stroke="isMe('spot', p.name) ? '#FF7A45' : '#FF5C85'" stroke-width="1.4" />
            <line x1="0" y1="2" x2="0" y2="11" :stroke="isMe('spot', p.name) ? '#FF7A45' : '#FF5C85'" stroke-width="1.4" />
          </g>
        </g>
        <!-- places and their points -->
        <g v-for="p in places" :key="`p${p.key}`" class="mk" @click="select({ kind: 'place', name: p.name })">
          <path v-if="p.point" :transform="`translate(${sx(p.x)} ${sz(p.z)})`" d="M0 -4 L4 0 L0 4 L-4 0 Z" fill="#000" stroke="#FFD23F" stroke-width="1.2" />
          <g v-else :transform="`translate(${sx(p.x)} ${sz(p.z)})`"><path d="M0 0 L-4 -7 A4.5 4.5 0 1 1 4 -7 Z" :fill="isMe('place', p.name) ? '#FF7A45' : '#FFD23F'" /><circle cy="-8.5" r="1.6" fill="#000" /></g>
        </g>
        <!-- walking points -->
        <g v-for="n in nodes" :key="`n${n.name}`" class="mk" @click="clickNode(n.name, $event)">
          <circle :cx="sx(n.x)" :cy="sz(n.z)" r="9" fill="transparent" />
          <circle v-if="!n.place" :cx="sx(n.x)" :cy="sz(n.z)" :r="isMe('node', n.name) ? 4.5 : 3.2" :fill="isMe('node', n.name) ? '#FF7A45' : '#ECECEE'" />
          <text v-if="F.s > 14" :x="sx(n.x) + 6" :y="sz(n.z) - 5" class="nm">{{ n.name }}</text>
        </g>
        <!-- the picked one: a ring to drag -->
        <g class="me" @pointerdown="grabMe">
          <circle :cx="sx(picked.x)" :cy="sz(picked.z)" r="14" fill="transparent" />
          <circle :cx="sx(picked.x)" :cy="sz(picked.z)" r="10" fill="none" stroke="#FF7A45" stroke-width="1.6" />
          <circle v-if="picked.kind === 'point'" :cx="sx(picked.x)" :cy="sz(picked.z)" r="3" fill="#FF7A45" />
        </g>
      </svg>
      <span class="ro tl">{{ KIND_LABEL[picked.kind] }} · {{ picked.label.toUpperCase() }}</span>
      <span class="ro bl">X {{ r3(picked.x) }} · Z {{ r3(picked.z) }}{{ picked.y ? ` · UP ${r3(picked.y)}` : "" }}{{ links !== null ? ` · ${links} LINK${links === 1 ? "" : "S"}` : "" }}</span>
      <button class="big" title="Open the map big: link, unlink, which way, from where, new points" aria-label="Open the map big" @click="state.netMap = true"><Icon name="maximize-2" :size="12" /></button>
      <span class="zoom" role="group" aria-label="How much of the map">
        <button v-for="(z, k) in ZOOMS" :key="z" :class="{ on: zoom === k }" :aria-pressed="zoom === k" :title="z === 'fit' ? 'It and its neighbours' : `${z} m round it`" @click="zoom = k">{{ z === "fit" ? "FIT" : z }}</button>
      </span>
    </div>
    <Nudge bare :no-turn="picked.kind !== 'spot'" :x="r3(picked.x)" :y="r3(picked.y)" :z="r3(picked.z)" :turn="picked.turn || 0" :label="picked.label" @change="moveTo" />
  </div>
</template>

<style scoped>
.pathscope { display: grid; gap: 2px; padding: 4px 0 0; }
.screen { position: relative; margin: 0 12px 8px; aspect-ratio: 300 / 180; border-radius: 12px; background: #000; box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #18181A, 0 1px 0 4px rgba(255,255,255,.05); overflow: hidden; user-select: none; touch-action: none; }
:root:not([data-theme="dark"]) .screen { box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #E6DCC8; }
.screen > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.mk { cursor: pointer; }
.me { cursor: move; }
.nm { font: 500 7px var(--mono); fill: #8A8A90; }
.ro { position: absolute; font: 500 9px var(--mono); letter-spacing: .05em; pointer-events: none; }
.ro.tl { left: 10px; top: 7px; color: #FF7A45; }
.ro.bl { left: 10px; bottom: 6px; color: #BDBDC2; }
.ro.br { right: 10px; bottom: 6px; color: #6E6E73; }
.big { position: absolute; right: 8px; bottom: 6px; display: grid; place-items: center; width: 24px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: rgba(30,30,33,.95); color: #ECECEE; box-shadow: inset 0 1px 0 rgba(255,255,255,.1), 0 2px 0 #000; cursor: pointer; }
.big:hover { color: #FF7A45; }
.zoom { position: absolute; right: 6px; top: 5px; display: flex; gap: 2px; padding: 2px; border-radius: 6px; background: rgba(20,20,22,.9); }
.zoom button { padding: 1px 5px; border: 0; border-radius: 4px; background: none; color: #8A8A90; font: 600 9px var(--mono); cursor: pointer; }
.zoom button.on { color: #FF7A45; background: #1E1E20; box-shadow: inset 0 1px 3px rgba(0,0,0,.8); }
</style>
