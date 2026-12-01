<script setup>
// The Sun & sky panel's Sky, Fog and Night (SkyPanel.vue holds the screen and its keys): the scene's look
// (engine/scene/look.js). Its sky (none, one colour, painted, physical: three's Sky, the sun where the scene's sun is)
// and the light all round from an HDRI (the engine's or the project's content/hdri/); its fog (far: a range, from and
// hidden at; thick: a slot); its night (a preview on a cap that is a screen, not saved; stars on a fader with a meter,
// a moon, fireflies on an encoder; how dark its page opens). Each number with a diamond: a key of it at the playhead
// (a timeline track "look"). Shadows, lamps and quality: the Render key (RenderPanel.vue).
import { computed, ref, onMounted } from "vue";
import RingKnob from "./RingKnob.vue";
import Range from "./Range.vue";
import Encoder from "./Encoder.vue";
import { state, batch } from "../store.js";
import * as A from "../actions.js";
import * as api from "../api.js";
import { WEATHERS, lookOf, lookValue, SKY_KINDS, HDRIS, SKY_DEFAULTS, FOG_DEFAULTS, NIGHT_DEFAULTS, ENVIRONMENT_DEFAULTS } from "@engine/scene/look.js";

const raw = computed(() => (state.version, state.scene?.look || {}));
const look = computed(() => (state.version, lookOf(state.scene)));
const skyKind = computed(() => look.value.sky?.kind || "none");
const fogKind = computed(() => (!look.value.fog ? "none" : look.value.fog.density !== undefined ? "density" : "distance"));
const keyed = computed(() => !!state.scene?.timeline);

// the project's own HDRIs (content/hdri/)
const own = ref([]);
onMounted(async () => { try { own.value = await api.getHdris(); } catch { own.value = []; } });
const hdri = computed(() => look.value.environment?.hdri || "");
const hdriIsFile = computed(() => !!hdri.value && !HDRIS.some((h) => h.id === hdri.value) && !own.value.some((h) => h.file === hdri.value));

function setSky(kind) {
  if (kind === "none") return A.setSceneLook("sky", null, "no sky");
  // (the colours it had stay, for going back and forth)
  A.setSceneLook("sky", { ...SKY_DEFAULTS[kind], ...raw.value.sky, kind }, `a ${kind} sky`);
}
function pickHdri(e) {
  const v = e.target.value;
  if (!v) return A.setSceneLook("environment", null, "no HDRI");
  if (v === "@file") { const p = prompt("The HDRI's file, from the project's folder (.hdr or .exr)", "content/hdri/")?.trim(); if (p) A.setSceneLook("environment", { hdri: p }, "an HDRI"); else e.target.value = hdri.value; return; }
  A.setSceneLook("environment", { hdri: v }, `the HDRI: ${v}`);
}
function setFog(kind) {
  if (kind === "none") return A.setSceneLook("fog", null, "no fog");
  const color = raw.value.fog?.color;
  batch(kind === "density" ? "a fog everywhere" : "a fog far away", () => {
    A.setSceneLook("fog", null);
    A.setSceneLook("fog", kind === "density" ? { density: FOG_DEFAULTS.density, color } : { near: FOG_DEFAULTS.near, far: FOG_DEFAULTS.far, color });
  });
}
const key = (prop) => A.keySceneLook(prop, lookValue(look.value, prop), state.tl.t);
const setNight = (v) => { state.lit.night = v; };
</script>

<template>
  <section class="lookpanel">
    <template v-if="state.skyFocus === 'sky'">
      <div class="dialrow"><span class="sub">Weather</span><Help tip="Clouds, fog and the light of a weather, in one turn. (Rain falling: with particles, later.)" :size="13" /></div>
      <Rotary :value="look.weather" :options="WEATHERS.map((w) => ({ id: w.id, label: w.label, icon: w.icon }))" label="Weather" :arc="220" :size="58" @change="(id) => A.setWeather(id)" />
      <div class="dialrow"><span class="sub">The sky</span></div>
      <Rotary :value="skyKind" :options="[{ id: 'none', label: 'None', icon: 'circle-off', tip: 'None: the page’s own background' }, ...SKY_KINDS.map((k) => ({ id: k.id, label: k.label.replace('One colour', 'Colour'), icon: k.icon, tip: k.label }))]" label="The sky" :arc="240" :size="58" @change="setSky" />
      <div v-if="look.sky && look.sky.kind !== 'color'" class="knobs">
        <div v-if="look.sky.kind === 'physical'" class="kn">
          <RingKnob :value="look.sky.haze" :min="0" :max="1" :step="0.05" color="#F08A2C" label="haze" @change="(v) => A.setSceneLook('sky', { haze: v })" />
          <button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('sky.haze')"><Icon name="diamond" :size="12" /></button>
        </div>
        <div class="kn">
          <RingKnob :value="look.sky.clouds" :min="0" :max="1" :step="0.05" color="#ECECEE" label="clouds" @change="(v) => A.setSceneLook('sky', { clouds: v })" />
          <button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('sky.clouds')"><Icon name="diamond" :size="12" /></button>
        </div>
      </div>
      <div v-if="look.sky?.kind === 'color'" class="swatches s1">
        <label><input type="color" :value="look.sky.color" aria-label="The sky's colour" @change="A.setSceneLook('sky', { color: $event.target.value.toUpperCase() })">colour</label>
      </div>
      <div v-if="look.sky?.kind === 'painted'" class="swatches">
        <label><input type="color" :value="look.sky.top" aria-label="The sky's colour high up" @change="A.setSceneLook('sky', { top: $event.target.value.toUpperCase() })">top</label>
        <label><input type="color" :value="look.sky.horizon" aria-label="The sky's colour at the horizon" @change="A.setSceneLook('sky', { horizon: $event.target.value.toUpperCase() })">horizon</label>
        <label><input type="color" :value="look.sky.ground" aria-label="Under the horizon" @change="A.setSceneLook('sky', { ground: $event.target.value.toUpperCase() })">below</label>
      </div>

      <!-- the light all round: an HDRI -->
      <h3><Icon name="globe" :size="13" /> Light all round</h3>
      <div class="grid">
        <label>HDRI</label>
        <select :value="hdriIsFile ? '@this' : hdri" aria-label="The HDRI" @change="pickHdri">
          <option value="">None</option>
          <optgroup label="The engine's"><option v-for="h in HDRIS" :key="h.id" :value="h.id">{{ h.label }}</option></optgroup>
          <optgroup v-if="own.length" label="The project's"><option v-for="h in own" :key="h.file" :value="h.file">{{ h.id }}</option></optgroup>
          <option v-if="hdriIsFile" value="@this">{{ hdri }}</option>
          <option value="@file">A file…</option>
        </select>
        <template v-if="look.environment">
          <label>Power</label><div class="row"><Fader :value="look.environment.power" :min="0" :max="4" :step="0.05" label="HDRI power" @change="(v) => A.setSceneLook('environment', { power: v === ENVIRONMENT_DEFAULTS.power ? undefined : v })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('environment.power')"><Icon name="diamond" :size="12" /></button></div>
          <label>Behind</label><div class="row"><button class="btn small" :class="{ on: look.environment.background }" :aria-pressed="!!look.environment.background" title="The HDRI's picture as the sky" @click="A.setSceneLook('environment', { background: !look.environment.background || undefined })"><Icon name="image" :size="12" /> As the sky</button></div>
          <template v-if="look.environment.background">
            <label>Blur</label><div class="row"><Fader :value="look.environment.blur" :min="0" :max="1" :step="0.05" label="Blur" @change="(v) => A.setSceneLook('environment', { blur: v || undefined })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('environment.blur')"><Icon name="diamond" :size="12" /></button></div>
          </template>
        </template>
      </div>
    </template>

    <template v-if="state.skyFocus === 'fog'">
      <Rotary :value="fogKind" :options="[{ id: 'none', label: 'None', icon: 'circle-off' }, { id: 'distance', label: 'Far', icon: 'move-horizontal', tip: 'From a distance on, thicker till it hides everything' }, { id: 'density', label: 'Thick', icon: 'cloud-fog', tip: 'Everywhere, thicker with distance' }]" label="Fog" :arc="160" :size="54" @change="setFog" />
      <template v-if="look.fog">
        <div v-if="fogKind === 'distance'" class="row">
          <Range :from="look.fog.near" :to="look.fog.far" :min="0" :max="400" :step="1" unit="m" color="#2BE38B" label="From · hidden at" :names="['from', 'hidden at']"
            @change="([n, f]) => A.setSceneLook('fog', { near: n, far: f })" />
          <span v-if="keyed" class="kbs"><button class="kb" title="A key of where it starts at the playhead" @click="key('fog.near')"><Icon name="diamond" :size="12" /></button><button class="kb" title="A key of where it hides all at the playhead" @click="key('fog.far')"><Icon name="diamond" :size="12" /></button></span>
        </div>
        <div v-else class="row">
          <div class="stack"><span class="sub">Density</span><Fader look="slot" :value="look.fog.density" :min="0" :max="0.2" :step="0.002" color="#2BE38B" label="Fog density" @change="(v) => A.setSceneLook('fog', { density: v })" /></div>
          <button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('fog.density')"><Icon name="diamond" :size="12" /></button>
        </div>
        <div class="grid">
          <label>Colour</label>
          <div class="row">
            <input type="color" :value="look.fog.color || '#DCEBF2'" :class="{ auto: !look.fog.color }" aria-label="The fog's colour" @change="A.setSceneLook('fog', { color: $event.target.value.toUpperCase() })">
            <button class="btn small" :class="{ on: !look.fog.color }" :aria-pressed="!look.fog.color" title="The sky's horizon colour" @click="A.setSceneLook('fog', { color: undefined })">The sky's</button>
          </div>
        </div>
      </template>
    </template>

    <template v-if="state.skyFocus === 'night'">
      <div class="stack" title="A preview: how dark it is in the view (not saved; pages: the time of day)"><span class="sub">Preview · not saved</span><Fader look="screen" :value="state.lit.night" :min="0" :max="1" :step="0.05" color="#9DB4FF" label="Night preview" @change="setNight" /></div>
      <div v-if="look.night" class="nightrow">
        <div class="kn">
          <Fader vertical meter :height="96" :value="look.night.stars" :min="0" :max="1" :step="0.05" color="#B98CFF" label="Stars" @change="(v) => A.setSceneLook('night', { stars: v === NIGHT_DEFAULTS.stars ? undefined : v })" />
          <span class="sub">stars</span>
          <button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('night.stars')"><Icon name="diamond" :size="12" /></button>
        </div>
        <div class="nside">
          <button class="btn" :class="{ on: look.night.moon }" :aria-pressed="!!look.night.moon" title="A moon where the light comes from at night (the Sun key's time)" @click="A.setSceneLook('night', { moon: look.night.moon ? false : undefined })"><Icon name="moon" :size="13" /> Moon</button>
          <Encoder :value="look.night.fireflies" :min="0" :max="120" :step="1" color="#FF5C85" label="fireflies" @change="(v) => A.setSceneLook('night', { fireflies: v || undefined })" />
          <button v-if="keyed" class="kb" title="A key of the fireflies at the playhead" @click="key('night.fireflies')"><Icon name="diamond" :size="12" /></button>
        </div>
      </div>
      <p v-else class="hint">A sky or an HDRI first.</p>
      <div class="grid">
        <label title="How dark it is when its page opens (a page's time of day changes it after)">Opens</label>
        <div class="row">
          <Fader :value="look.dark ?? 0" :min="0" :max="1" :step="0.05" label="Dark when it opens" @change="(v) => { A.setLookValue('dark', v || undefined); state.lit.night = v; }" />
          <button v-if="keyed && look.dark !== null" class="kb" title="A key of it at the playhead" @click="key('dark')"><Icon name="diamond" :size="12" /></button>
        </div>
      </div>
    </template>

  </section>
</template>

<style scoped>
.lookpanel { display: flex; flex-direction: column; gap: 12px; }
.head { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; color: var(--ink-2); }
.head small { margin-left: auto; font-weight: 500; color: var(--ink-3); }
h3 { display: flex; align-items: center; gap: 6px; margin: 6px 0 0; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-2); }
h3 small { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-3); }
.keys { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.keys.k3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.presets .tkey { font-size: 10px; padding: 7px 2px; text-align: center; }
.tkey { display: grid; justify-items: center; gap: 3px; padding: 7px 0; border: 0; border-radius: 10px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10.5px; font-weight: 600; cursor: pointer; min-width: 0; }
.tkey.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.grid { display: grid; grid-template-columns: 60px minmax(0, 1fr); gap: 6px 8px; align-items: center; }
.grid > label { font-size: 11px; color: var(--ink-2); }
.grid select { min-width: 0; }
.row { display: flex; align-items: center; gap: 6px; min-width: 0; }
.row > :first-child { flex: 1; min-width: 0; }
.check { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--ink-2); }
.kb { flex: none; display: grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.kb:hover { color: var(--hot, #E39B3C); }
input.auto { opacity: .55; }
.btn.small { padding: 2px 8px; font-size: 10.5px; flex: none; }
.btn.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.hint { margin: 0; font-size: 11px; color: var(--ink-3); }
.knobs { display: flex; justify-content: space-around; gap: 10px; }
.kn { display: grid; justify-items: center; gap: 4px; }
.swatches { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.swatches.s1 { grid-template-columns: 1fr; }
.swatches label { display: grid; gap: 3px; justify-items: center; font-size: 10.5px; font-weight: 600; color: var(--ink-2); }
.stack { flex: 1; min-width: 0; display: grid; gap: 4px; }
.sub { font-size: 10.5px; font-weight: 600; color: var(--ink-2); }
.kbs { display: grid; gap: 4px; flex: none; }
.nightrow { display: flex; gap: 16px; align-items: flex-end; }
.nside { flex: 1; display: grid; gap: 10px; justify-items: start; }
.dialrow { display: flex; align-items: center; gap: 6px; margin-bottom: -6px; }
.see, .btn { align-self: flex-start; }
</style>
