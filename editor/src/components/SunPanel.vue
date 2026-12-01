<script setup>
// The Sun & sky panel's Sun (SkyPanel.vue holds the screen: drag along it for the hour): a time's keys; a pair of thin
// faders, a mixer (how bright the sun and the sky are) with the sun's colour; and where the scene is, folded into one
// line until opened: its latitude and longitude (or a city's) and which way north is (a knob: the screen's compass
// turns with it). Changing the place keeps the hour and moves the sun. What it sets is the scene's own lighting (its
// sun: where, its colour, its power; its sky's colours and power; its place), one undo step a drag.
import { computed, ref } from "vue";
import { state, batch } from "../store.js";
import * as A from "../actions.js";
import { lightingOf } from "@engine/scene/lighting.js";
import { lightAt, hourOf, clock, TIMES } from "../sunlight.js";

const L = computed(() => (state.version, lightingOf(state.scene)));
const place = computed(() => L.value.place);
const hour = computed(() => hourOf(L.value.sun.at, L.value.sun.look, L.value.sun.color, place.value));
// a 24-hour clock: noon at the top, midnight at the bottom; the hours every three named
const HOURS = Array.from({ length: 24 }, (_, k) => { const h = (12 + k) % 24; return { id: h, label: h % 3 ? "" : String(h).padStart(2, "0"), icon: h === 12 ? "sun" : h === 0 ? "moon" : undefined, tip: `The sun at ${clock(h)}` }; });
const near = computed(() => TIMES.reduce((a, t) => (Math.abs(t.hour - hour.value) < Math.abs(a.hour - hour.value) ? t : a)).id);
function light(h) {
  const l = lightAt(h, place.value);
  batch(`the sun at ${clock(h)}`, () => { A.setLighting("sun", l.sun); A.setLighting("sky", l.sky); });
}

// where the scene is: the same hour there (the sun where it is at that place, that time)
const CITIES = [
  { id: "zurich", label: "Zürich", lat: 47.4, lon: 8.5 }, { id: "london", label: "London", lat: 51.5, lon: -0.1 },
  { id: "rome", label: "Rome", lat: 41.9, lon: 12.5 }, { id: "reykjavik", label: "Reykjavík", lat: 64.1, lon: -21.9 },
  { id: "newyork", label: "New York", lat: 40.7, lon: -74 }, { id: "tokyo", label: "Tokyo", lat: 35.7, lon: 139.7 },
  { id: "singapore", label: "Singapore", lat: 1.3, lon: 103.8 }, { id: "sydney", label: "Sydney", lat: -33.9, lon: 151.2 },
];
const city = computed(() => CITIES.find((c) => c.lat === place.value.lat && c.lon === place.value.lon));
const deg = (v, pos, neg) => `${Math.abs(v)}°${v < 0 ? neg : pos}`;
const where = computed(() => city.value?.label || `${deg(place.value.lat, "N", "S")}${place.value.lon !== undefined ? ` ${deg(place.value.lon, "E", "W")}` : ""}`);
const open = ref(false);
function setPlace(patch, what = "where the scene is") {
  const h = hour.value, p = { ...place.value, ...patch }, l = lightAt(h, p);
  batch(what, () => { A.setLighting("place", patch); A.setLighting("sun", l.sun); A.setLighting("sky", l.sky); });
}
const num = (e, lim) => { const t = e.target.value.trim(); if (t === "") return undefined; const v = Number(t); return Number.isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : null; };
function typedLat(e) { const v = num(e, 90); if (v !== null) setPlace({ lat: v }); }
function typedLon(e) { const v = num(e, 180); if (v !== null) setPlace({ lon: v }); }
function pickCity(e) { const c = CITIES.find((x) => x.id === e.target.value); if (c) setPlace({ lat: c.lat, lon: c.lon }, `the scene in ${c.label}`); }
const setNorth = (v) => setPlace({ north: v || undefined }, "which way north is");
</script>

<template>
  <section class="sunpanel">
    <!-- the time of day: a dial -->
    <Rotary :value="Math.round(hour) % 24" :options="HOURS" label="The time of day" :arc="360" :size="64" :height="176" @change="(h) => light(h)" />

    <!-- the mixer -->
    <div class="mixer">
      <div class="ch"><Fader vertical :height="96" :value="Number(L.sun.power)" :min="0" :max="6" :step="0.1" :color="L.sun.color" label="Sun power" @change="(v) => A.setLighting('sun', { power: v })" /><span class="lbl">sun</span></div>
      <div class="ch"><Fader vertical :height="96" :value="Number(L.sky.power)" :min="0" :max="4" :step="0.1" :color="L.sky.color" label="Sky power" @change="(v) => A.setLighting('sky', { power: v })" /><span class="lbl">sky</span></div>
      <label class="ch colour"><input type="color" :value="L.sun.color" aria-label="The sun's colour" @change="A.setLighting('sun', { color: $event.target.value.toUpperCase() })"><span class="lbl">colour</span></label>
    </div>

    <!-- where the scene is: one line, opened for its numbers -->
    <button class="whereline" :aria-expanded="open" title="Where the scene is on the Earth, and which way north is" @click="open = !open">
      <Icon name="map-pin" :size="13" /> {{ where }} <span class="n">N {{ place.north || 0 }}°</span><Icon :name="open ? 'chevron-up' : 'chevron-down'" :size="13" />
    </button>
    <div v-if="open" class="where">
      <div class="coords">
        <select :value="city?.id || ''" aria-label="A city" @change="pickCity">
          <option value="" disabled>A city…</option>
          <option v-for="c in CITIES" :key="c.id" :value="c.id">{{ c.label }}</option>
        </select>
        <label>Lat<input type="number" step="0.1" min="-90" max="90" :value="place.lat" aria-label="Latitude, degrees (south: less than 0)" @change="typedLat"></label>
        <label>Lon<input type="number" step="0.1" min="-180" max="180" :value="place.lon ?? ''" placeholder="CET" aria-label="Longitude, degrees (west: less than 0); none: Central Europe's" @change="typedLon"></label>
      </div>
      <div class="north" title="Which way north is in the scene (0: away, into the grid's −z)">
        <Knob :value="place.north || 0" :step="15" label="north" @change="setNorth" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.sunpanel { display: flex; flex-direction: column; gap: 12px; }
.times { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.tkey { display: grid; justify-items: center; gap: 3px; padding: 7px 0; border: 0; border-radius: 10px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.tkey.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.mixer { display: flex; gap: 14px; align-items: flex-end; justify-content: center; }
.ch { display: grid; justify-items: center; gap: 4px; }
.colour input { width: 44px; height: 44px; border-radius: 50%; padding: 4px; }
.lbl { font-size: 10.5px; font-weight: 600; color: var(--ink-2); }
.whereline { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border: 0; border-radius: 8px; background: var(--screen); color: var(--screen-ink-2); box-shadow: var(--screen-shadow); font: 500 11px var(--mono); cursor: pointer; }
.whereline .n { margin-left: auto; }
.where { display: flex; gap: 10px; align-items: flex-start; }
.coords { flex: 1; min-width: 0; display: grid; gap: 6px; }
.coords label { display: grid; grid-template-columns: 30px minmax(0, 1fr); align-items: center; font-size: 11px; color: var(--ink-2); }
.north { flex: none; }
.north :deep(.knobset) { flex-direction: column; gap: 6px; }
.north :deep(.side) { justify-items: center; }
.north :deep(.readout input) { width: 50px; }
</style>
