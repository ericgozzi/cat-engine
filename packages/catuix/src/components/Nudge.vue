<script setup>
// Nudge (the HUD mockups' "Move, turn, size" B, with a screen): what's picked, moved and turned by steps. The screen
// shows it from above (the scene's x across, z down: its back, −z, at the top), an arrow for the way it faces, and
// with each step an arrow the way it went (a curved one round it when it turns). Under it the keys: a cross moves it
// along the ground, ⤒ ⤓ up and down, ↺ ↻ turn it; an endless dial picks the step (1 cm … 1 m) and keys the turn's
// (5°, 15°, 45°). Hold a key and it goes on (one undo step all of it). The numbers under the screen: type in them.
// "change": { x, y, z, turn } (turn in degrees, round the up axis); what's picked says how to keep them.
import { ref, computed } from "vue";
import { hooks } from "../hooks.js";
import Icon from "./Icon.vue";
import Rotary from "./Rotary.vue";

const props = defineProps({
  x: { type: Number, default: 0 }, y: { type: Number, default: 0 }, z: { type: Number, default: 0 },
  turn: { type: Number, default: 0 },   // degrees (as the engine turns: more is anticlockwise seen from above)
  label: { type: String, default: "it" },
  noTurn: Boolean,   // (a light: it doesn't turn; no turn keys, a dot for it)
  bare: Boolean,     // (no screen of its own: another one shows it, PathScope's map)
});
const emit = defineEmits(["change"]);
const STEPS = [0.01, 0.05, 0.1, 0.25, 0.5, 1];
const TURNS = [5, 15, 45];
const stepI = ref(2), turnStep = ref(15);
const step = computed(() => STEPS[stepI.value]);
const stepText = computed(() => (step.value < 1 ? `${Math.round(step.value * 100)} cm` : `${step.value} m`));
const r3 = (v) => Math.round(v * 1000) / 1000;
const wrap = (d) => { const a = ((Math.round(d * 10) / 10) % 360 + 540) % 360 - 180; return a === -180 ? 180 : a; };

// what the screen shows going: { kind: "move" | "turn" | "lift", dx, dz, way, n } (n: to start its animation again)
const flash = ref(null);
let n = 0;
function go(kind, a, b) {
  const v = { x: props.x, y: props.y, z: props.z, turn: props.turn };
  if (kind === "move") { v.x = r3(v.x + a * step.value); v.z = r3(v.z + b * step.value); }
  else if (kind === "lift") v.y = r3(v.y + a * step.value);
  else v.turn = wrap(v.turn + a * turnStep.value);
  flash.value = { kind, dx: a, dz: b, way: a, n: ++n };
  emit("change", v);
}
// hold a key: again and again (faster after a while), one undo step all of it
let timer = 0;
function hold(e, kind, a, b) {
  if (e.button !== 0) return;
  e.preventDefault();
  hooks.dragStart();
  go(kind, a, b);
  let wait = 380;
  const again = () => { go(kind, a, b); wait = Math.max(60, wait * 0.8); timer = setTimeout(again, wait); };
  timer = setTimeout(again, wait);
  const up = () => { clearTimeout(timer); hooks.dragEnd(); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
}
const key = (e, kind, a, b) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(kind, a, b); } };
// the step's dial: drag up or round, the wheel (once in focus), the arrow keys
function dial(e) {
  if (e.button !== 0) return;
  const el = e.currentTarget; el.setPointerCapture(e.pointerId);
  const y0 = e.clientY, x0 = e.clientX, i0 = stepI.value;
  const move = (ev) => { stepI.value = Math.min(STEPS.length - 1, Math.max(0, i0 + Math.round(((y0 - ev.clientY) + (ev.clientX - x0)) / 18))); };
  const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up);
}
const dialBy = (k) => { stepI.value = Math.min(STEPS.length - 1, Math.max(0, stepI.value + k)); };
function dialKey(e) { const k = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); dialBy(k); } }
function dialWheel(e) { if (document.activeElement !== e.currentTarget) return; e.preventDefault(); dialBy(e.deltaY < 0 ? 1 : -1); }
// typed numbers
function typed(k, e) {
  const t = Number(e.target.value);
  if (!Number.isFinite(t)) { e.target.value = props[k]; return; }
  const v = { x: props.x, y: props.y, z: props.z, turn: props.turn, [k]: k === "turn" ? wrap(t) : r3(t) };
  emit("change", v);
}

// the screen: 300 × 150, it in the middle; the scene's −z up (its back), x to the right
const W = 300, H = 150, CX = 150, CY = 78;
const dirArrow = computed(() => {
  const f = flash.value;
  if (!f || f.kind !== "move") return null;
  const len = Math.hypot(f.dx, f.dz) || 1, ux = f.dx / len, uz = f.dz / len;
  const x0 = CX + ux * 30, y0 = CY + uz * 30, x1 = CX + ux * 54, y1 = CY + uz * 54;
  const hx = -uz, hz = ux;   // (the head's sides)
  return { line: `M${x0} ${y0} L${x1} ${y1}`, head: `M${x1 - ux * 9 + hx * 6} ${y1 - uz * 9 + hz * 6} L${x1} ${y1} L${x1 - ux * 9 - hx * 6} ${y1 - uz * 9 - hz * 6}` };
});
// a curved arrow round it: ↻ (clockwise from above: + turn) or ↺
const turnArrow = computed(() => {
  const f = flash.value;
  if (!f || f.kind !== "turn") return null;
  const R = 40, a0 = -150, a1 = -30, way = f.way < 0 ? 1 : -1;   // (a turn less: clockwise from above)
  const p = (a) => [CX + R * Math.cos((a * Math.PI) / 180), CY + R * Math.sin((a * Math.PI) / 180)];
  const [sx, sy] = p(way > 0 ? a0 : a1), [ex, ey] = p(way > 0 ? a1 : a0);
  const ta = ((way > 0 ? a1 : a0) * Math.PI) / 180, tx = -Math.sin(ta) * way, ty = Math.cos(ta) * way;   // (the tangent where it ends)
  return { arc: `M${sx} ${sy} A${R} ${R} 0 0 ${way > 0 ? 1 : 0} ${ex} ${ey}`, head: `M${ex - tx * 8 - ty * 5} ${ey - ty * 8 + tx * 5} L${ex} ${ey} L${ex - tx * 8 + ty * 5} ${ey - ty * 8 - tx * 5}` };
});
const lift = computed(() => (flash.value?.kind === "lift" ? flash.value.way : 0));
// the grid round it moves the other way as it goes (a step a line): it looks like it travels
const gridShift = computed(() => ({ x: -((props.x / step.value) % 1) * 24, y: -((props.z / step.value) % 1) * 24 }));
</script>

<template>
  <div class="nudge">
    <div v-if="!bare" class="screen" role="img" :aria-label="`${label} from above: x ${x}, z ${z}, up ${y}, turned ${turn}°`">
      <svg :viewBox="`0 0 ${W} ${H}`" aria-hidden="true">
        <defs><pattern id="nudge-grid" width="24" height="24" patternUnits="userSpaceOnUse" :x="gridShift.x + CX" :y="gridShift.y + CY"><circle cx="0" cy="0" r="1" fill="#2A2A2D" /></pattern></defs>
        <rect :width="W" :height="H" fill="url(#nudge-grid)" />
        <!-- the axes through it -->
        <line :x1="CX - 110" :y1="CY" :x2="CX + 110" :y2="CY" stroke="#F06352" stroke-width=".6" opacity=".45" />
        <line :x1="CX" :y1="CY - 64" :x2="CX" :y2="CY + 64" stroke="#5B8FD6" stroke-width=".6" opacity=".45" />
        <text :x="CX + 114" :y="CY + 3" class="ax" fill="#F06352">x</text>
        <text :x="CX + 4" :y="CY + 70" class="ax" fill="#5B8FD6">z</text>
        <!-- it, turned, the way it faces -->
        <g v-if="noTurn" :transform="`translate(${CX} ${CY})`" class="it"><circle r="12" fill="rgba(255,122,69,.14)" stroke="#FF7A45" stroke-width="1.6" /><circle r="3" fill="#FF7A45" /></g>
        <g v-else :transform="`translate(${CX} ${CY}) rotate(${-turn})`" class="it">
          <rect x="-17" y="-17" width="34" height="34" rx="6" fill="rgba(255,122,69,.14)" stroke="#FF7A45" stroke-width="1.6" />
          <path d="M0 4 L0 24 M-5 19 L0 25 L5 19" fill="none" stroke="#FF7A45" stroke-width="1.6" />
        </g>
        <!-- where it went -->
        <g v-if="dirArrow" :key="`m${flash.n}`" class="flash" stroke="#FFD23F" stroke-width="2.4" fill="none" stroke-linecap="round"><path :d="dirArrow.line" /><path :d="dirArrow.head" /></g>
        <g v-if="turnArrow" :key="`t${flash.n}`" class="flash" stroke="#2BE38B" stroke-width="2.4" fill="none" stroke-linecap="round"><path :d="turnArrow.arc" /><path :d="turnArrow.head" /></g>
        <g v-if="lift" :key="`l${flash.n}`" class="flash" stroke="#B98CFF" stroke-width="2.4" fill="none" stroke-linecap="round">
          <path :d="lift > 0 ? `M${CX + 34} ${CY + 14} L${CX + 34} ${CY - 18} M${CX + 28} ${CY - 12} L${CX + 34} ${CY - 18} L${CX + 40} ${CY - 12}` : `M${CX + 34} ${CY - 18} L${CX + 34} ${CY + 14} M${CX + 28} ${CY + 8} L${CX + 34} ${CY + 14} L${CX + 40} ${CY + 8}`" />
        </g>
      </svg>
      <span class="ro tl">{{ label.toUpperCase() }} · FROM ABOVE</span>
      <span class="ro tr">STEP {{ stepText.toUpperCase() }}{{ noTurn ? "" : ` · ${turnStep}°` }}</span>
    </div>

    <div class="nums" :class="{ three: noTurn }">
      <label><b class="cx">x</b><input type="number" step="0.05" :value="x" aria-label="x" @change="typed('x', $event)"></label>
      <label><b class="cz">z</b><input type="number" step="0.05" :value="z" aria-label="z" @change="typed('z', $event)"></label>
      <label><b class="cy">up</b><input type="number" step="0.05" :value="y" aria-label="up" @change="typed('y', $event)"></label>
      <label v-if="!noTurn"><b>turn</b><input type="number" step="1" :value="turn" aria-label="turn, degrees" @change="typed('turn', $event)"></label>
    </div>

    <div class="pad">
      <div class="cross">
        <span /><button class="k" title="Back (−z): hold to go on" aria-label="Back" @pointerdown="hold($event, 'move', 0, -1)" @keydown="key($event, 'move', 0, -1)"><Icon name="arrow-up" :size="16" /></button><span />
        <button class="k" title="Left (−x)" aria-label="Left" @pointerdown="hold($event, 'move', -1, 0)" @keydown="key($event, 'move', -1, 0)"><Icon name="arrow-left" :size="16" /></button>
        <span class="mid">XZ</span>
        <button class="k" title="Right (+x)" aria-label="Right" @pointerdown="hold($event, 'move', 1, 0)" @keydown="key($event, 'move', 1, 0)"><Icon name="arrow-right" :size="16" /></button>
        <span /><button class="k" title="Ahead (+z)" aria-label="Ahead" @pointerdown="hold($event, 'move', 0, 1)" @keydown="key($event, 'move', 0, 1)"><Icon name="arrow-down" :size="16" /></button><span />
      </div>
      <div class="col">
        <button class="k" title="Up" aria-label="Up" @pointerdown="hold($event, 'lift', 1, 0)" @keydown="key($event, 'lift', 1, 0)"><Icon name="arrow-up-to-line" :size="16" /></button>
        <button class="k" title="Down" aria-label="Down" @pointerdown="hold($event, 'lift', -1, 0)" @keydown="key($event, 'lift', -1, 0)"><Icon name="arrow-down-to-line" :size="16" /></button>
      </div>
    </div>
    <!-- the step: a dial -->
    <Rotary :value="stepI" :options="STEPS.map((v, k) => ({ id: k, label: v < 1 ? `${Math.round(v * 100)} cm` : `${v} m` }))" label="Step" :arc="240" :size="50" @change="(k) => (stepI = k)" />

    <div v-if="!noTurn" class="turnrow">
      <button class="k wide" title="Turn left (anticlockwise from above): hold to go on" aria-label="Turn anticlockwise" @pointerdown="hold($event, 'turn', 1, 0)" @keydown="key($event, 'turn', 1, 0)"><Icon name="rotate-ccw" :size="15" /></button>
      <span class="seg" role="group" aria-label="Turn step">
        <button v-for="t in TURNS" :key="t" :class="{ on: turnStep === t }" :aria-pressed="turnStep === t" @click="turnStep = t">{{ t }}°</button>
      </span>
      <button class="k wide" title="Turn right (clockwise from above): hold to go on" aria-label="Turn clockwise" @pointerdown="hold($event, 'turn', -1, 0)" @keydown="key($event, 'turn', -1, 0)"><Icon name="rotate-cw" :size="15" /></button>
    </div>
  </div>
</template>

<style scoped>
.nudge { display: grid; gap: 10px; padding: 4px 12px 8px; }
.screen { position: relative; aspect-ratio: 300 / 150; border-radius: 12px; background: #000; box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #18181A, 0 1px 0 4px rgba(255,255,255,.05); overflow: hidden; }
:root:not([data-theme="dark"]) .screen { box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #E6DCC8; }
.screen > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.it { transition: transform .18s ease-out; }
.flash { animation: flash .7s ease-out forwards; }
@keyframes flash { 0% { opacity: 1; } 60% { opacity: .9; } 100% { opacity: 0; } }
.ax { font: 8px var(--mono); }
.ro { position: absolute; top: 7px; font: 500 9px var(--mono); letter-spacing: .06em; pointer-events: none; }
.ro.tl { left: 10px; color: #FF7A45; }
.ro.tr { right: 10px; color: #8A8A90; }
.nums { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.nums.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.nums label { display: grid; gap: 2px; }
.nums b { font-size: 9.5px; font-weight: 700; color: var(--ink-3); text-align: center; }
.nums b.cx { color: var(--x); } .nums b.cz { color: var(--z); } .nums b.cy { color: var(--y); }
.nums input { text-align: center; padding: 2px 4px; }
.pad { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.cross { display: grid; grid-template-columns: repeat(3, 36px); grid-template-rows: repeat(3, 34px); gap: 4px; }
.col { display: grid; gap: 4px; }
.col .k { width: 36px; height: 34px; }
.k { display: grid; place-items: center; padding: 0; border: 0; border-radius: 8px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; touch-action: none; user-select: none; }
.k:active { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.k:focus-visible, .dial:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
.mid { display: grid; place-items: center; border-radius: 8px; background: #040506; color: #6E6E73; font: 600 9px var(--mono); }
.stepdial { display: grid; justify-items: center; gap: 5px; }
.dial { position: relative; width: 50px; height: 50px; padding: 0; border: 0; border-radius: 50%; background: none; cursor: ns-resize; touch-action: none; }
.ribs { position: absolute; inset: 0; border-radius: 50%; background: repeating-conic-gradient(#43474C 0 6deg, #24272A 6deg 12deg); box-shadow: 0 4px 8px rgba(0,0,0,.55), inset 0 0 0 1px #111; transition: transform .12s; }
.top { position: absolute; inset: 10px; border-radius: 50%; background: radial-gradient(circle at 40% 32%, #4E5358, #2C3034 70%); box-shadow: inset 0 1px 0 rgba(255,255,255,.18); }
:root:not([data-theme="dark"]) .ribs { background: repeating-conic-gradient(#FFFFFF 0 6deg, #DCCFB6 6deg 12deg); box-shadow: 0 2px 4px rgba(31,36,51,.2), inset 0 0 0 1px #CDBE9F; }
:root:not([data-theme="dark"]) .top { background: radial-gradient(circle at 40% 32%, #FFFFFF, #EFE7D8 70%); box-shadow: inset 0 0 0 1px #DCCFB6; }
.mini { padding: 3px 7px; border-radius: 5px; background: #040506; box-shadow: inset 0 2px 4px rgba(0,0,0,.9); font: 600 10.5px var(--mono); color: #FFD23F; white-space: nowrap; }
.turnrow { display: flex; align-items: center; gap: 6px; }
.k.wide { flex: 1; height: 32px; }
.seg { display: flex; gap: 3px; padding: 3px; border-radius: 9px; background: var(--groove); box-shadow: var(--groove-shadow); }
.seg button { height: 26px; padding: 0 7px; border: 0; border-radius: 6px; background: none; color: var(--ink-2); font: 600 10.5px var(--mono); cursor: pointer; }
.seg button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
</style>
