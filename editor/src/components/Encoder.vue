<script setup>
// An endless encoder (K3, the HUD mockups): a ribbed knob that steps a count (fireflies, a frame, a floor), the count
// on a screen beside it. Drag up or round: a step every few pixels (Shift: ten at a time); the arrow keys and the
// mouse wheel step it too. "change": the count, now and then while turned and when let go; one turn, one undo step.
import { ref, watch } from "vue";
import { sender, drag, arrow } from "../controls.js";

const props = defineProps({
  value: { type: Number, default: 0 }, min: { type: Number, default: 0 }, max: { type: Number, default: 100 },
  step: { type: Number, default: 1 }, label: { type: String, default: "" }, color: { type: String, default: "" },
});
const emit = defineEmits(["change"]);
const now = ref(props.value), turn = ref(0);
let dragging = false;
watch(() => props.value, (v) => { if (!dragging) now.value = v; });
const clamp = (v) => Math.min(props.max, Math.max(props.min, v));
const { send, later } = sender(emit, () => now.value);
function down(e) {
  const y0 = e.clientY, x0 = e.clientX, start = now.value, t0 = turn.value;
  const move = (ev) => {
    const px = (y0 - ev.clientY) + (ev.clientX - x0);
    turn.value = t0 + px * 2;
    const v = clamp(start + Math.round(px / 6) * props.step * (ev.shiftKey ? 10 : 1));
    if (v !== now.value) { now.value = v; later(); }
  };
  if (drag(e, move, () => { send(); dragging = false; })) dragging = true;
}
function by(k) { const v = clamp(now.value + k * props.step); turn.value += k * 12; if (v !== now.value) { now.value = v; send(); } }
function key(e) { const k = arrow(e); if (!k) return; e.preventDefault(); by(k * (e.shiftKey ? 10 : 1)); }
function wheel(e) { if (document.activeElement !== e.currentTarget) return; e.preventDefault(); by(e.deltaY < 0 ? 1 : -1); }   // (once it's in focus: the panel still scrolls under it)
</script>

<template>
  <span class="encoder" :style="color ? { '--fill': color } : null">
    <button type="button" class="dial" role="spinbutton" :aria-label="label || 'count'" :aria-valuemin="min" :aria-valuemax="max" :aria-valuenow="now"
      :title="`${label}: drag up or round to count (Shift: by ten) · the wheel or the arrow keys: one`" @pointerdown="down" @keydown="key" @wheel="wheel">
      <span class="ribs" :style="{ transform: `rotate(${turn}deg)` }" /><span class="top" />
    </button>
    <span class="side">
      <span class="screen">{{ now }}</span>
      <span v-if="label" class="lbl">{{ label }}</span>
    </span>
  </span>
</template>

<style scoped>
.encoder { display: flex; align-items: center; gap: 8px; --fill: #ECECEE; }
.dial { position: relative; flex: none; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: none; cursor: ns-resize; touch-action: none; }
.dial:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
.ribs { position: absolute; inset: 0; border-radius: 50%; background: repeating-conic-gradient(#43474C 0 6deg, #24272A 6deg 12deg); box-shadow: 0 4px 8px rgba(0,0,0,.55), inset 0 0 0 1px #111; }
.top { position: absolute; inset: 9px; border-radius: 50%; background: radial-gradient(circle at 40% 32%, #4E5358, #2C3034 70%); box-shadow: inset 0 1px 0 rgba(255,255,255,.18); }
:root:not([data-theme="dark"]) .ribs { background: repeating-conic-gradient(#FFFFFF 0 6deg, #DCCFB6 6deg 12deg); box-shadow: 0 2px 4px rgba(31,36,51,.2), inset 0 0 0 1px #CDBE9F; }
:root:not([data-theme="dark"]) .top { background: radial-gradient(circle at 40% 32%, #FFFFFF, #EFE7D8 70%); box-shadow: inset 0 0 0 1px #DCCFB6; }
.side { display: grid; gap: 3px; justify-items: start; }
.screen { min-width: 44px; padding: 5px 8px; border-radius: 6px; background: #040506; box-shadow: inset 0 2px 5px rgba(0,0,0,.9); font: 600 13px var(--mono); color: var(--fill); text-shadow: 0 0 8px color-mix(in srgb, var(--fill) 50%, transparent); text-align: center; }
.lbl { font-size: 10.5px; font-weight: 600; color: var(--ink-2); }
</style>
