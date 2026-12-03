<script setup>
// :audio-waveform: A joint's curve (the Moves timeline's Curves view): its value through one round, drawn by the engine itself
// (a pair: their right solid, their left dashed), its keys as points: drag one (Shift: only its value), click: that key.
// How the picked key's curve arrives (its left side) and leaves (its right): linear, ease (a stop), auto (passes
// through), bézier (its handle shapes it), and leaving also hold; or every key of it, both sides. A bézier key shows its handles: drag them. While dragged, drawn from a working copy;
// let go: saved. Live with the rest: a ring or a slider being dragged shows here at once, a point dragged here moves
// them at once, and its number at the playhead is in the bar.
import { computed, ref } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import { M, live, shown } from "./moves.js";
import * as A from "./actions.js";
import { playMove, basePose, channelOf, curveOf, curveIn, handleOf } from "../lib/character.js";
import { CHANNELS } from "../lib/engine.js";
const state = useEditor();   // (the file: state.scene)

const props = defineProps({ name: { type: String, required: true }, color: { type: String, default: "#24459A" }, head: { type: Number, default: 0 } });
const emit = defineEmits(["seek"]);
const TYPES = [["hold", "rectangle", "Hold, then jump"], ["linear", "slash", "Linear: steady"], ["smooth", "spline", "Ease: slows to a stop at each key"], ["auto", "audio-waveform", "Auto: passes through the keys without stopping"], ["bezier", "pencil", "Bézier: shape it with the handles"]];

const c = computed(() => CHANNELS[props.name]);
const draft = ref(null);   // (while something's dragged: the move as it would be)
const mv = computed(() => draft.value || live.work || state.scene);
const L = computed(() => mv.value.loop || 2);
const pair = computed(() => !!c.value?.pair);
const sides = computed(() => (pair.value ? [0, 1] : [-1]));
const val = (v, j) => (j < 0 ? v : v[j]);
// the keys of this joint, in time order: { i (in the file), k, n (on its track) }
const track = computed(() => mv.value.keys.map((k, i) => ({ i, k })).filter(({ k }) => k[props.name] !== undefined).sort((a, b) => a.k.at - b.k.at).map((x, n) => ({ ...x, n })));
const trackKeys = computed(() => track.value.map(({ k }) => k));
// its value through the round (no waves: the keys' own curve)
const samples = computed(() => {
  const m = { ...mv.value, waves: [] }, base = basePose(m.pose || "stand"), out = [];
  for (let s = 0; s <= 240; s++) {
    const t = (s / 240) * L.value;
    out.push([t, channelOf(playMove(m, basePose(m.pose || "stand"), t), props.name, base)]);
  }
  return out;
});
const handles = computed(() => {
  const ks = trackKeys.value, out = [];
  for (const { i, k, n } of track.value) {
    if (i !== M.key) continue;
    const prev = ks[(n - 1 + ks.length) % ks.length];
    for (const j of sides.value) {
      if (curveOf(k, props.name) === "bezier") out.push({ i, j, which: "out", at: k.at, v: val(k[props.name], j), h: handleOf(ks, n, props.name, j, "out", L.value) });
      if (prev && curveIn(k, prev, props.name) === "bezier") out.push({ i, j, which: "in", at: k.at, v: val(k[props.name], j), h: handleOf(ks, n, props.name, j, "in", L.value) });
    }
  }
  return out;
});
// the value range shown (kept while dragging, so it doesn't jump about)
const frozen = ref(null);
const range = computed(() => {
  if (frozen.value) return frozen.value;
  const vs = [...samples.value.flatMap(([, v]) => [].concat(v)), ...handles.value.map((h) => h.v + h.h[1])];
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (hi - lo < (c.value?.move ? 0.05 : 10)) { const m = (hi + lo) / 2, d = c.value?.move ? 0.025 : 5; lo = m - d; hi = m + d; }
  const pad = (hi - lo) * 0.12;
  return [lo - pad, hi + pad];
});
const X = (t) => (t / L.value) * 1000;
const Y = (v) => 200 - ((v - range.value[0]) / (range.value[1] - range.value[0])) * 200;
const pct = (t, v) => ({ left: `${(t / L.value) * 100}%`, top: `${(Y(v) / 200) * 100}%` });
const lines = computed(() => sides.value.map((j) => samples.value.map(([t, v]) => `${X(t).toFixed(1)},${Y(val(v, j)).toFixed(1)}`).join(" ")));
const zeroY = computed(() => (range.value[0] < 0 && range.value[1] > 0 ? Y(0) : null));
// its number now (at the playhead: what they show)
const nowText = computed(() => { const v = shown.value[props.name]; return v === undefined ? "" : sides.value.map((j) => fmt(val(v, j))).join(" / "); });
const fmt = (v) => (c.value?.move ? v.toFixed(2) : Math.round(v));

// ── dragging a key or a handle ──
const box = ref(null);
let drag = null;
function at(e) {
  const r = box.value.getBoundingClientRect();
  return { t: Math.max(0, Math.min(L.value - 0.01, ((e.clientX - r.left) / r.width) * L.value)), v: range.value[1] - ((e.clientY - r.top) / r.height) * (range.value[1] - range.value[0]) };
}
function keyDown(e, i, j) {
  e.stopPropagation();
  e.currentTarget.setPointerCapture(e.pointerId);
  M.playing = false;
  M.key = i;
  const k = state.scene.keys[i];
  drag = { kind: "key", i, j, at0: k.at, v0: val(k[props.name], j), x: e.clientX, y: e.clientY, moved: false };
  frozen.value = range.value;
}
function handleDown(e, h) {
  e.stopPropagation();
  e.currentTarget.setPointerCapture(e.pointerId);
  drag = { kind: "handle", ...h, moved: false };
  frozen.value = range.value;
}
function move(e) {
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.clientX - (drag.x ?? e.clientX), e.clientY - (drag.y ?? e.clientY)) < 3 && drag.kind === "key") return;
  drag.moved = true;
  const p = at(e), m = JSON.parse(JSON.stringify(state.scene)), k = m.keys[drag.i];
  if (drag.kind === "key") {
    drag.t = e.shiftKey ? drag.at0 : Math.round(p.t * 100) / 100;
    drag.v = p.v;
    if (drag.j < 0) k[props.name] = drag.v; else k[props.name][drag.j] = drag.v;
    k.at = drag.t;
  } else {
    const dt = drag.which === "out" ? Math.max(0, p.t - drag.at) : Math.min(0, p.t - drag.at);
    drag.dt = dt; drag.dv = p.v - drag.v;
    const cv = ((k.curve ??= {})[props.name] ??= {}), old = cv[drag.which] || [0, pair.value ? [0, 0] : 0];
    const hv = pair.value ? [...(Array.isArray(old[1]) ? old[1] : [old[1], old[1]])] : drag.dv;
    if (pair.value) hv[drag.j] = drag.dv;
    cv[drag.which] = [dt, hv];
  }
  draft.value = m;
  const w = JSON.parse(JSON.stringify(m));   // (and them: as it would be)
  w.keys.sort((a, b) => a.at - b.at);
  live.work = w;
}
function up() {
  const d = drag;
  drag = null;
  draft.value = null;
  frozen.value = null;
  if (!d?.moved) return;
  live.work = null;
  if (d.kind === "handle") return A.setChannelHandle(props.name, d.i, d.which, d.j, [d.dt, d.dv]);
  const round = (v) => (c.value?.move ? Math.round(v * 1000) / 1000 : Math.round(v * 10) / 10);
  if (Math.abs(d.v - d.v0) > 1e-6) { M.key = d.i; A.setMoveChannel(props.name, d.j, round(d.v)); }
  if (Math.abs(d.t - d.at0) > 0.004) A.moveChannelKey(props.name, d.i, d.t);
}
// a click on the curve's ground: go there
function bgDown(e) { if (e.target === box.value || e.target.tagName === "svg" || e.target.tagName === "polyline") { M.key = null; emit("seek", at(e).t); } }

// ── how it goes on from the picked key (or from every key of it) ──
const picked = computed(() => (M.key !== null && state.scene.keys[M.key]?.[props.name] !== undefined ? M.key : null));
// (the key before it on this joint's track: how that one leaves is how this one arrives, unless it says)
const prevOf = (i) => { const ks = track.value, n = ks.findIndex((x) => x.i === i); return n < 0 ? null : ks[(n - 1 + ks.length) % ks.length].k; };
const pickedType = computed(() => (picked.value === null ? null : curveOf(state.scene.keys[picked.value], props.name)));
const pickedIn = computed(() => (picked.value === null ? null : curveIn(state.scene.keys[picked.value], prevOf(picked.value), props.name)));
const setType = (t, side) => { if (picked.value !== null) A.setChannelCurve(props.name, picked.value, t, side); };
</script>

<template>
  <div class="curves">
    <div class="bar">
      <span class="what"><i :style="{ background: color }" />{{ c?.boneLabel }} · {{ (c?.label || name).replace(/\s*\(.*$/, "") }}<small v-if="pair"> — R solid, L dashed</small></span>
      <span class="now" title="Its number at the playhead (R / L)">{{ M.now.toFixed(2) }} s: <b>{{ nowText }}</b></span>
      <span class="types" :title="picked === null ? 'Pick a key (a point) first' : 'How the curve arrives at this key (from the one before)'">
        <small><Icon name="chevron-left" /> arrives</small>
        <button v-for="[t, ic, tip] in TYPES.filter(([x]) => x !== 'hold')" :key="t" :class="{ on: pickedIn === t }" :disabled="picked === null" :title="`Arrives: ${tip}`" @click="setType(t, 'left')"><Icon :name="ic" /> {{ t === "smooth" ? "ease" : t }}</button>
      </span>
      <span class="types" :title="picked === null ? 'Pick a key (a point) first' : 'How the curve leaves this key (to the next)'">
        <small>leaves <Icon name="chevron-right" /></small>
        <button v-for="[t, ic, tip] in TYPES" :key="t" :class="{ on: pickedType === t }" :disabled="picked === null" :title="`Leaves: ${tip}`" @click="setType(t, 'right')"><Icon :name="ic" /> {{ t === "smooth" ? "ease" : t }}</button>
      </span>
      <span class="all">every key:
        <button v-for="[t, ic, tip] in TYPES" :key="t" :title="`${tip} — at every key of this joint`" @click="A.setChannelCurveAll(name, t)"><Icon :name="ic" /></button>
      </span>
    </div>
    <div ref="box" class="plot" @pointerdown="bgDown" @pointermove="move" @pointerup="up">
      <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
        <line v-if="zeroY !== null" x1="0" x2="1000" :y1="zeroY" :y2="zeroY" class="zero" />
        <polyline v-for="(pts, n) in lines" :key="n" :points="pts" :class="{ dash: n === 1 }" :style="{ stroke: color }" />
        <line v-for="h in handles" :key="`${h.which}${h.j}`" :x1="X(h.at)" :y1="Y(h.v)" :x2="X(h.at + h.h[0])" :y2="Y(h.v + h.h[1])" class="arm" />
        <line :x1="head * 10" :x2="head * 10" y1="0" y2="200" class="head" />
      </svg>
      <span class="lim top">{{ fmt(range[1]) }}</span><span class="lim bottom">{{ fmt(range[0]) }}</span>
      <template v-for="{ i, k } in track" :key="i">
        <b v-for="j in sides" :key="j" class="pt" :class="{ on: i === M.key, left: j === 1 }" :style="{ ...pct(k.at, val(k[name], j)), borderColor: color }"
          :title="`${k.at} s · ${fmt(val(k[name], j))}${j >= 0 ? (j ? ' (L)' : ' (R)') : ''} · arrives ${curveIn(k, prevOf(i), name)}, leaves ${curveOf(k, name)}`" @pointerdown="keyDown($event, i, j)" @pointermove="move" @pointerup="up" />
      </template>
      <b v-for="h in handles" :key="`h${h.which}${h.j}`" class="hd" :style="pct(h.at + h.h[0], h.v + h.h[1])" :title="`its ${h.which === 'out' ? 'out' : 'in'} handle${h.j >= 0 ? (h.j ? ' (L)' : ' (R)') : ''}`"
        @pointerdown="handleDown($event, h)" @pointermove="move" @pointerup="up" />
    </div>
  </div>
</template>

<style scoped>
.curves { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.bar { display: flex; align-items: center; gap: 10px; padding: 4px 64px 4px 14px; font-size: 11px; flex-wrap: wrap; }
.what { display: flex; align-items: center; gap: 6px; font-weight: 600; width: 300px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.what i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.what small { color: var(--ink-2); font-weight: 400; }
.now { font: 11px var(--mono); color: var(--ink-2); }
.now b { color: var(--ink); }
.types, .all { display: inline-flex; gap: 2px; align-items: center; }
.types small { color: var(--ink-2); margin-right: 2px; }
.all { color: var(--ink-2); margin-left: auto; }
.bar button { border: 1px solid var(--line-2); background: var(--field); border-radius: 3px; padding: 1px 6px; cursor: pointer; font-size: 11px; color: var(--ink); }
.bar button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); border-color: transparent; }
.bar button:disabled { opacity: .45; cursor: default; }
.plot { position: relative; flex: 1; min-height: 120px; margin: 4px 64px 8px 288px; border: 1px solid var(--line); border-radius: 3px; background: var(--field); touch-action: none; cursor: crosshair; }
.plot > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
polyline { fill: none; stroke-width: 2; vector-effect: non-scaling-stroke; }
polyline.dash { stroke-dasharray: 6 4; opacity: .8; }
.zero { stroke: var(--line-2); stroke-dasharray: 2 3; vector-effect: non-scaling-stroke; }
.head { stroke: var(--red); stroke-width: 2; vector-effect: non-scaling-stroke; }
.arm { stroke: var(--ink-3); stroke-width: 1; vector-effect: non-scaling-stroke; }
.lim { position: absolute; left: -46px; width: 40px; text-align: right; font: 10px var(--mono); color: var(--ink-3); }
.lim.top { top: 0; } .lim.bottom { bottom: 0; }
.pt { position: absolute; width: 11px; height: 11px; margin: -5.5px 0 0 -5.5px; border-radius: 50%; background: var(--field); border: 2.5px solid; cursor: grab; z-index: 2; }
.pt.left { border-style: dashed; }
.pt.on { background: var(--hot); }
.hd { position: absolute; width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; background: var(--ink-2); transform: rotate(45deg); cursor: grab; z-index: 3; }
</style>
