<script setup>
// A light's screen (the picked light, StageProps.vue): the light drawn as its kind works, lines on black in its colour.
//   A bulb (point): from above, its glow and the ring it reaches to (drag the ring: its reach).
//   A spot: from the side, its cone and the soft edge inside it, and how far it reaches (drag the cone's edge: how
//   wide; its tip: how far).
//   A panel (area): facing you, its rectangle in metres, its light coming out (drag the corner: its size).
//   A bounce (probe): the room it lights as a box, a probe every metre or so.
// The screen says its kind, power, colour and whether it casts shadows. Under it: its kind (keys), its power (a ring
// knob in its colour), its colour, shadows (a key), and its kind's own (a spot's cone and edge, a reach, a room).
// "change": (patch, what) for A.setLight. One drag, one undo step.
import { ref, computed, watch } from "vue";
import { sender, drag } from "catuix";
import { LIGHT_TYPES, LIGHT_DEFAULTS, lightType } from "@engine/index.js";
import { RingKnob } from "catuix";
import KeyDot from "./KeyDot.vue";
import { state, tlOf } from "../store.js";
import { keyThing } from "../actions.js";
import { MOODS, kelvinHex } from "catuix";

const props = defineProps({ light: { type: Object, required: true } });
const emit = defineEmits(["change", "bake"]);
const kind = computed(() => lightType(props.light));
const D = computed(() => LIGHT_DEFAULTS[kind.value.id] || LIGHT_DEFAULTS.point);
const color = computed(() => props.light.color || D.value.color || "#FFE2B0");
const power = computed(() => Number(props.light.power ?? D.value.power));
// what's dragged on the screen, shown at once (sent now and then)
const live = ref({});
let dragging = false;
watch(() => props.light, () => { if (!dragging) live.value = {}; }, { deep: true });
const v = (k, d) => Number(live.value[k] ?? props.light[k] ?? D.value[k] ?? d);
const reach = computed(() => v("reach", 6)), angle = computed(() => v("angle", 35)), soft = computed(() => v("soft", 0.3));
const width = computed(() => v("width", 1)), height = computed(() => v("height", 1));
const size = computed(() => props.light.size || D.value.size || [4, 2.6, 4]);
let pending = null;
const { send, later } = sender((_, p) => p && emit("change", p.patch, p.what), () => pending);
const out = (patch, what) => { live.value = { ...live.value, ...patch }; pending = { patch, what }; later(); };
const r2 = (x) => Math.round(x * 100) / 100;
const svg = ref(null);
const toSvg = (e) => { const r = svg.value.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 300, ((e.clientY - r.top) / r.height) * 170]; };
// the scale, fixed while dragging (so the handle stays under the mouse)
const fixed = ref(null);
const grab = (e, set, scale) => { fixed.value = scale; if (drag(e, set, () => { send(); dragging = false; fixed.value = null; })) dragging = true; };

// ── a bulb: from above ── (its middle at 150, 92; its reach on a ring)
const BC = [150, 92];
const bulbS = computed(() => fixed.value ?? 62 / Math.max(reach.value, 2));
const ringR = computed(() => reach.value * bulbS.value);
const grabRing = (e) => grab(e, (ev) => { const [x, y] = toSvg(ev); const r = Math.hypot(x - BC[0], y - BC[1]) / bulbS.value; out({ reach: Math.min(20, Math.max(0.5, Math.round(r * 2) / 2)) }, "how far it reaches"); }, bulbS.value);
const glow = computed(() => Math.min(0.55, 0.12 + power.value / 40));

// ── a spot: from the side ── (from 150, 34 down)
const SA = [150, 34];
const spotS = computed(() => fixed.value ?? 112 / Math.max(reach.value, 2));
const tipAt = (deg, len) => [SA[0] + Math.sin((deg * Math.PI) / 180) * len, SA[1] + Math.cos((deg * Math.PI) / 180) * len];
const spot = computed(() => {
  const L = reach.value * spotS.value, a = angle.value / 2, ai = a * (1 - soft.value);
  const o1 = tipAt(-a, L), o2 = tipAt(a, L), i1 = tipAt(-ai, L), i2 = tipAt(ai, L);
  return { L, outer: `M${SA[0]} ${SA[1]} L${o1[0]} ${o1[1]} A${L} ${L} 0 0 0 ${o2[0]} ${o2[1]} Z`, inner: `M${i1[0]} ${i1[1]} L${SA[0]} ${SA[1]} L${i2[0]} ${i2[1]}`, edge: o2, tip: [SA[0], SA[1] + L] };
});
const grabEdge = (e) => grab(e, (ev) => { const [x, y] = toSvg(ev); const a = (Math.atan2(Math.abs(x - SA[0]), Math.max(1, y - SA[1])) * 360) / Math.PI; out({ angle: Math.min(85, Math.max(5, Math.round(a))) }, "how wide it shines"); }, spotS.value);
const grabTip = (e) => grab(e, (ev) => { const [x, y] = toSvg(ev); const r = Math.hypot(x - SA[0], y - SA[1]) / spotS.value; out({ reach: Math.min(20, Math.max(0.5, Math.round(r * 2) / 2)) }, "how far it reaches"); }, spotS.value);

// ── a panel: facing you ── (its middle at 150, 88)
const PC = [150, 88];
const panelS = computed(() => fixed.value ?? Math.min(150 / Math.max(width.value, 0.5), 90 / Math.max(height.value, 0.5)));
const panel = computed(() => { const w = width.value * panelS.value, h = height.value * panelS.value; return { x: PC[0] - w / 2, y: PC[1] - h / 2, w, h }; });
const grabCorner = (e) => grab(e, (ev) => { const [x, y] = toSvg(ev); const s = panelS.value; out({ width: Math.min(8, Math.max(0.1, r2((2 * Math.abs(x - PC[0])) / s))), height: Math.min(8, Math.max(0.1, r2((2 * Math.abs(y - PC[1])) / s))) }, "the panel's size"); }, panelS.value);

// ── a bounce: the room, a box ── (as ShapeScope's: from its near bottom corner up)
const AX = [[0.866, -0.5], [0, -1], [-0.866, -0.5]];
const room = computed(() => {
  const [w, h, d] = size.value, s = 60 / Math.max(w, h, d), O = [150, 150];
  const P = (x, y, z) => [O[0] + (x * AX[0][0] + z * AX[2][0]) * s, O[1] + (x * AX[0][1] + y * AX[1][1] + z * AX[2][1]) * s];
  const E = [[[0, 0, 0], [w, 0, 0]], [[0, 0, 0], [0, 0, d]], [[w, 0, 0], [w, 0, d]], [[0, 0, d], [w, 0, d]], [[0, h, 0], [w, h, 0]], [[0, h, 0], [0, h, d]], [[w, h, 0], [w, h, d]], [[0, h, d], [w, h, d]], [[0, 0, 0], [0, h, 0]], [[w, 0, 0], [w, h, 0]], [[0, 0, d], [0, h, d]], [[w, 0, d], [w, h, d]]];
  const edges = E.map(([a, b]) => { const p = P(...a), q = P(...b); return `M${p[0].toFixed(1)} ${p[1].toFixed(1)} L${q[0].toFixed(1)} ${q[1].toFixed(1)}`; }).join(" ");
  const dots = [];
  for (let x = 0.5; x < w; x += 1) for (let z = 0.5; z < d; z += 1) for (let y = 0.5; y < h; y += 1) dots.push(P(x, y, z));
  return { edges, dots };
});

// its mood: the colour temperature its colour is (one of MOODS', else none)
const mood = computed(() => MOODS.find((m) => kelvinHex(m.k) === color.value.toUpperCase())?.id ?? null);
const setMood = (id) => { const m = MOODS.find((x) => x.id === id); emit("change", { color: kelvinHex(m.k) }, `its mood: ${m.label.toLowerCase()} (${m.k} K)`); };
// its shadows: a point light's and a spot's on unless it says not (shadow: false), an area light's only if it says so
const shadows = computed(() => (kind.value.id === "area" ? !!props.light.shadow : kind.value.id !== "probe" && props.light.shadow !== false));
const toggleShadows = () => {
  const on = !shadows.value, area = kind.value.id === "area";
  emit("change", { shadow: area ? on || undefined : on ? undefined : false }, on ? "shadows" : "no shadows: its light goes through walls");
};
const knob = computed(() => (kind.value.id === "spot" ? 58 : 76));   // (a spot's three knobs side by side: smaller)
const readout = computed(() => {
  const k = kind.value.id, p = `POWER ${r2(power.value)}`;
  if (k === "point") return `${p} · REACH ${reach.value} M`;
  if (k === "spot") return `${p} · ${angle.value}° · REACH ${reach.value} M`;
  if (k === "area") return `${p} · ${width.value} × ${height.value} M`;
  return `${p} · ROOM ${size.value.join(" × ")} M`;
});
const setSize = (k, e) => { const x = Number(e.target.value); if (!(x > 0)) return; const q = [...size.value]; q[k] = r2(x); emit("change", { size: q }, "the room it lights"); };
</script>

<template>
  <div class="lightscope" :style="{ '--lc': color }">
    <div class="screen">
      <svg ref="svg" viewBox="0 0 300 170" role="img" :aria-label="`${kind.label}: ${readout.toLowerCase()}`">
        <!-- a bulb -->
        <template v-if="kind.id === 'point'">
          <defs><radialGradient id="ls-glow"><stop offset="0" :stop-color="color" :stop-opacity="glow" /><stop offset="1" :stop-color="color" stop-opacity="0" /></radialGradient></defs>
          <circle :cx="BC[0]" :cy="BC[1]" :r="ringR" fill="url(#ls-glow)" />
          <circle v-for="k in 3" :key="k" :cx="BC[0]" :cy="BC[1]" :r="(ringR * k) / 4" fill="none" :stroke="color" stroke-width=".6" stroke-dasharray="2 4" opacity=".5" />
          <circle :cx="BC[0]" :cy="BC[1]" :r="ringR" fill="none" :stroke="color" stroke-width="1.4" />
          <circle :cx="BC[0]" :cy="BC[1]" r="5" :fill="color" />
          <g class="h" @pointerdown="grabRing"><circle :cx="BC[0] + ringR" :cy="BC[1]" r="12" fill="transparent" /><circle :cx="BC[0] + ringR" :cy="BC[1]" r="5" :fill="color" stroke="#000" stroke-width="1.5" /></g>
          <text :x="BC[0] + ringR + 9" :y="BC[1] + 16" class="t" :fill="color">{{ reach }} m</text>
          <text x="290" y="162" class="t end" fill="#6E6E73">FROM ABOVE</text>
        </template>
        <!-- a spot -->
        <template v-else-if="kind.id === 'spot'">
          <line x1="20" :y1="Math.min(160, SA[1] + spot.L)" x2="280" :y2="Math.min(160, SA[1] + spot.L)" stroke="#2A2A2D" stroke-dasharray="4 4" />
          <path :d="spot.outer" :fill="color" fill-opacity=".1" :stroke="color" stroke-width="1.2" />
          <path :d="spot.inner" fill="none" :stroke="color" stroke-width=".8" stroke-dasharray="3 3" opacity=".8" />
          <rect :x="SA[0] - 8" :y="SA[1] - 10" width="16" height="10" rx="2" fill="#000" :stroke="color" stroke-width="1.4" />
          <g class="h" @pointerdown="grabEdge"><circle :cx="spot.edge[0]" :cy="spot.edge[1]" r="12" fill="transparent" /><circle :cx="spot.edge[0]" :cy="spot.edge[1]" r="5" :fill="color" stroke="#000" stroke-width="1.5" /></g>
          <g class="h" @pointerdown="grabTip"><circle :cx="spot.tip[0]" :cy="spot.tip[1]" r="12" fill="transparent" /><rect :x="spot.tip[0] - 4" :y="spot.tip[1] - 4" width="8" height="8" :fill="color" stroke="#000" stroke-width="1.5" /></g>
          <text :x="spot.edge[0] + 9" :y="spot.edge[1] - 4" class="t" :fill="color">{{ angle }}°</text>
          <text :x="spot.tip[0] + 8" :y="spot.tip[1] + 14" class="t" :fill="color">{{ reach }} m</text>
          <text x="290" y="162" class="t end" fill="#6E6E73">FROM THE SIDE</text>
        </template>
        <!-- a panel -->
        <template v-else-if="kind.id === 'area'">
          <g :stroke="color" stroke-width=".7" opacity=".45"><line v-for="k in 5" :key="k" :x1="panel.x + (panel.w * k) / 6" :y1="panel.y + panel.h + 4" :x2="panel.x + (panel.w * k) / 6 + (k - 3) * 6" :y2="panel.y + panel.h + 18" /></g>
          <rect :x="panel.x" :y="panel.y" :width="panel.w" :height="panel.h" rx="2" :fill="color" :fill-opacity="glow" :stroke="color" stroke-width="1.6" />
          <g class="h" @pointerdown="grabCorner"><circle :cx="panel.x + panel.w" :cy="panel.y + panel.h" r="12" fill="transparent" /><rect :x="panel.x + panel.w - 5" :y="panel.y + panel.h - 5" width="10" height="10" :fill="color" stroke="#000" stroke-width="1.5" /></g>
          <text :x="PC[0]" :y="panel.y - 6" class="t mid" :fill="color">{{ width }} m</text>
          <text :x="panel.x - 6" :y="PC[1] + 3" class="t end" :fill="color">{{ height }} m</text>
          <text x="290" y="162" class="t end" fill="#6E6E73">FACING YOU</text>
        </template>
        <!-- a bounce -->
        <template v-else>
          <path :d="room.edges" fill="none" stroke="#ECECEE" stroke-width="1" opacity=".7" />
          <circle v-for="(p, k) in room.dots.slice(0, 200)" :key="k" :cx="p[0]" :cy="p[1]" r="1.4" fill="#5ED4E8" />
          <text x="290" y="162" class="t end" fill="#6E6E73">THE ROOM · {{ room.dots.length }} PROBES</text>
        </template>
      </svg>
      <span class="ro tl"><Icon :name="kind.icon" :size="10" /> {{ kind.label.toUpperCase() }} · {{ readout }}</span>
      <span class="ro bl"><template v-if="kind.id !== 'probe'"><span class="chip" />{{ color }}</template><b v-if="shadows" class="sh"><Icon name="contrast" :size="10" /> SHADOWS</b></span>
    </div>

    <!-- its kind -->
    <Rotary :value="kind.id" :options="LIGHT_TYPES.map((t) => ({ id: t.id, label: t.label, icon: t.icon, tip: `${t.label}: ${t.note}` }))" label="Kind of light" :arc="200" :size="58" @change="(id) => emit('change', { type: id }, `a ${LIGHT_TYPES.find((t) => t.id === id).label.toLowerCase()}`)" />

    <!-- its power, colour, shadows; a spot's cone and edge -->
    <div class="knobs">
      <RingKnob :size="knob" :value="power" :min="0" :max="kind.id === 'probe' ? 4 : 30" :step="kind.id === 'probe' ? 0.05 : 0.5" :color="color" label="power" @change="(x) => emit('change', { power: x }, 'its power')" />
      <KeyDot v-if="tlOf() && light.name" class="pkey" :target="light.name" prop="power" tip="A key of its power at the playhead" @key="keyThing(light.name, { power }, state.tl.t)" />
      <template v-if="kind.id === 'spot'">
        <RingKnob :size="knob" :value="angle" :min="5" :max="85" :step="1" :color="color" label="cone °" @change="(x) => emit('change', { angle: x }, 'how wide it shines')" />
        <RingKnob :size="knob" :value="soft" :min="0" :max="1" :step="0.05" :color="color" label="edge" @change="(x) => emit('change', { soft: x }, 'its soft edge')" />
      </template>
      <div v-if="kind.id !== 'probe'" class="side">
        <label class="sw" title="Its colour"><input type="color" :value="color" aria-label="Its colour" @change="emit('change', { color: $event.target.value.toUpperCase() }, 'its colour')"></label>
        <button class="key" :class="{ on: shadows }" :aria-pressed="shadows" :title="kind.id === 'area' ? 'It casts soft shadows (a soft spot on the panel carries part of its light; costs a little)' : 'It casts shadows: walls and floors stop its light (the 4 strongest point lights and spots do; off: it shines through them)'" @click="toggleShadows"><Icon name="contrast" :size="14" /></button>
      </div>
    </div>

    <template v-if="kind.id !== 'probe'">
      <div class="moodrow"><span class="ml">Mood</span><Help tip="Its colour as a light's warmth: a candle (1900 K) … daylight (5500 K) … a cool blue (7500 K)." :size="13" /></div>
      <Rotary :value="mood" :options="MOODS.map((m) => ({ id: m.id, label: m.label, icon: m.icon, tip: `${m.label}: ${m.k} K` }))" label="Mood" :arc="200" :size="54" @change="setMood" />
    </template>
    <Fader v-if="kind.id === 'point' || kind.id === 'spot'" :value="reach" :min="0.5" :max="20" :step="0.5" unit="m" :color="color" label="Reach" @change="(x) => emit('change', { reach: x }, 'how far it reaches')" />
    <div v-if="kind.id === 'area'" class="nums n2">
      <span class="hh">size</span>
      <input type="number" step="0.05" min="0.1" :value="width" aria-label="Width, m" @change="emit('change', { width: Number($event.target.value) || 1 }, 'the panel\'s width')">
      <input type="number" step="0.05" min="0.1" :value="height" aria-label="Height, m" @change="emit('change', { height: Number($event.target.value) || 1 }, 'the panel\'s height')">
    </div>
    <div v-if="kind.id === 'probe'" class="nums">
      <span class="hh">room</span>
      <input v-for="k in 3" :key="k" type="number" step="0.1" min="0.2" :value="size[k - 1]" :aria-label="`The room's ${['width', 'height', 'depth'][k - 1]}`" @change="setSize(k - 1, $event)">
      <span />
      <button class="key bake" title="Bake it again: the room as it is now" @click="emit('bake')"><Icon name="refresh-cw" :size="13" /> Bake again</button>
    </div>
  </div>
</template>

<style scoped>
.lightscope { display: grid; gap: 10px; padding: 4px 12px 8px; }
.screen { position: relative; aspect-ratio: 300 / 170; border-radius: 12px; background: #000; box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #18181A, 0 1px 0 4px rgba(255,255,255,.05); overflow: hidden; user-select: none; touch-action: none; }
:root:not([data-theme="dark"]) .screen { box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #E6DCC8; }
.screen > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.h { cursor: grab; }
.t { font: 500 8px var(--mono); }
.t.end { text-anchor: end; } .t.mid { text-anchor: middle; }
.ro { position: absolute; left: 10px; display: flex; align-items: center; gap: 5px; font: 500 9px var(--mono); letter-spacing: .05em; pointer-events: none; }
.ro.tl { top: 7px; color: var(--lc); }
.ro.bl { bottom: 6px; color: #8A8A90; }
.chip { width: 8px; height: 8px; border-radius: 2px; background: var(--lc); }
.sh { display: inline-flex; align-items: center; gap: 3px; margin-left: 6px; color: #ECECEE; font-weight: 600; }
.kinds { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.kinds button, .key { display: inline-flex; align-items: center; justify-content: center; gap: 4px; border: 0; border-radius: 8px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.kinds button { flex-direction: column; gap: 3px; padding: 6px 0; }
.kinds button.on, .key.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.moodrow { display: flex; align-items: center; gap: 6px; margin-bottom: -8px; }
.ml { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-2); }
.knobs { display: flex; align-items: flex-start; justify-content: space-around; gap: 6px; min-width: 0; }
.side { display: grid; gap: 8px; justify-items: center; }
.sw input { width: 36px; height: 36px; border-radius: 50%; padding: 4px; }
.key { width: 36px; height: 30px; padding: 0; }
.nums { display: grid; grid-template-columns: 40px repeat(3, minmax(0, 1fr)); gap: 5px; align-items: center; }
.nums.n2 { grid-template-columns: 40px repeat(2, minmax(0, 1fr)); }
.nums .hh { font-size: 10.5px; font-weight: 600; color: var(--ink-3); }
.nums input { text-align: center; padding: 2px 4px; }
.key.bake { grid-column: 2 / -1; width: auto; padding: 0 10px; }
.pkey { align-self: flex-start; margin-left: -6px; }   /* (its power's key, by its knob) */
</style>
