<script setup>
// A graph of number tracks over time (a timeline's graph view): each track a curve in its own colour through its keys,
// eased between them as each key leaves (ease.js), values on a scale on the left, time along the bottom.
//   tracks: [{ id, label?, color?, keys: [[t, value, ease?], …] }] (keys in any order; ones that aren't numbers: left out)
//   length: seconds shown; now: the playhead (seconds, or null); selected: { track, i } (i: the key's index as given)
//   normalize: each track fitted to its own range (a light's power and a turn in degrees seen together); else one scale.
// Drag a key: when and how much (Shift: only how much); the picked key shows its handles (the bezier of the stretch
// it leaves on, and of the one it arrives on): drag one and that stretch becomes a bezier, starting from the curve it
// was. Click the ground: the playhead goes there; double-click: a key there, on the picked key's track (else the
// first). A key in focus: the arrow keys move it (left / right in time, up / down in value; Shift: ten times), Delete
// takes it out. Says, when let go: select, move { track, i, t, v }, ease { track, i, ease }, add { track, t, v },
// remove { track, i }, seek (t). One drag, one undo step (hooks.dragStart / dragEnd).
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { drag } from "../drag.js";
import { eased, toBezier, CURVE_COLORS } from "../ease.js";

const props = defineProps({
  tracks: { type: Array, default: () => [] }, length: { type: Number, default: 10 }, now: { type: Number, default: null },
  selected: { type: Object, default: null }, normalize: Boolean, height: { type: Number, default: 220 },
  label: { type: String, default: "Curves" },
  focus: { type: Array, default: null },   // [from, to]: a part of the time lit (a timeline's focus range)
  marks: { type: Array, default: () => [] },   // [{ at, name }]: named moments, a line each (a timeline's markers)
});
const emit = defineEmits(["select", "move", "ease", "add", "remove", "seek"]);
const COLORS = CURVE_COLORS;
const M = { l: 46, r: 14, t: 12, b: 22 };

const box = ref(null), W = ref(600);
let ro = null;
onMounted(() => {
  const fit = () => { const w = box.value?.clientWidth; if (w > 0) W.value = w; };
  fit();
  if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(fit); ro.observe(box.value); }
});
onBeforeUnmount(() => ro?.disconnect());

// what's being dragged, shown before it's said: { kind: "key", track, i, t, v } | { kind: "handle", track, i, ease }
const live = ref(null);
const shown = computed(() => props.tracks.map((tr, n) => {
  let keys = (tr.keys || []).map((k, i) => ({ t: k[0], v: k[1], e: k[2], i })).filter((k) => typeof k.v === "number" && Number.isFinite(k.t));
  const L = live.value;
  if (L && L.track === tr.id) keys = keys.map((k) => (k.i !== L.i ? k : L.kind === "key" ? { ...k, t: L.t, v: L.v } : { ...k, e: L.ease }));
  keys.sort((a, b) => a.t - b.t);
  return { id: tr.id, label: tr.label || String(tr.id), color: tr.color || COLORS[n % COLORS.length], keys };
}));

// the value at f along a stretch from a to b (as it leaves a)
const along = (a, b, f) => (a.e === "hold" ? (f < 1 ? a.v : b.v) : a.v + (b.v - a.v) * eased(a.e, f));
function extent(keys) {
  let lo = Infinity, hi = -Infinity;
  const see = (v) => { if (v < lo) lo = v; if (v > hi) hi = v; };
  keys.forEach((k, j) => { see(k.v); const b = keys[j + 1]; if (b && k.e !== "hold") for (let f = 0.1; f < 1; f += 0.1) see(along(k, b, f)); });
  return [lo, hi];
}
const pad = ([lo, hi]) => { if (!Number.isFinite(lo)) return [0, 1]; if (hi - lo < 1e-9) return [lo - 1, hi + 1]; const d = (hi - lo) * 0.1; return [lo - d, hi + d]; };
const ranges = computed(() => {
  const each = Object.fromEntries(shown.value.map((tr) => [tr.id, extent(tr.keys)]));
  if (props.normalize) return Object.fromEntries(Object.entries(each).map(([id, r]) => [id, pad(r)]));
  const all = pad([Math.min(...Object.values(each).map((r) => r[0])), Math.max(...Object.values(each).map((r) => r[1]))]);
  return Object.fromEntries(shown.value.map((tr) => [tr.id, all]));
});
let frozen = null;   // (while dragging the scale stays put, so what's dragged doesn't run away from the mouse)
const rangeOf = (id) => (frozen || ranges.value)[id] || [0, 1];

const H = computed(() => props.height);
const X = (t) => M.l + (Math.min(Math.max(t, 0), props.length) / props.length) * (W.value - M.l - M.r);
const T = (x) => Math.min(props.length, Math.max(0, ((x - M.l) / (W.value - M.l - M.r)) * props.length));
const Y = (v, id) => { const [lo, hi] = rangeOf(id); return M.t + (1 - (v - lo) / (hi - lo)) * (H.value - M.t - M.b); };
const V = (y, id) => { const [lo, hi] = rangeOf(id); return lo + (1 - (y - M.t) / (H.value - M.t - M.b)) * (hi - lo); };

const paths = computed(() => shown.value.map((tr) => {
  const ks = tr.keys;
  if (!ks.length) return { ...tr, d: "" };
  const P = (t, v) => `${X(t).toFixed(1)},${Y(v, tr.id).toFixed(1)}`;
  const pts = [P(0, ks[0].v), P(ks[0].t, ks[0].v)];
  ks.forEach((a, j) => {
    const b = ks[j + 1];
    if (!b) return;
    if (a.e === "hold") { pts.push(P(b.t, a.v), P(b.t, b.v)); return; }
    const n = a.e === "linear" ? 1 : 24;
    for (let s = 1; s <= n; s++) pts.push(P(a.t + ((b.t - a.t) * s) / n, along(a, b, s / n)));
  });
  pts.push(P(props.length, ks.at(-1).v));
  return { ...tr, d: `M${pts.join(" L")}` };
}));

// the picked key's handles: the stretch it leaves on (its own ease) and the one it arrives on (the key before's)
const handles = computed(() => {
  const s = props.selected, tr = s && shown.value.find((x) => x.id === s.track);
  if (!tr) return [];
  const p = tr.keys.findIndex((k) => k.i === s.i), out = [];
  const add = (a, b, which) => {
    const bz = toBezier(a.e);
    if (!bz || b.t <= a.t) return;
    const [hx, hy] = which === "out" ? [bz[0], bz[1]] : [bz[2], bz[3]], at = which === "out" ? a : b;
    out.push({ which, a, b, color: tr.color, track: tr.id, x: X(a.t + hx * (b.t - a.t)), y: Y(a.v + hy * (b.v - a.v), tr.id), kx: X(at.t), ky: Y(at.v, tr.id) });
  };
  if (p >= 0 && tr.keys[p + 1]) add(tr.keys[p], tr.keys[p + 1], "out");
  if (p > 0) add(tr.keys[p - 1], tr.keys[p], "in");
  return out;
});

// the scales: seconds along the bottom, values up the left (one scale: its numbers; each fitted: none)
function nice(lo, hi, n) {
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v / step) * step);
  return out.map((v) => Number(v.toPrecision(6)));
}
const timeTicks = computed(() => nice(0, props.length, Math.max(2, Math.floor((W.value - M.l - M.r) / 70))));
const valueTicks = computed(() => {
  if (props.normalize || !shown.value.length) return [];
  const id = shown.value[0].id, [lo, hi] = rangeOf(id);
  return nice(lo, hi, 4).map((v) => ({ v, y: Y(v, id) }));
});

const r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;
const isSel = (id, i) => props.selected?.track === id && props.selected?.i === i;
const svg = ref(null);
const at = (e) => { const r = svg.value.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

function keyDown(e, tr, k) {
  emit("select", { track: tr.id, i: k.i });
  const [x0, y0] = at(e);
  let moved = false;
  frozen = ranges.value;
  const go = drag(e, (ev) => {
    const [x, y] = at(ev);
    if (!moved && Math.hypot(x - x0, y - y0) < 3) return;
    moved = true;
    live.value = { kind: "key", track: tr.id, i: k.i, t: ev.shiftKey ? k.t : r2(T(x)), v: r3(V(y, tr.id)) };
  }, () => {
    const L = live.value;
    live.value = null; frozen = null;
    if (moved && L) emit("move", { track: L.track, i: L.i, t: L.t, v: L.v });
  });
  if (!go) frozen = null;
}
function handleDown(e, h) {
  e.stopPropagation();
  const bz = toBezier(h.a.e);
  frozen = ranges.value;
  const go = drag(e, (ev) => {
    const [x, y] = at(ev), dt = h.b.t - h.a.t, dv = h.b.v - h.a.v, b = [...bz];
    const j = h.which === "out" ? 0 : 2;
    b[j] = Math.min(1, Math.max(0, (T(x) - h.a.t) / dt));
    if (Math.abs(dv) > 1e-9) b[j + 1] = (V(y, h.track) - h.a.v) / dv;   // (a flat stretch: its handles only move in time)
    live.value = { kind: "handle", track: h.track, i: h.a.i, ease: b.map(r3) };
  }, () => {
    const L = live.value;
    live.value = null; frozen = null;
    if (L) emit("ease", { track: L.track, i: L.i, ease: L.ease });
  });
  if (!go) frozen = null;
}
function groundDown(e) {
  if (e.button !== 0) return;
  emit("seek", r2(T(at(e)[0])));
  const el = e.currentTarget;
  el.setPointerCapture?.(e.pointerId);
  const move = (ev) => emit("seek", r2(T(at(ev)[0])));
  const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up);
}
function groundAdd(e) {
  const tr = shown.value.find((x) => x.id === props.selected?.track) || shown.value[0];
  if (!tr) return;
  const [x, y] = at(e);
  emit("add", { track: tr.id, t: r2(T(x)), v: r3(V(y, tr.id)) });
}
function keyKey(e, tr, k) {
  // (handled here: stopped, so an app's own keys for the page, as a Delete of what's picked, don't do it twice)
  if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); e.stopPropagation(); return emit("remove", { track: tr.id, i: k.i }); }
  const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0, dy = { ArrowDown: -1, ArrowUp: 1 }[e.key] || 0;
  if (!dx && !dy) return;
  e.preventDefault(); e.stopPropagation();
  const [lo, hi] = rangeOf(tr.id), by = e.shiftKey ? 10 : 1;
  emit("move", { track: tr.id, i: k.i, t: r2(Math.min(props.length, Math.max(0, k.t + dx * 0.1 * by))), v: r3(k.v + dy * ((hi - lo) / 100) * by) });
}
const fmt = (v) => (Math.abs(v) >= 100 ? v.toFixed(0) : Number(v.toPrecision(3)).toString());
</script>

<template>
  <div ref="box" class="curvegraph" :style="{ height: `${height}px` }">
    <svg ref="svg" :width="W" :height="height" role="group" :aria-label="label">
      <rect class="ground" :x="M.l" :y="M.t" :width="Math.max(0, W - M.l - M.r)" :height="Math.max(0, height - M.t - M.b)" @pointerdown="groundDown" @dblclick="groundAdd" />
      <rect v-if="focus" class="focus" :x="X(focus[0])" :y="M.t" :width="Math.max(0, X(focus[1]) - X(focus[0]))" :height="Math.max(0, height - M.t - M.b)" aria-hidden="true" />
      <g class="grid" aria-hidden="true">
        <g v-for="t in timeTicks" :key="'t' + t"><line :x1="X(t)" :x2="X(t)" :y1="M.t" :y2="height - M.b" /><text :x="X(t)" :y="height - 6" text-anchor="middle">{{ t }}</text></g>
        <g v-for="v in valueTicks" :key="'v' + v.v"><line :x1="M.l" :x2="W - M.r" :y1="v.y" :y2="v.y" :class="{ zero: v.v === 0 }" /><text :x="M.l - 6" :y="v.y + 3.5" text-anchor="end">{{ fmt(v.v) }}</text></g>
        <text v-if="normalize" class="fitted" :x="M.l - 6" :y="M.t + 10" text-anchor="end">fit</text>
      </g>
      <g v-for="(m, j) in marks" :key="'m' + j" class="mark" aria-hidden="true"><line :x1="X(m.at)" :x2="X(m.at)" :y1="M.t" :y2="height - M.b" /><text :x="X(m.at) + 3" :y="M.t + 9">{{ m.name }}</text></g>
      <path v-for="p in paths" :key="'p' + p.id" class="curve" :d="p.d" :stroke="p.color" />
      <line v-if="now !== null" class="playhead" :x1="X(now)" :x2="X(now)" :y1="M.t" :y2="height - M.b" />
      <g v-for="h in handles" :key="h.which" class="handle" :style="{ '--c': h.color }">
        <line :x1="h.kx" :y1="h.ky" :x2="h.x" :y2="h.y" />
        <circle :cx="h.x" :cy="h.y" r="5" role="slider" :aria-label="h.which === 'out' ? 'Handle: how it leaves' : 'Handle: how it arrives'" @pointerdown="handleDown($event, h)" />
      </g>
      <g v-for="tr in shown" :key="'k' + tr.id" :style="{ '--c': tr.color }">
        <rect v-for="k in tr.keys" :key="k.i" class="key" :class="{ on: isSel(tr.id, k.i), hold: k.e === 'hold' }" :x="X(k.t) - 5" :y="Y(k.v, tr.id) - 5" width="10" height="10"
          :transform="k.e === 'hold' ? null : `rotate(45 ${X(k.t)} ${Y(k.v, tr.id)})`" tabindex="0" role="button" :aria-label="`${tr.label}: ${fmt(k.v)} at ${k.t} s`"
          @pointerdown="keyDown($event, tr, k)" @keydown="keyKey($event, tr, k)" @focus="emit('select', { track: tr.id, i: k.i })" />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.curvegraph { position: relative; min-width: 0; border-radius: 8px; background: var(--screen); box-shadow: var(--screen-shadow); overflow: hidden; user-select: none; }
svg { display: block; touch-action: none; }
.ground { fill: transparent; cursor: crosshair; }
.mark line { stroke: var(--yellow, #F2C94C); stroke-width: 1; stroke-dasharray: 4 3; }
.mark text { fill: var(--yellow, #F2C94C); font: 600 9.5px system-ui, sans-serif; }
.focus { fill: color-mix(in srgb, var(--active) 10%, transparent); pointer-events: none; }
.grid line { stroke: var(--line); stroke-width: 1; }
.grid line.zero { stroke: var(--ink-3); }
.grid text { fill: var(--ink-3); font: 500 9.5px var(--mono); pointer-events: none; }
.grid .fitted { font-style: italic; }
.curve { fill: none; stroke-width: 2; stroke-linejoin: round; pointer-events: none; }
.playhead { stroke: var(--red); stroke-width: 2; pointer-events: none; }
.key { fill: var(--c); stroke: var(--screen); stroke-width: 1.5; cursor: grab; }
.key:focus { outline: none; }
.key:focus-visible, .key.on { stroke: var(--ink); stroke-width: 2.5; }
.key.on { fill: var(--active); }
.handle line { stroke: var(--c); stroke-width: 1; stroke-dasharray: 3 2; pointer-events: none; }
.handle circle { fill: var(--screen); stroke: var(--c); stroke-width: 2; cursor: grab; }
.handle circle:hover { fill: var(--c); }
</style>
