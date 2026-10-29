<script setup>
// A dial for a joint that goes all the way round (its axis says loop): drag round it, or type the number. Seen from
// the side, as the arm moves: 0 down, 90 ahead (to the right), 180 up, −90 back; past 180 it goes on at −179 (the
// short way, never back round). input: while dragged (shown at once); change: let go (saved).
import { ref } from "vue";
import { wrapAngle } from "@engine/characters/skeleton.js";
const props = defineProps({ value: { type: Number, default: 0 }, step: { type: Number, default: 1 } });
const emit = defineEmits(["input", "change"]);
const el = ref(null);
const shown = ref(null);   // (while dragged: what it shows)
const now = () => shown.value ?? props.value;
// the hand's end for an angle (0 down, 90 to the right, 180 up)
const tip = (a, r = 15) => { const t = (a * Math.PI) / 180; return [20 + Math.sin(t) * r, 20 + Math.cos(t) * r]; };
function angleAt(e) {
  const b = el.value.getBoundingClientRect(), x = e.clientX - (b.left + b.width / 2), y = e.clientY - (b.top + b.height / 2);
  const a = (Math.atan2(x, y) * 180) / Math.PI;   // (0 down, 90 right, ±180 up)
  const snapped = e.shiftKey ? a : Math.round(a / (props.step >= 1 ? 5 : props.step)) * (props.step >= 1 ? 5 : props.step);
  return Math.round(wrapAngle(snapped) * 10) / 10;
}
function down(e) {
  el.value.setPointerCapture(e.pointerId);
  shown.value = angleAt(e);
  emit("input", shown.value);
}
function move(e) {
  if (shown.value === null) return;
  shown.value = angleAt(e);
  emit("input", shown.value);
}
function up() {
  if (shown.value === null) return;
  const v = shown.value;
  shown.value = null;
  emit("change", v);
}
const typed = (e) => { const v = Number(e.target.value); if (Number.isFinite(v)) emit("change", Math.round(wrapAngle(v) * 10) / 10); };
// a step with the arrow keys (round the loop)
const nudge = (by) => emit("change", wrapAngle(now() + by));
</script>

<template>
  <span class="dial">
    <svg ref="el" viewBox="0 0 40 40" width="40" height="40" role="slider" tabindex="0" :aria-valuenow="now()" aria-valuemin="-180" aria-valuemax="180"
      aria-label="Angle (drag round)" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up"
      @keydown.left.prevent="nudge(-step)" @keydown.right.prevent="nudge(step)" @keydown.down.prevent="nudge(-step)" @keydown.up.prevent="nudge(step)">
      <circle cx="20" cy="20" r="17" class="ring" />
      <line v-for="a in [0, 90, 180, -90]" :key="a" :x1="tip(a, 14)[0]" :y1="tip(a, 14)[1]" :x2="tip(a, 17)[0]" :y2="tip(a, 17)[1]" class="tick" />
      <line x1="20" y1="20" :x2="tip(now())[0]" :y2="tip(now())[1]" class="hand" />
      <circle :cx="tip(now())[0]" :cy="tip(now())[1]" r="3" class="knob" />
      <circle cx="20" cy="20" r="2" class="hub" />
    </svg>
    <input type="number" min="-180" max="180" :step="step" :value="now()" @change="typed" aria-label="Angle">
  </span>
</template>

<style scoped>
.dial { display: inline-flex; align-items: center; gap: 6px; }
svg { flex: none; cursor: grab; touch-action: none; border-radius: 50%; }
svg:focus-visible { outline: 2px solid var(--accent); }
.ring { fill: var(--field); stroke: var(--line-2); stroke-width: 1.5; }
.tick { stroke: var(--ink-3); stroke-width: 1.2; }
.hand { stroke: var(--accent); stroke-width: 2.2; stroke-linecap: round; }
.knob { fill: var(--accent); }
.hub { fill: var(--ink-2); }
input { width: 64px; }
</style>
