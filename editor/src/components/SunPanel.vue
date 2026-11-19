<script setup>
// The inspector's Sun key: the scene's sun and sky on a screen. The day's path of the sun (a summer's day, at the
// engine's latitude) over the horizon, the sun on it where the scene has it; drag it along (or click the screen) to light the
// scene as at that hour, or press a time's key. Then the faders: how bright the sun and the sky are. What it sets is the
// scene's own lighting (its sun: where, its colour, its power; its sky's colours and power), one undo step a drag.
import { computed, ref } from "vue";
import { state, batch, scrub } from "../store.js";
import * as A from "../actions.js";
import { lightingOf } from "@engine/scene/lighting.js";
import { lightAt, hourOf, elevation, clock, TIMES, FIRST_HOUR, LAST_HOUR } from "../sunlight.js";

const L = computed(() => (state.version, lightingOf(state.scene)));
const hour = computed(() => hourOf(L.value.sun.at, L.value.sun.look, L.value.sun.color));
// the path: the sun's height through the day, on the screen (x: the hour, y: up is high; the horizon at 72%)
const top = Math.max(0.2, ...Array.from({ length: 41 }, (_, i) => elevation(FIRST_HOUR + ((LAST_HOUR - FIRST_HOUR) * i) / 40)));
const X = (h) => ((h - FIRST_HOUR) / (LAST_HOUR - FIRST_HOUR)) * 100;
const Y = (el) => 72 - (el / top) * 58;
const path = Array.from({ length: 77 }, (_, i) => { const h = FIRST_HOUR + ((LAST_HOUR - FIRST_HOUR) * i) / 76; return `${i ? "L" : "M"}${X(h).toFixed(2)} ${Y(elevation(h)).toFixed(2)}`; }).join(" ");
const ticks = [6, 9, 12, 15, 18, 21];
const sun = computed(() => { const el = elevation(hour.value); return { left: `${X(hour.value)}%`, top: `${Math.min(92, Y(el))}%`, night: el < -0.03 }; });
const near = computed(() => TIMES.reduce((a, t) => (Math.abs(t.hour - hour.value) < Math.abs(a.hour - hour.value) ? t : a)).id);

function light(h, what = `the sun at ${clock(h)}`) {
  const l = lightAt(h);
  batch(what, () => { A.setLighting("sun", l.sun); A.setLighting("sky", l.sky); });
}
// the screen: click or drag along it
const screen = ref(null);
const hourAt = (e) => { const r = screen.value.getBoundingClientRect(); return Math.round((FIRST_HOUR + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (LAST_HOUR - FIRST_HOUR)) * 4) / 4; };
function down(e) {
  if (e.button !== 0) return;
  const el = e.currentTarget;
  el.setPointerCapture(e.pointerId);
  scrub.on = true; scrub.stepped = false;
  let last = null, t = 0;
  const go = (ev) => { const h = hourAt(ev); if (h !== last && performance.now() - t > 60) { last = h; t = performance.now(); light(h, "the time of day"); } };
  go(e);
  const move = (ev) => go(ev);
  const up = (ev) => {
    const h = hourAt(ev); if (h !== last) light(h, "the time of day");
    el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
    scrub.on = false; scrub.stepped = false;
  };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
}
const usual = () => batch("the sun and the sky as usual", () => { A.setLighting("sun", { at: undefined, look: undefined, color: undefined, power: undefined }); A.setLighting("sky", { color: undefined, ground: undefined, power: undefined }); });
</script>

<template>
  <section class="sunpanel">
    <div class="head"><Icon name="sun" :size="14" /> Sun &amp; sky <small>{{ state.scene?.lighting ? "its own" : "as usual" }}</small></div>
    <!-- the screen: drag the sun along its path -->
    <div ref="screen" class="screen" role="slider" aria-label="The time of day the sun is at" :aria-valuetext="clock(hour)" title="Drag the sun along its path (or click where): the scene lit as at that hour" @pointerdown="down">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path :d="path" class="arc" vector-effect="non-scaling-stroke" />
        <line x1="0" y1="72" x2="100" y2="72" class="horizon" vector-effect="non-scaling-stroke" />
        <line v-for="h in ticks" :key="h" :x1="X(h)" :x2="X(h)" y1="72" y2="77" class="tick" vector-effect="non-scaling-stroke" />
      </svg>
      <span v-for="h in ticks" :key="`t${h}`" class="hr" :style="{ left: `${X(h)}%` }">{{ h }}</span>
      <span class="dot" :class="{ night: sun.night }" :style="{ left: sun.left, top: sun.top }" />
      <span class="time">{{ clock(hour) }}</span>
      <span class="elev">elev {{ Math.round(elevation(hour) * 180 / Math.PI) }}°</span>
    </div>
    <div class="times">
      <button v-for="t in TIMES" :key="t.id" class="tkey" :class="{ on: near === t.id }" :title="`The sun at ${clock(t.hour)}`" @click="light(t.hour)"><Icon :name="t.icon" :size="16" />{{ t.label }}</button>
    </div>
    <div class="grid">
      <label>Sun</label><Fader :value="Number(L.sun.power)" :min="0" :max="6" :step="0.1" :color="L.sun.color" label="Sun power" @change="(v) => A.setLighting('sun', { power: v })" />
      <label>Sky</label><Fader :value="Number(L.sky.power)" :min="0" :max="4" :step="0.1" :color="L.sky.color" label="Sky power" @change="(v) => A.setLighting('sky', { power: v })" />
      <label>Colour</label><input type="color" :value="L.sun.color" aria-label="The sun's colour" @change="A.setLighting('sun', { color: $event.target.value.toUpperCase() })">
    </div>
    <p class="hint">The time sets a typical light for it; the faders and the colour fine-tune it. Where the sun is exactly: the outliner's Sun &amp; sky.</p>
    <button v-if="state.scene?.lighting" class="btn" @click="usual"><Icon name="rotate-ccw" :size="13" /> As usual</button>
  </section>
</template>

<style scoped>
.sunpanel { display: flex; flex-direction: column; gap: 12px; padding: 12px; overflow: auto; }
.head { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; color: var(--ink-2); }
.head small { margin-left: auto; font-weight: 500; color: var(--ink-3); }
.screen { position: relative; height: 170px; border-radius: 12px; background: var(--screen); box-shadow: var(--screen-shadow); overflow: hidden; cursor: ew-resize; touch-action: none; user-select: none; }
.screen svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.arc { fill: none; stroke: #4A4A4F; stroke-width: 1.5; stroke-dasharray: 3 4; }
.horizon { stroke: #6A6A70; stroke-width: 1.5; }
.tick { stroke: #6A6A70; stroke-width: 1; }
.hr { position: absolute; bottom: 8px; transform: translateX(-50%); font: 500 9.5px var(--mono); color: #8E8E95; }
.dot { position: absolute; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%; background: #FFB23F; box-shadow: 0 0 16px rgba(255,178,63,.85); transition: left .15s, top .15s; pointer-events: none; }
.dot.night { background: #DADCE6; box-shadow: 0 0 12px rgba(218,220,230,.5); }
.time { position: absolute; left: 12px; top: 9px; font: 500 22px var(--mono); color: #FFFFFF; }
.elev { position: absolute; right: 12px; top: 14px; font: 500 10px var(--mono); color: #BDBDC2; }
.times { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.tkey { display: grid; justify-items: center; gap: 3px; padding: 7px 0; border: 0; border-radius: 10px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.tkey.on { background: var(--cap); color: var(--cap-ink); box-shadow: var(--cap-shadow); }
.grid { display: grid; grid-template-columns: 52px 1fr; gap: 6px 8px; align-items: center; }
.grid label { font-size: 11px; color: var(--ink-2); }
.hint { margin: 0; font-size: 11px; color: var(--ink-3); }
.btn { align-self: flex-start; }
</style>
