<script setup>
// A range (F3, the HUD mockups): two caps on one groove, for where something starts and where it ends (fog's from and
// hidden-at, a light's reach). Drag a cap (or click the groove: the nearer cap goes there); the arrow keys move the cap
// in focus by a step (Shift: ten). They never cross: the end stays at least a step past the start. The two values on
// a screen over it. "change": [from, to], now and then while dragged and when let go; one drag, one undo step.
import { ref, computed, watch } from "vue";
import { sender, drag, decimalsOf, arrow } from "../controls.js";

const props = defineProps({
  from: { type: Number, default: 0 }, to: { type: Number, default: 1 }, min: { type: Number, default: 0 }, max: { type: Number, default: 1 },
  step: { type: Number, default: 1 }, unit: { type: String, default: "" }, label: { type: String, default: "" }, color: { type: String, default: "" },
  names: { type: Array, default: () => ["from", "to"] },
});
const emit = defineEmits(["change"]);
const now = ref([props.from, props.to]);
let dragging = false;
watch(() => [props.from, props.to], (v) => { if (!dragging) now.value = v; });
const fmt = (v) => Number(v.toFixed(decimalsOf(props.step)));
const snap = (v) => Math.min(props.max, Math.max(props.min, Math.round(v / props.step) * props.step));
const pc = (v) => (props.max > props.min ? (v - props.min) / (props.max - props.min) : 0) * 100;
const { send, later } = sender(emit, () => now.value.map(fmt));
const track = ref(null);
const valueAt = (e) => { const r = track.value.getBoundingClientRect(); return snap(props.min + ((e.clientX - r.left) / r.width) * (props.max - props.min)); };
function set(i, v) {
  const n = [...now.value];
  n[i] = i === 0 ? Math.min(v, n[1] - props.step) : Math.max(v, n[0] + props.step);
  n[i] = Math.min(props.max, Math.max(props.min, n[i]));
  if (n[0] !== now.value[0] || n[1] !== now.value[1]) { now.value = n; return true; }
  return false;
}
function down(e) {
  const capEl = e.target.closest(".cap");
  const v0 = valueAt(e);
  const i = capEl ? Number(capEl.dataset.i) : Math.abs(v0 - now.value[0]) <= Math.abs(v0 - now.value[1]) ? 0 : 1;
  const move = (ev) => { if (set(i, valueAt(ev))) later(); };
  if (!drag(e, move, () => { send(); dragging = false; })) return;
  dragging = true;
  if (!capEl && set(i, v0)) later();
}
function key(i, e) {
  const by = arrow(e);
  if (!by) return;
  e.preventDefault();
  if (set(i, now.value[i] + by * props.step * (e.shiftKey ? 10 : 1))) send();
}
const left = computed(() => pc(now.value[0])), right = computed(() => pc(now.value[1]));
</script>

<template>
  <span class="range" :style="color ? { '--fill': color } : null">
    <span class="top"><span>{{ label }}</span><span class="val">{{ fmt(now[0]) }} → {{ fmt(now[1]) }}{{ unit ? ` ${unit}` : "" }}</span></span>
    <span ref="track" class="track" @pointerdown="down">
      <span class="fill" :style="{ left: `${left}%`, width: `${right - left}%` }" />
      <button v-for="i in [0, 1]" :key="i" type="button" class="cap" :class="i ? 'r' : 'l'" :data-i="i" role="slider"
        :aria-label="`${label} ${names[i]}`" :aria-valuemin="min" :aria-valuemax="max" :aria-valuenow="fmt(now[i])"
        :style="{ left: `${i ? right : left}%` }" @keydown="key(i, $event)" />
    </span>
    <span class="scale"><span>{{ min }}</span><span>{{ fmt((min + max) / 2) }}</span><span>{{ max }}{{ unit ? ` ${unit}` : "" }}</span></span>
  </span>
</template>

<style scoped>
.range { display: grid; gap: 4px; min-width: 0; --fill: var(--screen-ink); }
.top { display: flex; justify-content: space-between; font-size: 10.5px; font-weight: 600; color: var(--ink-2); }
.val { font-family: var(--mono); color: var(--fill); }
:root:not([data-theme="dark"]) .val { color: var(--ink); }
.track { position: relative; height: 30px; margin: 0 11px; cursor: pointer; touch-action: none; }
.track::before { content: ""; position: absolute; left: -11px; right: -11px; top: 12px; height: 6px; border-radius: 3px; background: var(--groove); box-shadow: var(--groove-shadow); }
.fill { position: absolute; top: 13px; height: 4px; background: var(--fill); box-shadow: 0 0 6px color-mix(in srgb, var(--fill) 60%, transparent); pointer-events: none; }
.cap { position: absolute; top: 3px; width: 22px; height: 24px; margin-left: -11px; padding: 0; border: 0; background: var(--key); box-shadow: var(--key-shadow); cursor: grab; }
.cap.l { border-radius: 6px 2px 2px 6px; }
.cap.r { border-radius: 2px 6px 6px 2px; }
.cap:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
.scale { display: flex; justify-content: space-between; font: 9.5px var(--mono); color: var(--ink-3); }
</style>
