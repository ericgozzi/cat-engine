<script setup>
// A hardware fader (Graphite): a groove, its fill lit up to the value, a light cap you drag (or click anywhere on the
// groove), and the value on a little screen next to it (type in it, or drag it like any number field). The arrow
// keys move it by a step (Shift: ten). It says what it's at as it moves ("change", now and then and when let go):
// the store makes one drag one undo step (scrub), as a dragged number field does.
import { ref, computed, watch } from "vue";
import { scrub } from "../store.js";

const props = defineProps({
  value: { type: Number, default: 0 }, min: { type: Number, default: 0 }, max: { type: Number, default: 1 },
  step: { type: Number, default: 0.01 }, unit: { type: String, default: "" }, label: { type: String, default: "" },
  color: { type: String, default: "" },   // (the fill's: the light's own colour, say; default the theme's)
});
const emit = defineEmits(["change"]);
const now = ref(props.value);
let dragging = false;
watch(() => props.value, (v) => { if (!dragging) now.value = v; });
const decimals = computed(() => (String(props.step).split(".")[1] || "").length);
const clampSnap = (v) => Math.min(props.max, Math.max(props.min, Math.round(v / props.step) * props.step));
const fmt = (v) => Number(v.toFixed(decimals.value));
const at = computed(() => (props.max > props.min ? (now.value - props.min) / (props.max - props.min) : 0) * 100);
const track = ref(null);
let sent = 0, timer = 0;
const send = () => { clearTimeout(timer); timer = 0; sent = performance.now(); emit("change", fmt(now.value)); };
const later = () => { if (performance.now() - sent > 80) send(); else if (!timer) timer = setTimeout(send, 80); };
function valueAt(e) {
  const r = track.value.getBoundingClientRect();
  return clampSnap(props.min + ((e.clientX - r.left) / r.width) * (props.max - props.min));
}
function down(e) {
  if (e.button !== 0) return;
  const el = e.currentTarget;
  el.setPointerCapture(e.pointerId);
  dragging = true; scrub.on = true; scrub.stepped = false;
  const startX = e.clientX, start = now.value, onCap = !!e.target.closest(".cap");
  if (!onCap) { now.value = valueAt(e); later(); }
  const move = (ev) => {
    const r = track.value.getBoundingClientRect();
    const v = onCap ? clampSnap(start + ((ev.clientX - startX) / r.width) * (props.max - props.min) * (ev.shiftKey ? 0.1 : 1)) : valueAt(ev);
    if (v !== now.value) { now.value = v; later(); }
  };
  const up = () => {
    el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
    send();
    dragging = false; scrub.on = false; scrub.stepped = false;
  };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
}
function key(e) {
  const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
  if (!by) return;
  e.preventDefault();
  now.value = clampSnap(now.value + by * props.step * (e.shiftKey ? 10 : 1));
  send();
}
function typed(e) {
  const v = Number(e.target.value);
  if (!Number.isFinite(v)) return;
  now.value = Math.min(props.max, Math.max(props.min, v));
  emit("change", fmt(now.value));
}
</script>

<template>
  <span class="fader" :style="color ? { '--fill': color } : null">
    <span ref="track" class="track" @pointerdown="down">
      <span class="fill" :style="{ width: `${at}%` }" />
      <button type="button" class="cap" role="slider" :aria-label="label || 'value'" :aria-valuemin="min" :aria-valuemax="max" :aria-valuenow="fmt(now)"
        :style="{ left: `${at}%` }" @keydown="key"><i /></button>
    </span>
    <span class="readout"><input type="number" :min="min" :max="max" :step="step" :value="fmt(now)" :aria-label="label || 'value'" @change="typed"><small v-if="unit">{{ unit }}</small></span>
  </span>
</template>

<style scoped>
.fader { display: flex; align-items: center; gap: 10px; min-width: 0; --fill: var(--screen-ink); }
.track { position: relative; flex: 1; min-width: 60px; height: 28px; cursor: pointer; touch-action: none; }
.track::before { content: ""; position: absolute; left: 0; right: 0; top: 11px; height: 6px; border-radius: 3px; background: var(--groove); box-shadow: var(--groove-shadow); }
.fill { position: absolute; left: 0; top: 12px; height: 4px; border-radius: 2px; background: var(--fill); box-shadow: 0 0 6px color-mix(in srgb, var(--fill) 45%, transparent); pointer-events: none; }
.cap { position: absolute; top: 3px; width: 26px; height: 22px; margin-left: -13px; padding: 0; border: 0; border-radius: 6px; background: var(--cap); box-shadow: var(--cap-shadow); cursor: grab; }
.cap:active { cursor: grabbing; }
.cap:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
.cap i { position: absolute; left: 12px; top: 5px; width: 2px; height: 12px; border-radius: 1px; background: var(--active); }
.readout { display: flex; align-items: center; gap: 3px; flex: none; }
.readout input { width: 56px; height: 24px; text-align: center; }
.readout small { color: var(--ink-3); font-size: 10.5px; }
</style>
