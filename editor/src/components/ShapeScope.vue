<script setup>
// The size and turn screen (under Nudge, for a part or a group): its box in perspective, the three edges from its near
// corner in the axes' colours (x red, y green up, z blue) with a handle at each end: drag one to make it longer or
// shorter that way (Shift: all of it together, as it is). Beside it three dials, its turn round x, y and z: drag round
// one (15° steps, Shift: a degree). Under the screen the exact numbers, to type. One drag, one undo step.
// size: [x, y, z] (metres, or × for a group's scale: unit "×"), or null (a light, a character: no size); rot: degrees.
// "change": { size, rot }.
import { ref, computed, watch } from "vue";
import { sender, drag } from "../controls.js";

const props = defineProps({
  size: { type: Array, default: null }, rot: { type: Array, default: () => [0, 0, 0] },
  unit: { type: String, default: "m" }, min: { type: Number, default: 0.005 },
});
const emit = defineEmits(["change"]);
const sz = ref(props.size ? [...props.size] : null), rt = ref([...props.rot]);
let dragging = false;
watch(() => [props.size, props.rot], () => { if (dragging) return; sz.value = props.size ? [...props.size] : null; rt.value = [...props.rot]; }, { deep: true });
const r3 = (v) => Math.round(v * 1000) / 1000;
const wrap = (d) => { const a = ((Math.round(d) % 360) + 540) % 360 - 180; return a === -180 ? 180 : a; };
const { send, later } = sender(emit, () => ({ size: sz.value ? sz.value.map(r3) : null, rot: rt.value.map(wrap) }));

// ── the box ── (screen 300 × 170: the box on the left two thirds)
const AX = [[0.866, -0.5], [0, -1], [-0.866, -0.5]];   // (x, y, z on the screen from its near bottom corner: x right-up, y up, z left-up)
const COL = ["#F06352", "#7FB34A", "#5B8FD6"];
const O = [104, 156];   // (its near bottom corner, the lowest point)
const scale = computed(() => (sz.value ? 62 / Math.max(...sz.value, 0.001) : 1));
const P = (v) => [O[0] + (v[0] * AX[0][0] + v[2] * AX[2][0]) * scale.value, O[1] + (v[0] * AX[0][1] + v[1] * AX[1][1] + v[2] * AX[2][1]) * scale.value];
const box = computed(() => {
  if (!sz.value) return null;
  const [w, h, d] = sz.value, c = (x, y, z) => P([x * w, y * h, z * d]);
  const E = [[[0, 0, 0], [1, 0, 0]], [[0, 0, 0], [0, 1, 0]], [[0, 0, 0], [0, 0, 1]], [[1, 0, 0], [1, 1, 0]], [[1, 0, 0], [1, 0, 1]], [[0, 1, 0], [1, 1, 0]], [[0, 1, 0], [0, 1, 1]], [[0, 0, 1], [1, 0, 1]], [[0, 0, 1], [0, 1, 1]], [[1, 1, 0], [1, 1, 1]], [[1, 0, 1], [1, 1, 1]], [[0, 1, 1], [1, 1, 1]]];
  const edges = E.slice(3).map(([a, b]) => { const [x0, y0] = c(...a), [x1, y1] = c(...b); return `M${x0.toFixed(1)} ${y0.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)}`; }).join(" ");
  // (the handles: at least 16 px from the corner, so a thin side can still be grabbed)
  const far = (k) => { const v = [0, 0, 0]; v[k] = Math.max(sz.value[k], 16 / scale.value); return P(v); };
  const ends = [far(0), far(1), far(2)];
  return { edges, ends, o: c(0, 0, 0) };
});
const fmt = (v) => (props.unit === "×" ? `×${r3(v)}` : `${r3(v)} m`);
const svg = ref(null);
const toSvg = (e) => { const r = svg.value.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 300, ((e.clientY - r.top) / r.height) * 170]; };
function grab(k, e) {
  const p0 = toSvg(e), s0 = [...sz.value], s = scale.value;
  const move = (ev) => {
    const p = toSvg(ev), along = ((p[0] - p0[0]) * AX[k][0] + (p[1] - p0[1]) * AX[k][1]) / s;
    if (ev.shiftKey) { const f = Math.max(props.min / s0[k], (s0[k] + along) / s0[k]); sz.value = s0.map((v) => Math.max(props.min, v * f)); }
    else { const n = [...s0]; n[k] = Math.max(props.min, s0[k] + along); sz.value = n; }
    later();
  };
  if (drag(e, move, () => { send(); dragging = false; })) dragging = true;
}

// ── the dials ── (on the right: x, y, z top to bottom)
const DIALS = [{ k: 0, cy: 34 }, { k: 1, cy: 85 }, { k: 2, cy: 136 }];
const DX = 252, DR = 19;
// a point on a dial: a degrees clockwise from its top, r from its middle
const tip = (a, cy, r) => [DX + Math.sin((a * Math.PI) / 180) * r, cy - Math.cos((a * Math.PI) / 180) * r];
const arc = (a, cy) => { const [x, y] = tip(a, cy, DR); return `M${DX} ${cy - DR} A${DR} ${DR} 0 0 ${a > 0 ? 1 : 0} ${x.toFixed(2)} ${y.toFixed(2)}`; };
function turn(k, cy, e) {
  const at = (ev) => { const [x, y] = toSvg(ev); return (Math.atan2(x - DX, cy - y) * 180) / Math.PI; };   // (clockwise from the top)
  const set = (ev) => { const a = at(ev), st = ev.shiftKey ? 1 : 15, v = wrap(Math.round(a / st) * st); if (v !== rt.value[k]) { const n = [...rt.value]; n[k] = v; rt.value = n; later(); } };
  if (drag(e, set, () => { send(); dragging = false; })) { dragging = true; set(e); }
}
function typed(which, k, e) {
  const v = Number(e.target.value);
  if (!Number.isFinite(v)) return;
  if (which === "size") { const n = [...sz.value]; n[k] = Math.max(props.min, v); sz.value = n; } else { const n = [...rt.value]; n[k] = wrap(v); rt.value = n; }
  send();
}
</script>

<template>
  <div class="shapescope">
    <div class="screen">
      <svg ref="svg" viewBox="0 0 300 170" role="img" :aria-label="`${sz ? `size ${sz.map(fmt).join(' by ')}, ` : ''}turned ${rt.join(', ')} degrees round x, y, z`">
        <template v-if="box">
          <path :d="box.edges" fill="none" stroke="#4A4A4F" stroke-width="1" />
          <g v-for="k in [0, 1, 2]" :key="`e${k}`">
            <line :x1="box.o[0]" :y1="box.o[1]" :x2="box.ends[k][0]" :y2="box.ends[k][1]" :stroke="COL[k]" stroke-width="2.2" />
            <circle :cx="box.ends[k][0]" :cy="box.ends[k][1]" r="6" :fill="COL[k]" class="handle" @pointerdown="grab(k, $event)" />
            <text :x="box.ends[k][0] + (k === 2 ? -10 : 10)" :y="box.ends[k][1] + (k === 1 ? 3 : 12)" class="lbl" :fill="COL[k]" :text-anchor="k === 2 ? 'end' : 'start'">{{ fmt(sz[k]) }}</text>
          </g>
        </template>
        <text v-else x="104" y="90" class="none" text-anchor="middle">no size</text>
        <line x1="208" y1="10" x2="208" y2="160" stroke="#1E1E21" />
        <g v-for="d in DIALS" :key="`d${d.k}`" class="dial" @pointerdown="turn(d.k, d.cy, $event)">
          <circle :cx="DX" :cy="d.cy" :r="DR + 4" fill="transparent" />
          <circle :cx="DX" :cy="d.cy" :r="DR" fill="none" stroke="#2A2A2D" stroke-width="3" />
          <path v-if="rt[d.k]" :d="arc(rt[d.k], d.cy)" fill="none" :stroke="COL[d.k]" stroke-width="3" stroke-linecap="round" />
          <line :x1="DX" :y1="d.cy" :x2="tip(rt[d.k], d.cy, DR - 5)[0]" :y2="tip(rt[d.k], d.cy, DR - 5)[1]" :stroke="COL[d.k]" stroke-width="2" stroke-linecap="round" />
          <circle :cx="DX" :cy="d.cy" r="2.5" :fill="COL[d.k]" />
          <text :x="DX - DR - 10" :y="d.cy + 3" class="ax" :fill="COL[d.k]" text-anchor="end">{{ "xyz"[d.k] }}</text>
          <text :x="DX + DR + 6" :y="d.cy + 3" class="deg">{{ rt[d.k] }}°</text>
        </g>
      </svg>
      <span class="ro">{{ unit === "×" ? "SCALE" : "SIZE" }} · TURN</span>
    </div>
    <div class="nums">
      <template v-if="sz">
        <span class="h">{{ unit === "×" ? "scale" : "size" }}</span>
        <input v-for="k in 3" :key="`s${k}`" type="number" :step="unit === '×' ? 0.1 : 0.05" :min="min" :value="r3(sz[k - 1])" :aria-label="`${unit === '×' ? 'scale' : 'size'} ${'xyz'[k - 1]}`" @change="typed('size', k - 1, $event)">
      </template>
      <span class="h">turn °</span>
      <input v-for="k in 3" :key="`r${k}`" type="number" step="15" :value="rt[k - 1]" :aria-label="`turn round ${'xyz'[k - 1]}, degrees`" @change="typed('rot', k - 1, $event)">
    </div>
  </div>
</template>

<style scoped>
.shapescope { display: grid; gap: 8px; padding: 4px 12px 8px; }
.screen { position: relative; aspect-ratio: 300 / 170; border-radius: 12px; background: #000; box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #18181A, 0 1px 0 4px rgba(255,255,255,.05); overflow: hidden; user-select: none; touch-action: none; }
:root:not([data-theme="dark"]) .screen { box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #E6DCC8; }
.screen > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.handle { cursor: grab; stroke: #000; stroke-width: 1.5; }
.handle:hover { stroke: #FFFFFF; }
.dial { cursor: grab; }
.lbl { font: 600 9px var(--mono); }
.ax { font: 700 9px var(--mono); }
.deg { font: 500 9px var(--mono); fill: #BDBDC2; }
.none { font: 9px var(--mono); fill: #6E6E73; }
.ro { position: absolute; left: 10px; top: 7px; font: 500 9px var(--mono); letter-spacing: .06em; color: #8A8A90; pointer-events: none; }
.nums { display: grid; grid-template-columns: 44px repeat(3, minmax(0, 1fr)); gap: 5px; align-items: center; }
.nums .h { font-size: 10.5px; font-weight: 600; color: var(--ink-3); }
.nums input { text-align: center; padding: 2px 4px; }
</style>
