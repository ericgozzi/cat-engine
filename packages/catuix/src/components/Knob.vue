<script setup>
// A hardware knob for a turn (Graphite): drag it up or down (or round) to turn, by a degree (Ctrl: by its step,
// usually 15°); the − and + keys turn it by a step; the angle is on a little screen (type in it, or drag it). It says
// what it's at as it turns ("change", in degrees, now and then and when let go): one drag, one step (hooks.dragStart / dragEnd).
import { ref, watch } from "vue";
import { hooks } from "../hooks.js";
import Icon from "./Icon.vue";

const props = defineProps({ value: { type: Number, default: 0 }, step: { type: Number, default: 15 }, label: { type: String, default: "turn" } });
const emit = defineEmits(["change"]);
const now = ref(props.value);
let dragging = false;
watch(() => props.value, (v) => { if (!dragging) now.value = v; });
const wrap = (d) => { const x = ((Math.round(d * 10) / 10) % 360 + 540) % 360 - 180; return x === -180 ? 180 : x; };   // (−180 … 180]
let sent = 0, timer = 0;
const send = () => { clearTimeout(timer); timer = 0; sent = performance.now(); emit("change", now.value); };
const later = () => { if (performance.now() - sent > 80) send(); else if (!timer) timer = setTimeout(send, 80); };
function down(e) {
  if (e.button !== 0) return;
  const el = e.currentTarget;
  el.setPointerCapture(e.pointerId);
  dragging = true; hooks.dragStart();
  const y0 = e.clientY, x0 = e.clientX, start = now.value;
  const move = (ev) => {
    let d = start + (y0 - ev.clientY) + (ev.clientX - x0);   // (up or right: more)
    if (ev.ctrlKey) d = Math.round(d / props.step) * props.step;
    const v = wrap(d);
    if (v !== now.value) { now.value = v; later(); }
  };
  const up = () => {
    el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
    send();
    dragging = false; hooks.dragEnd();
  };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
}
const by = (k) => { now.value = wrap(Math.round((now.value + k * props.step) / props.step) * props.step); send(); };
function typed(e) { const v = Number(e.target.value); if (Number.isFinite(v)) { now.value = wrap(v); send(); } }
function key(e) {
  const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
  if (!k) return;
  e.preventDefault();
  if (e.shiftKey) by(k); else { now.value = wrap(now.value + k); send(); }
}
</script>

<template>
  <span class="knobset">
    <button type="button" class="knob" role="slider" :aria-label="label" aria-valuemin="-180" aria-valuemax="180" :aria-valuenow="now"
      title="Drag up or down to turn (Ctrl: by steps) · arrow keys: a degree, Shift: a step" @pointerdown="down" @keydown="key">
      <span class="dial" :style="{ transform: `rotate(${now}deg)` }"><i /></span>
    </button>
    <span class="side">
      <span class="readout"><input type="number" step="1" :value="now" :aria-label="label" @change="typed"><small>°</small></span>
      <span class="keys">
        <button type="button" class="k" :aria-label="`${label}: ${step}° the other way`" @click="by(-1)"><Icon name="minus" :size="13" /></button>
        <button type="button" class="k" :aria-label="`${label}: ${step}° more`" @click="by(1)"><Icon name="plus" :size="13" /></button>
      </span>
    </span>
  </span>
</template>

<style scoped>
.knobset { display: flex; align-items: center; gap: 12px; }
.knob { position: relative; flex: none; width: 58px; height: 58px; padding: 0; border: 0; border-radius: 50%; background: var(--groove); box-shadow: var(--groove-shadow); cursor: ns-resize; touch-action: none; }
.knob:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
.dial { position: absolute; inset: 6px; border-radius: 50%; background: radial-gradient(circle at 40% 32%, #55555A, #343437 62%, #262628); box-shadow: 0 5px 8px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.18); }
:root:not([data-theme="dark"]) .dial { background: radial-gradient(circle at 40% 32%, #FFFFFF, #E8E1D3 70%); box-shadow: 0 2px 4px rgba(31,36,51,.2), inset 0 0 0 1px #DCCFB6; }
.dial i { position: absolute; left: calc(50% - 2px); top: 5px; width: 4px; height: 12px; border-radius: 2px; background: var(--active); }
.side { display: grid; gap: 5px; }
.readout { display: flex; align-items: center; gap: 3px; }
.readout input { width: 62px; height: 24px; text-align: center; }
.readout small { color: var(--ink-3); }
.keys { display: flex; gap: 4px; }
.k { display: grid; place-items: center; width: 30px; height: 24px; padding: 0; border: 0; border-radius: 7px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.k:active { background: var(--key-down); box-shadow: var(--key-down-shadow); }
</style>
