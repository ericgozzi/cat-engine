<script setup>
// A knob in a lit ring (K2, the HUD mockups): for how much of something, min … max (haze, clouds). Drag up or right
// to turn it up (Shift: finer); the arrow keys by a step (Shift: ten); the value on the knob, the ring lit as far as
// it's turned (in its colour). Double-click: type the number. One drag, one undo step.
import { ref, computed, watch } from "vue";
import { sender, drag, decimalsOf, arrow } from "../controls.js";

const props = defineProps({
  value: { type: Number, default: 0 }, min: { type: Number, default: 0 }, max: { type: Number, default: 1 },
  step: { type: Number, default: 0.05 }, label: { type: String, default: "" }, color: { type: String, default: "" },
  size: { type: Number, default: 76 },
});
const emit = defineEmits(["change"]);
const now = ref(props.value);
let dragging = false;
watch(() => props.value, (v) => { if (!dragging) now.value = v; });
const clampSnap = (v) => Math.min(props.max, Math.max(props.min, Math.round(v / props.step) * props.step));
const fmt = (v) => Number(v.toFixed(decimalsOf(props.step)));
const k = computed(() => (props.max > props.min ? (now.value - props.min) / (props.max - props.min) : 0));
const { send, later } = sender(emit, () => fmt(now.value));
// the ring: 270° from bottom left round to bottom right
const R = 35, C = 42, SWEEP = 270;
const pt = (a) => { const t = ((a - 225) * Math.PI) / 180; return [C + R * Math.cos(t), C + R * Math.sin(t)]; };   // (a: 0 … 270, clockwise from bottom left)
const arc = (a) => { const [x0, y0] = pt(0), [x1, y1] = pt(Math.max(0.01, a)); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${a > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
const full = arc(SWEEP);
const lit = computed(() => arc(k.value * SWEEP));
function down(e) {
  const y0 = e.clientY, x0 = e.clientX, start = now.value, span = props.max - props.min;
  const move = (ev) => {
    const d = ((y0 - ev.clientY) + (ev.clientX - x0)) / 150 * span * (ev.shiftKey ? 0.2 : 1);
    const v = clampSnap(start + d);
    if (v !== now.value) { now.value = v; later(); }
  };
  if (drag(e, move, () => { send(); dragging = false; })) dragging = true;
}
function key(e) {
  const by = arrow(e);
  if (!by) return;
  e.preventDefault();
  now.value = clampSnap(now.value + by * props.step * (e.shiftKey ? 10 : 1));
  send();
}
function type() {
  const t = prompt(props.label || "Value", String(fmt(now.value)));
  const v = Number(t);
  if (t === null || t.trim() === "" || !Number.isFinite(v)) return;
  now.value = Math.min(props.max, Math.max(props.min, v));
  send();
}
</script>

<template>
  <span class="ringknob" :style="{ '--fill': color || '#ECECEE', width: `${size}px` }">
    <button type="button" class="ring" role="slider" :aria-label="label || 'value'" :aria-valuemin="min" :aria-valuemax="max" :aria-valuenow="fmt(now)"
      :title="`${label}: drag up or round to turn (Shift: finer) · double-click: type it`" :style="{ width: `${size}px`, height: `${size}px` }"
      @pointerdown="down" @keydown="key" @dblclick="type">
      <svg viewBox="0 0 84 84" aria-hidden="true"><path :d="full" class="track" /><path :d="lit" class="lit" /></svg>
      <span class="knob">{{ fmt(now) }}</span>
    </button>
    <span v-if="label" class="lbl">{{ label }}</span>
  </span>
</template>

<style scoped>
.ringknob { display: grid; justify-items: center; gap: 5px; flex: none; }
.ring { position: relative; padding: 0; border: 0; border-radius: 50%; background: #040506; box-shadow: inset 0 2px 6px rgba(0,0,0,.95), 0 1px 0 rgba(255,255,255,.06); cursor: ns-resize; touch-action: none; }
.ring:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
.ring svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.track { fill: none; stroke: rgba(255,255,255,.1); stroke-width: 4; }
.lit { fill: none; stroke: var(--fill); stroke-width: 4; stroke-linecap: round; filter: drop-shadow(0 0 3px var(--fill)); }
.knob { position: absolute; inset: 19%; display: grid; place-items: center; border-radius: 50%; font: 600 11px var(--mono); color: #E8EAEC;
  background: radial-gradient(circle at 40% 32%, #55555A, #343437 62%, #262628); box-shadow: 0 5px 8px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.18); }
:root:not([data-theme="dark"]) .knob { color: var(--ink); background: radial-gradient(circle at 40% 32%, #FFFFFF, #E8E1D3 70%); box-shadow: 0 2px 4px rgba(31,36,51,.2), inset 0 0 0 1px #DCCFB6; }
.lbl { font-size: 10.5px; font-weight: 600; color: var(--ink-2); }
</style>
