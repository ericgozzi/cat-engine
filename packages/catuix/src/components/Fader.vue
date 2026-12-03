<script setup>
// A hardware fader (Graphite): a groove, its fill lit up to the value, a cap you drag (or click anywhere on the groove).
// The arrow keys move it by a step (Shift: ten). It says what it's at as it moves ("change", now and then and when let
// go): one drag is one drag for the app (hooks.dragStart / dragEnd), as a dragged number field. Its looks (the HUD mockups):
//   look "rail" (S1, the default): a light cap, the value on a little screen next to it (type in it, or drag it);
//   look "slot" (S2): a ribbed thumb in a deep groove, a screen over it counting the steps: for one small fine number;
//   look "screen" (S3): the cap is a screen with the value on it: for the one number that matters (a preview);
//   vertical (F1): a thin fader standing up, the value under it (a pair side by side: a mixer); meter (F2): with a
//   lit meter beside it.
import { ref, computed, watch } from "vue";
import { sender, drag, decimalsOf, arrow } from "../drag.js";

const props = defineProps({
  value: { type: Number, default: 0 }, min: { type: Number, default: 0 }, max: { type: Number, default: 1 },
  step: { type: Number, default: 0.01 }, unit: { type: String, default: "" }, label: { type: String, default: "" },
  color: { type: String, default: "" },   // (the fill's: the light's own colour, say; default the theme's)
  look: { type: String, default: "rail" },   // "rail" | "slot" | "screen"
  vertical: { type: Boolean, default: false }, meter: { type: Boolean, default: false },
  height: { type: Number, default: 116 },   // (a vertical one's groove, px)
});
const emit = defineEmits(["change"]);
const now = ref(props.value);
let dragging = false;
watch(() => props.value, (v) => { if (!dragging) now.value = v; });
const decimals = computed(() => decimalsOf(props.step));
const clampSnap = (v) => Math.min(props.max, Math.max(props.min, Math.round(v / props.step) * props.step));
const fmt = (v) => Number(v.toFixed(decimals.value));
const at = computed(() => (props.max > props.min ? (now.value - props.min) / (props.max - props.min) : 0) * 100);
const track = ref(null);
const { send, later } = sender(emit, () => fmt(now.value));
// along the groove: 0 … 1 (a vertical one: up is more)
const along = (e) => { const r = track.value.getBoundingClientRect(); return props.vertical ? (r.bottom - e.clientY) / r.height : (e.clientX - r.left) / r.width; };
const valueAt = (e) => clampSnap(props.min + along(e) * (props.max - props.min));
function down(e) {
  const start = now.value, onCap = !!e.target.closest(".cap"), a0 = onCap ? along(e) : 0;
  const move = (ev) => {
    const v = onCap ? clampSnap(start + (along(ev) - a0) * (props.max - props.min) * (ev.shiftKey ? 0.1 : 1)) : valueAt(ev);
    if (v !== now.value) { now.value = v; later(); }
  };
  if (!drag(e, move, () => { send(); dragging = false; })) return;
  dragging = true;
  if (!onCap) { now.value = valueAt(e); later(); }
}
function key(e) {
  const by = arrow(e);
  if (!by) return;
  e.preventDefault();
  now.value = clampSnap(now.value + by * props.step * (e.shiftKey ? 10 : 1));
  send();
}
function typed(e) {
  const v = Number(e.target.value);
  // (emptied, or not a number, which a number field turns into "": what it was, not 0)
  if (e.target.value.trim() === "" || !Number.isFinite(v)) { e.target.value = fmt(now.value); return; }
  now.value = Math.min(props.max, Math.max(props.min, v));
  emit("change", fmt(now.value));
}
const SEGS = 10;
const lit = computed(() => Math.round((at.value / 100) * SEGS));
const ticks = computed(() => Math.max(1, Math.round((at.value / 100) * 24)));
</script>

<template>
  <span class="fader" :class="[look, { vertical }]" :style="color ? { '--fill': color } : null">
    <span v-if="vertical && meter" class="meter" aria-hidden="true"><i v-for="i in SEGS" :key="i" :class="{ on: SEGS - i < lit, top: SEGS - i === lit - 1 }" /></span>
    <span class="body">
      <span v-if="look === 'slot'" class="scale" aria-hidden="true"><i :style="{ width: `${at}%`, '--n': ticks }" /></span>
      <span ref="track" class="track" :style="vertical ? { height: `${height}px` } : null" @pointerdown="down">
        <span v-if="look !== 'slot'" class="fill" :style="vertical ? { height: `${at}%` } : { width: `${at}%` }" />
        <button type="button" class="cap" role="slider" :aria-label="label || 'value'" :aria-valuemin="min" :aria-valuemax="max" :aria-valuenow="fmt(now)"
          :aria-orientation="vertical ? 'vertical' : 'horizontal'" :style="vertical ? { bottom: `${at}%` } : { left: `${at}%` }" @keydown="key">
          <span v-if="look === 'screen'" class="capscreen">{{ fmt(now) }}<small v-if="unit">{{ unit }}</small></span><i v-else-if="look === 'rail'" />
        </button>
      </span>
    </span>
    <span v-if="look !== 'screen'" class="readout"><input type="number" :min="min" :max="max" :step="step" :value="fmt(now)" :aria-label="label || 'value'" @change="typed"><small v-if="unit">{{ unit }}</small></span>
  </span>
</template>

<style scoped>
.fader { display: flex; align-items: center; gap: 10px; min-width: 0; --fill: var(--screen-ink); }
.body { position: relative; flex: 1; min-width: 60px; display: grid; gap: 5px; }
.track { position: relative; height: 28px; cursor: pointer; touch-action: none; }
.track::before { content: ""; position: absolute; left: 0; right: 0; top: 11px; height: 6px; border-radius: 3px; background: var(--groove); box-shadow: var(--groove-shadow); }
.fill { position: absolute; left: 0; top: 12px; height: 4px; border-radius: 2px; background: var(--fill); box-shadow: 0 0 6px color-mix(in srgb, var(--fill) 45%, transparent); pointer-events: none; }
.cap { position: absolute; top: 3px; width: 26px; height: 22px; margin-left: -13px; padding: 0; border: 0; border-radius: 6px; background: var(--cap); box-shadow: var(--cap-shadow); cursor: grab; }
.cap:active { cursor: grabbing; }
.cap:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
.cap i { position: absolute; left: 12px; top: 5px; width: 2px; height: 12px; border-radius: 1px; background: var(--active); }
.readout { display: flex; align-items: center; gap: 3px; flex: none; }
.readout input { width: 56px; height: 24px; text-align: center; }
.readout small { color: var(--ink-3); font-size: 10.5px; }

/* S2: a slot, a ribbed thumb, a screen counting the steps over it */
.slot .scale { height: 14px; border-radius: 4px; background: var(--screen); box-shadow: var(--screen-shadow); padding: 4px 6px; }
.slot .scale i { display: block; height: 6px; max-width: 100%; background: repeating-linear-gradient(90deg, var(--fill) 0 1px, transparent 1px 7px); opacity: .9; }
.slot .track { height: 22px; }
.slot .track::before { top: 0; height: 22px; border-radius: 11px; }
.slot .cap { top: 2px; width: 40px; height: 18px; margin-left: -20px; border-radius: 9px; background: repeating-linear-gradient(90deg, #4A4F54 0 2px, #2A2E32 2px 4px); box-shadow: inset 0 1px 0 rgba(255,255,255,.2), 0 2px 4px rgba(0,0,0,.6); }
:root:not([data-theme="dark"]) .slot .cap { background: repeating-linear-gradient(90deg, #FFFFFF 0 2px, #DCCFB6 2px 4px); box-shadow: inset 0 0 0 1px #CDBE9F; }

/* S3: the cap is a screen */
.screen .track { height: 40px; }
.screen .track::before { top: 17px; }
.screen .fill { top: 18px; }
.screen .cap { top: 0; width: 60px; height: 40px; margin-left: -30px; padding: 5px; border-radius: 8px; background: linear-gradient(180deg, #4A4F54, #2E3236); box-shadow: inset 0 1px 0 rgba(255,255,255,.22), 0 3px 0 #0A0B0C, 0 6px 10px rgba(0,0,0,.45); }
.capscreen { display: grid; place-items: center; grid-auto-flow: column; gap: 1px; height: 100%; border-radius: 4px; background: #040506; box-shadow: inset 0 1px 3px rgba(0,0,0,.9);
  font: 600 12px var(--mono); color: var(--fill); text-shadow: 0 0 6px color-mix(in srgb, var(--fill) 60%, transparent); }
.capscreen small { font-size: 9px; opacity: .7; }
.screen .body { margin: 0 30px; }   /* (the cap's half over each end) */

/* F1 / F2: standing up */
.vertical { flex-direction: row; align-items: flex-end; gap: 6px; flex: none; }
.vertical .body { flex: none; min-width: 0; width: 28px; justify-items: center; }
.vertical .track { width: 28px; }
.vertical .track::before { left: 11px; right: auto; top: 0; bottom: 0; width: 6px; height: auto; }
.vertical .fill { left: 12px; top: auto; bottom: 0; width: 4px; height: 0; }
.vertical .cap { top: auto; left: 0; width: 28px; height: 12px; margin: 0 0 -6px; border-radius: 3px; }
.vertical .cap i { left: 4px; top: 5px; width: 20px; height: 2px; }
.fader.vertical { display: grid; grid-template-columns: auto auto; grid-template-rows: auto auto; justify-items: center; align-items: end; }
.fader.vertical .readout { position: static; grid-column: 1 / -1; }
.fader.vertical .readout input { width: 48px; }
.meter { display: grid; gap: 3px; padding: 5px 4px; border-radius: 5px; background: #040506; box-shadow: inset 0 2px 4px rgba(0,0,0,.9); }
.meter i { width: 10px; height: 6px; background: #1A1D20; }
.meter i.on { background: var(--fill); }
.meter i.top { box-shadow: 0 0 5px var(--fill); }
</style>
