<script setup>
// The sky scope: the screen on top of the Sun & sky key (SkyPanel.vue), the scene's sky seen from the side as lines on black
// (the HUD mockups' "One screen for the sky"). Across: the hours of a day (0 … 24), up: how high. The sun's path that
// day at the scene's place (lower, the further north), the sun on it; the moon's at night; the sky's colours on the
// left edge, its clouds and haze; the fog from the eye along the ground (where it starts, where it hides all); stars
// and fireflies; which way north is (the compass). The keys under it pick a focus: its lines light up, the rest dim,
// and the panel under it shows its controls. On the Sun focus, drag along the screen (or click) for the hour.
import { computed, ref } from "vue";
import { state, batch } from "../store.js";
import * as A from "../actions.js";
import { lightingOf } from "@engine/scene/lighting.js";
import { lookOf } from "@engine/scene/look.js";
import { lightAt, hourOf, elevation, clock, FIRST_HOUR, LAST_HOUR } from "../sunlight.js";
import { drag } from "../controls.js";

const props = defineProps({ focus: { type: String, default: "sun" } });
const emit = defineEmits(["focus"]);
const FOCUSES = [{ id: "sun", label: "Sun", icon: "sun" }, { id: "sky", label: "Sky", icon: "cloud" }, { id: "fog", label: "Fog", icon: "cloud-fog" }, { id: "night", label: "Night", icon: "moon-star" }];
// the screen's own colours: one per thing, on black in both themes (an instrument)
const INK = { sun: "#FFD23F", sky: "#ECECEE", haze: "#F08A2C", fog: "#2BE38B", moon: "#9DB4FF", stars: "#B98CFF", flies: "#FF5C85" };

const L = computed(() => (state.version, lightingOf(state.scene)));
const look = computed(() => (state.version, lookOf(state.scene)));
const place = computed(() => L.value.place);
const hour = computed(() => hourOf(L.value.sun.at, L.value.sun.look, L.value.sun.color, place.value));

// the screen: 300 × 170; the horizon at 104
const W = 300, H = 170, HZ = 104;
const X = (h) => 14 + (h / 24) * (W - 28);
const els = computed(() => Array.from({ length: 97 }, (_, i) => elevation(i / 4, place.value)));
const top = computed(() => Math.max(0.35, ...els.value));
const Y = (el) => HZ - (el / top.value) * 80;
const line = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
const sunPath = computed(() => line(els.value.map((el, i) => [X(i / 4), Y(el)])));
const moonPath = computed(() => line(els.value.map((el, i) => [X(i / 4), Y(Math.max(0, -el) * 0.8)])));
const now = computed(() => {
  const el = elevation(hour.value, place.value), night = el < -0.03;
  return { x: X(hour.value), y: night ? Y(-el * 0.8) : Y(el), night, el };
});
const ticks = [0, 6, 12, 18, 24];

// the sky: its colours on the left edge
const skyCols = computed(() => {
  const s = look.value.sky;
  if (!s) return ["#2A2A2D", "#2A2A2D", "#2A2A2D"];
  if (s.kind === "color") return [s.color, s.color, s.color];
  if (s.kind === "painted") return [s.top, s.horizon, s.ground];
  return ["#5B8FD6", "#DCEBF2", "#6B5D4E"];   // (physical: three's Sky, blue to pale)
});
const clouds = computed(() => look.value.sky?.clouds || 0);
const haze = computed(() => (look.value.sky?.kind === "physical" ? look.value.sky.haze || 0 : 0));

// fog: from the eye (left) along the ground, metres across
const GY = 154, FX = 26;
const fog = computed(() => {
  const f = look.value.fog;
  if (!f) return null;
  const D = f.far !== undefined ? Math.max(100, Math.ceil((f.far * 1.25) / 50) * 50) : 200;
  const dx = (d) => FX + (d / D) * (W - FX - 8);
  if (f.density === undefined) return { far: true, near: f.near, farM: f.far, xn: dx(f.near), xf: dx(f.far), D, path: `M${dx(f.near)} ${GY} L${dx(f.far)} ${GY - 20} L${W - 8} ${GY - 20} L${W - 8} ${GY} Z` };
  const pts = Array.from({ length: 41 }, (_, i) => { const d = (i / 40) * D; return [dx(d), GY - 20 * (1 - Math.exp(-((f.density * d) ** 2)))]; });
  return { far: false, density: f.density, D, path: `${line(pts)} L${W - 8} ${GY} L${FX} ${GY} Z` };
});

// night
const night = computed(() => look.value.night);
const STARS = [[30, 14], [62, 30], [96, 10], [128, 24], [160, 12], [190, 34], [222, 16], [250, 28], [84, 44], [150, 46], [206, 50], [44, 52], [270, 44], [118, 58]];
const stars = computed(() => (night.value ? STARS.slice(0, Math.round((night.value.stars || 0) * STARS.length)) : []));
const FLIES = [[96, 120], [128, 126], [150, 118], [176, 124], [204, 119], [232, 125], [118, 116], [256, 120]];
const flies = computed(() => (night.value?.fireflies ? FLIES.slice(0, Math.min(FLIES.length, Math.ceil(night.value.fireflies / 10))) : []));

// which lines are lit: the focus's; the rest dim
const LIT = { sun: ["sun"], sky: ["sky", "haze", "env"], fog: ["fog"], night: ["moon", "stars", "flies"] };
const o = (what) => (LIT[props.focus]?.includes(what) ? 1 : what === "sun" && props.focus === "sky" ? 0.5 : 0.2);

const f2 = (v) => (Math.round(v * 100) / 100).toFixed(2).replace(/^0/, "");
const deg = (v, pos, neg) => `${Math.abs(v).toFixed(1)}°${v < 0 ? neg : pos}`;
const readout = computed(() => {
  const p = place.value;
  if (props.focus === "sun") return [`${now.value.night ? "MOON" : "SUN"} ${clock(hour.value)} · ELEV ${Math.round((now.value.el * 180) / Math.PI)}°`, `${deg(p.lat, "N", "S")}${p.lon !== undefined ? ` ${deg(p.lon, "E", "W")}` : ""}`];
  if (props.focus === "sky") { const s = look.value.sky; return [s ? `SKY ${s.kind.toUpperCase()}${s.clouds ? ` · CLOUDS ${f2(s.clouds)}` : ""}${haze.value ? ` · HAZE ${f2(haze.value)}` : ""}` : "NO SKY", look.value.environment ? "HDRI ALL ROUND" : ""]; }
  if (props.focus === "fog") { const f = fog.value; return [!f ? "NO FOG" : f.far ? `FOG FAR · ${f.near} → ${f.farM} M` : `FOG THICK · ${f.density}`, ""]; }
  const n = night.value;
  return [n ? `NIGHT ${f2(state.lit.night)} · STARS ${f2(n.stars)}${n.moon ? " · MOON" : ""}` : "NO NIGHT SKY", n?.fireflies ? `${n.fireflies} FIREFLIES` : ""];
});

// on the Sun focus: drag along it for the hour (the sun's light as at that hour, at the scene's place)
const screen = ref(null);
const hourAt = (e) => { const r = screen.value.getBoundingClientRect(); const h = (((e.clientX - r.left) / r.width) * W - 14) / (W - 28) * 24; return Math.round(Math.min(LAST_HOUR, Math.max(FIRST_HOUR, h)) * 4) / 4; };
function light(h) { const l = lightAt(h, place.value); batch("the time of day", () => { A.setLighting("sun", l.sun); A.setLighting("sky", l.sky); }); }
function down(e) {
  if (props.focus !== "sun") return;
  let last = null, t = 0;
  const go = (ev, force) => { const h = hourAt(ev); if (h !== last && (force || performance.now() - t > 60)) { last = h; t = performance.now(); light(h); } };
  if (drag(e, (ev) => go(ev), () => {})) go(e, true);
}
</script>

<template>
  <div class="skyscope">
    <div ref="screen" class="screen" :class="{ drag: focus === 'sun' }" role="img" :aria-label="readout.join(', ')"
      :title="focus === 'sun' ? 'Drag along it (or click) for the hour: the scene lit as at that time, at its place' : 'The scene\'s sky from the side'" @pointerdown="down">
      <svg :viewBox="`0 0 ${W} ${H}`" aria-hidden="true">
        <!-- stars -->
        <g :opacity="o('stars')" :fill="INK.stars"><circle v-for="([x, y], i) in stars" :key="`s${i}`" :cx="x" :cy="y" :r="i % 3 ? 0.9 : 1.3" /></g>
        <!-- the sky: its colours on the left edge, an HDRI's dome, the clouds, the haze -->
        <g :opacity="o('sky')">
          <line x1="5" y1="6" x2="5" y2="52" :stroke="skyCols[0]" stroke-width="4" />
          <line x1="5" y1="56" x2="5" y2="102" :stroke="skyCols[1]" stroke-width="4" />
          <line x1="5" y1="106" x2="5" y2="164" :stroke="skyCols[2]" stroke-width="4" />
          <line v-for="i in Math.ceil(clouds * 3)" :key="`c${i}`" :x1="40 + i * 14" :y1="18 + i * 9" :x2="W - 30 - i * 10" :y2="18 + i * 9" :stroke="INK.sky" :stroke-width="i === 1 ? 1.3 : 0.9" :stroke-dasharray="i % 2 ? '14 6 4 6' : '6 8'" />
        </g>
        <path v-if="look.environment" :opacity="o('env')" :d="`M14 ${HZ} A${(W - 28) / 2} 96 0 0 1 ${W - 14} ${HZ}`" fill="none" :stroke="INK.sky" stroke-width=".7" stroke-dasharray="2 5" />
        <g v-if="haze" :opacity="o('haze') * Math.min(1, 0.35 + haze)" :stroke="INK.haze">
          <line x1="14" :y1="HZ - 14" :x2="W" :y2="HZ - 14" stroke-width=".6" opacity=".4" />
          <line x1="14" :y1="HZ - 9" :x2="W" :y2="HZ - 9" stroke-width=".8" opacity=".65" />
          <line x1="14" :y1="HZ - 4" :x2="W" :y2="HZ - 4" stroke-width="1" />
        </g>
        <!-- the horizon, the hours, the ground -->
        <line x1="14" :y1="HZ" :x2="W - 14" :y2="HZ" stroke="#5A5A5E" stroke-width="1.2" />
        <g v-for="h in ticks" :key="`t${h}`"><line :x1="X(h)" :x2="X(h)" :y1="HZ" :y2="HZ + 4" stroke="#5A5A5E" /><text :x="X(h)" :y="HZ + 12" class="hr">{{ h }}</text></g>
        <!-- the sun's day, and the moon's night -->
        <clipPath id="skyscope-above"><rect x="0" y="0" :width="W" :height="HZ" /></clipPath>
        <g clip-path="url(#skyscope-above)">
          <path :d="moonPath" :opacity="o('moon') * (night && night.moon ? 1 : 0.5)" fill="none" :stroke="INK.moon" stroke-width="1.1" stroke-dasharray="4 4" />
          <path :d="sunPath" :opacity="o('sun')" fill="none" :stroke="INK.sun" stroke-width="1.6" />
        </g>
        <g v-if="!now.night" :opacity="o('sun')">
          <line :x1="now.x" :y1="now.y" :x2="now.x" :y2="HZ" :stroke="INK.sun" stroke-width=".8" stroke-dasharray="2 3" />
          <circle :cx="now.x" :cy="now.y" r="9" fill="none" :stroke="INK.sun" />
          <circle :cx="now.x" :cy="now.y" r="4.5" :fill="INK.sun" />
        </g>
        <g v-else :opacity="Math.max(o('moon'), o('sun'))">
          <circle :cx="now.x" :cy="now.y" r="6.5" :fill="INK.moon" /><circle :cx="now.x + 3.5" :cy="now.y - 2.5" r="6" fill="#000" />
        </g>
        <!-- fireflies -->
        <g :opacity="o('flies')" :fill="INK.flies"><circle v-for="([x, y], i) in flies" :key="`f${i}`" :cx="x" :cy="y" :r="i % 2 ? 1.1 : 1.5" /></g>
        <!-- fog: from the eye along the ground -->
        <g :opacity="fog ? o('fog') : o('fog') * 0.5">
          <path :d="`M${FX - 4} ${GY} l-8 -5 v10 z`" fill="none" :stroke="INK.fog" stroke-width="1.1" />
          <line :x1="FX" :y1="GY" :x2="W - 8" :y2="GY" :stroke="INK.fog" stroke-width=".9" :stroke-dasharray="fog ? null : '3 4'" />
          <template v-if="fog">
            <path :d="fog.path" :fill="INK.fog" fill-opacity=".14" :stroke="INK.fog" stroke-width="1.1" />
            <template v-if="fog.far">
              <line :x1="fog.xn" :y1="GY - 8" :x2="fog.xn" :y2="GY + 6" :stroke="INK.fog" stroke-width="1.6" />
              <line :x1="fog.xf" :y1="GY - 26" :x2="fog.xf" :y2="GY + 6" :stroke="INK.fog" stroke-width="1.6" />
              <text :x="fog.xn" :y="GY + 14" class="m" :fill="INK.fog">{{ fog.near }} m</text>
              <text :x="fog.xf" :y="GY + 14" class="m" :fill="INK.fog">{{ fog.farM }} m</text>
            </template>
            <text v-else :x="W - 10" :y="GY + 14" class="m end" :fill="INK.fog">{{ fog.D }} m</text>
          </template>
        </g>
        <!-- north -->
        <g :opacity="o('sun')" :transform="`translate(${W - 18} 18)`">
          <circle r="10" fill="none" stroke="#5A5A5E" />
          <g :transform="`rotate(${place.north || 0})`"><path d="M0 -8 L3 2 L0 0 L-3 2 Z" :fill="INK.sun" /></g>
          <text y="-12.5" class="n">N</text>
        </g>
      </svg>
      <span class="readout" :style="{ color: INK[focus === 'night' ? 'moon' : focus] }">{{ readout[0] }}<br v-if="readout[1]"><small>{{ readout[1] }}</small></span>
    </div>
    <div class="focus" role="group" aria-label="What to change">
      <button v-for="f in FOCUSES" :key="f.id" class="fkey" :class="{ on: focus === f.id }" :aria-pressed="focus === f.id" @click="emit('focus', f.id)"><Icon :name="f.icon" :size="14" />{{ f.label }}</button>
    </div>
  </div>
</template>

<style scoped>
.skyscope { display: grid; gap: 8px; }
.screen { position: relative; aspect-ratio: 300 / 170; border-radius: 12px; background: #000; box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #18181A, 0 1px 0 4px rgba(255,255,255,.05); overflow: hidden; user-select: none; touch-action: none; }
:root:not([data-theme="dark"]) .screen { box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #E6DCC8; }
.screen.drag { cursor: ew-resize; }
.screen > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.screen svg g, .screen svg path { transition: opacity .2s; }
.hr { font: 7px var(--mono); fill: #6E6E73; text-anchor: middle; }
.m { font: 7.5px var(--mono); text-anchor: middle; }
.m.end { text-anchor: end; }
.n { font: 600 7px var(--mono); fill: #A1A1A6; text-anchor: middle; }
.readout { position: absolute; left: 14px; top: 8px; font: 500 9.5px/1.35 var(--mono); letter-spacing: .06em; pointer-events: none; }
.readout small { font-size: 9px; color: #8A8A90; letter-spacing: .04em; }
.focus { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.fkey { display: flex; align-items: center; justify-content: center; gap: 5px; height: 30px; padding: 0; border: 0; border-radius: 8px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.fkey.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
</style>
