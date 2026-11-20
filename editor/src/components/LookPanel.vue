<script setup>
// The inspector's Look key (a scene's; the Look workspace opens it): the scene's look (engine/scene/look.js) on keys and
// faders. Its sky (none, one colour, painted, physical: three's Sky, the sun where the scene's sun is), the light all
// round it from an HDRI (the engine's or the project's content/hdri/), its fog, and its night (stars, a moon,
// fireflies; the Night fader previews it, not saved). Each number with a diamond: a key of it at the playhead (a
// timeline track "look"). The view shows all of it in the Look workspace; the HDRI's light everywhere.
// Phase 7: looks to start from (the engine's presets and the project's content/looks/, applied into the scene; the
// scene's own saved as one), its shadows (soft, under people, wide), its lamps, how dark it opens, its quality.
import { computed, ref, onMounted } from "vue";
import { state, batch } from "../store.js";
import * as A from "../actions.js";
import * as api from "../api.js";
import { lookOf, lookValue, SKY_KINDS, HDRIS, SKY_DEFAULTS, FOG_DEFAULTS, NIGHT_DEFAULTS, ENVIRONMENT_DEFAULTS, SHADOW_DEFAULTS, LOOK_PRESETS, QUALITIES } from "@engine/scene/look.js";

const raw = computed(() => (state.version, state.scene?.look || {}));
const look = computed(() => (state.version, lookOf(state.scene)));
const skyKind = computed(() => look.value.sky?.kind || "none");
const fogKind = computed(() => (!look.value.fog ? "none" : look.value.fog.density !== undefined ? "density" : "distance"));
const keyed = computed(() => !!state.scene?.timeline);

// the project's own HDRIs (content/hdri/)
const own = ref([]), ownLooks = ref([]);
const loadLooks = async () => { try { ownLooks.value = await api.getLooks(); } catch { ownLooks.value = []; } };
onMounted(async () => { try { own.value = await api.getHdris(); } catch { own.value = []; } loadLooks(); });
// looks to start from: the engine's and the project's (content/looks/)
const presets = computed(() => [...LOOK_PRESETS, ...ownLooks.value.map((l) => ({ ...l, icon: l.icon || "star", own: true }))]);
const preset = computed(() => look.value.preset);
const presetTip = (p) => `${p.label}: its sky, sun, fog, shadows and lamps, written into the scene (change any of it after)${p.own ? " · the project's" : ""}`;
async function saveAsLook() {
  const label = prompt("A name for this look (it's saved in the project's content/looks/)", presets.value.find((p) => p.id === preset.value)?.label || "My look");
  if (await A.saveLookPreset(label)) loadLooks();
}
const shadows = computed(() => look.value.shadows);
const setShadows = (patch) => A.setSceneLook("shadows", patch);
const wideOf = computed(() => { const w = shadows.value?.wide; return w === true ? "on" : w === false ? "off" : "auto"; });
const lamps = computed(() => look.value.lamps);
const QUALITY_ICON = { auto: "wand", low: "smartphone", medium: "tablet", high: "monitor" };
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
const seeIt = () => { state.look = true; };
</script>

<template>
  <section class="lookpanel">
    <div class="head"><Icon name="cloud-sun" :size="14" /> Look <small>{{ state.scene?.look ? "its own" : "none: the page's background" }}</small></div>
    <button v-if="!state.look" class="btn see" title="The Look workspace: the scene as its page shows it" @click="seeIt"><Icon name="monitor" :size="13" /> See it as its page shows it</button>

    <!-- looks to start from -->
    <h3><Icon name="swatch-book" :size="13" /> Start from <small>{{ preset ? presets.find((p) => p.id === preset)?.label || preset : "a look" }}</small></h3>
    <div class="keys k3 presets">
      <button v-for="p in presets" :key="p.id" class="tkey" :class="{ on: preset === p.id }" :title="presetTip(p)" @click="A.applyLookPreset(p)"><Icon :name="p.icon" :size="15" />{{ p.label }}</button>
    </div>
    <button class="btn small" :disabled="!state.scene?.look && !state.scene?.lighting" title="This scene's look and light, as one of the project's looks (content/looks/)" @click="saveAsLook"><Icon name="save" :size="12" /> Save as a look…</button>

    <!-- the sky -->
    <h3><Icon name="cloud" :size="13" /> Sky</h3>
    <div class="keys">
      <button class="tkey" :class="{ on: skyKind === 'none' }" title="None: the page's own background" @click="setSky('none')"><Icon name="circle-off" :size="15" />None</button>
      <button v-for="k in SKY_KINDS" :key="k.id" class="tkey" :class="{ on: skyKind === k.id }" :title="k.label" @click="setSky(k.id)"><Icon :name="k.icon" :size="15" />{{ k.label.replace('One colour', 'Colour') }}</button>
    </div>
    <div v-if="look.sky" class="grid">
      <template v-if="look.sky.kind === 'color'">
        <label>Colour</label><input type="color" :value="look.sky.color" aria-label="The sky's colour" @change="A.setSceneLook('sky', { color: $event.target.value.toUpperCase() })">
      </template>
      <template v-if="look.sky.kind === 'painted'">
        <label>Top</label><input type="color" :value="look.sky.top" aria-label="The sky's colour high up" @change="A.setSceneLook('sky', { top: $event.target.value.toUpperCase() })">
        <label>Horizon</label><input type="color" :value="look.sky.horizon" aria-label="The sky's colour at the horizon" @change="A.setSceneLook('sky', { horizon: $event.target.value.toUpperCase() })">
        <label>Below</label><input type="color" :value="look.sky.ground" aria-label="Under the horizon" @change="A.setSceneLook('sky', { ground: $event.target.value.toUpperCase() })">
      </template>
      <template v-if="look.sky.kind === 'physical'">
        <label>Haze</label><div class="row"><Fader :value="look.sky.haze" :min="0" :max="1" :step="0.05" label="Haze" @change="(v) => A.setSceneLook('sky', { haze: v })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('sky.haze')"><Icon name="diamond" :size="12" /></button></div>
      </template>
      <template v-if="look.sky.kind !== 'color'">
        <label>Clouds</label><div class="row"><Fader :value="look.sky.clouds" :min="0" :max="1" :step="0.05" label="Clouds" @change="(v) => A.setSceneLook('sky', { clouds: v })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('sky.clouds')"><Icon name="diamond" :size="12" /></button></div>
      </template>
    </div>
    <p v-if="look.sky?.kind === 'physical'" class="hint">Its sun is where the scene's sun is (the Sun key): sky and shadows agree.</p>

    <!-- the light all round: an HDRI -->
    <h3><Icon name="globe" :size="13" /> Light all round <small>an HDRI</small></h3>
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
        <label>Behind</label><label class="check"><input type="checkbox" :checked="look.environment.background" @change="A.setSceneLook('environment', { background: $event.target.checked || undefined })"> as the sky</label>
        <template v-if="look.environment.background">
          <label>Blur</label><div class="row"><Fader :value="look.environment.blur" :min="0" :max="1" :step="0.05" label="Blur" @change="(v) => A.setSceneLook('environment', { blur: v || undefined })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('environment.blur')"><Icon name="diamond" :size="12" /></button></div>
        </template>
      </template>
    </div>

    <!-- fog -->
    <h3><Icon name="cloud-fog" :size="13" /> Fog</h3>
    <div class="keys k3">
      <button class="tkey" :class="{ on: fogKind === 'none' }" @click="setFog('none')"><Icon name="circle-off" :size="15" />None</button>
      <button class="tkey" :class="{ on: fogKind === 'distance' }" title="From a distance on, thicker till it hides everything" @click="setFog('distance')"><Icon name="move-horizontal" :size="15" />Far</button>
      <button class="tkey" :class="{ on: fogKind === 'density' }" title="Everywhere, thicker with distance" @click="setFog('density')"><Icon name="cloud-fog" :size="15" />Thick</button>
    </div>
    <div v-if="look.fog" class="grid">
      <template v-if="fogKind === 'distance'">
        <label>From</label><div class="row"><Fader :value="look.fog.near" :min="0" :max="200" :step="1" unit="m" label="Fog from" @change="(v) => A.setSceneLook('fog', { near: v })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('fog.near')"><Icon name="diamond" :size="12" /></button></div>
        <label>Hidden at</label><div class="row"><Fader :value="look.fog.far" :min="1" :max="400" :step="1" unit="m" label="Fog hides all at" @change="(v) => A.setSceneLook('fog', { far: Math.max(v, look.fog.near + 1) })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('fog.far')"><Icon name="diamond" :size="12" /></button></div>
      </template>
      <template v-else>
        <label>Density</label><div class="row"><Fader :value="look.fog.density" :min="0" :max="0.2" :step="0.002" label="Fog density" @change="(v) => A.setSceneLook('fog', { density: v })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('fog.density')"><Icon name="diamond" :size="12" /></button></div>
      </template>
      <label>Colour</label>
      <div class="row">
        <input type="color" :value="look.fog.color || '#DCEBF2'" :class="{ auto: !look.fog.color }" aria-label="The fog's colour" @change="A.setSceneLook('fog', { color: $event.target.value.toUpperCase() })">
        <button class="btn small" :class="{ on: !look.fog.color }" title="The sky's horizon colour" @click="A.setSceneLook('fog', { color: undefined })">The sky's</button>
      </div>
    </div>

    <!-- night -->
    <h3><Icon name="moon-star" :size="13" /> Night</h3>
    <div class="grid">
      <label title="A preview: how dark it is in the view (not saved; pages: the time of day)">Preview</label><Fader :value="state.lit.night" :min="0" :max="1" :step="0.05" label="Night preview" @change="setNight" />
      <template v-if="look.night">
        <label>Stars</label><div class="row"><Fader :value="look.night.stars" :min="0" :max="1" :step="0.05" label="Stars" @change="(v) => A.setSceneLook('night', { stars: v === NIGHT_DEFAULTS.stars ? undefined : v })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('night.stars')"><Icon name="diamond" :size="12" /></button></div>
        <label>Moon</label><label class="check"><input type="checkbox" :checked="look.night.moon" @change="A.setSceneLook('night', { moon: $event.target.checked ? undefined : false })"> a moon</label>
        <label>Fireflies</label><div class="row"><Fader :value="look.night.fireflies" :min="0" :max="120" :step="1" label="Fireflies" @change="(v) => A.setSceneLook('night', { fireflies: v || undefined })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('night.fireflies')"><Icon name="diamond" :size="12" /></button></div>
      </template>
    </div>
    <p v-if="!look.night" class="hint">Stars, a moon and fireflies come with a sky or an HDRI.</p>
    <div class="grid">
      <label title="How dark it is when its page opens (a page's time of day changes it after)">Opens</label>
      <div class="row">
        <Fader :value="look.dark ?? 0" :min="0" :max="1" :step="0.05" label="Dark when it opens" @change="(v) => { A.setLookValue('dark', v || undefined); state.lit.night = v; }" />
        <button v-if="keyed && look.dark !== null" class="kb" title="A key of it at the playhead" @click="key('dark')"><Icon name="diamond" :size="12" /></button>
      </div>
    </div>

    <!-- shadows -->
    <h3><Icon name="sun-dim" :size="13" /> Shadows</h3>
    <div class="grid">
      <label>Own</label><label class="check"><input type="checkbox" :checked="!!shadows" @change="A.setSceneLook('shadows', $event.target.checked ? { soft: SHADOW_DEFAULTS.soft } : null, $event.target.checked ? 'shadows of its own' : 'shadows as usual')"> soft, round the scene</label>
      <template v-if="shadows">
        <label>Soft</label><div class="row"><Fader :value="shadows.soft" :min="0" :max="1" :step="0.05" label="Shadows soft" @change="(v) => setShadows({ soft: v })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('shadows.soft')"><Icon name="diamond" :size="12" /></button></div>
        <label title="A soft dark spot under each character, where they stand">Under</label><div class="row"><Fader :value="shadows.contact" :min="0" :max="1" :step="0.05" label="Shadows under people" @change="(v) => setShadows({ contact: v || undefined })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('shadows.contact')"><Icon name="diamond" :size="12" /></button></div>
        <label title="The sun's shadows sharp across a big island: two cascades (not on phones)">Wide</label>
        <select :value="wideOf" aria-label="Wide shadows" @change="setShadows({ wide: { on: true, off: false, auto: undefined }[$event.target.value] })">
          <option value="auto">For a big scene</option><option value="on">Always</option><option value="off">Never</option>
        </select>
      </template>
    </div>

    <!-- lamps -->
    <h3><Icon name="lamp" :size="13" /> Lamps <small>every one in the scene</small></h3>
    <div class="grid">
      <label>Power</label><div class="row"><Fader :value="lamps?.power ?? 1" :min="0" :max="4" :step="0.05" unit="×" label="Lamps' power" @change="(v) => A.setSceneLook('lamps', { power: v === 1 ? undefined : v })" /><button v-if="keyed && lamps" class="kb" title="A key of it at the playhead" @click="key('lamps.power')"><Icon name="diamond" :size="12" /></button></div>
      <label>Colour</label>
      <div class="row">
        <input type="color" :value="lamps?.color || '#FFE2B0'" :class="{ auto: !lamps?.color }" aria-label="The lamps' colour" @change="A.setSceneLook('lamps', { color: $event.target.value.toUpperCase() })">
        <button class="btn small" :class="{ on: !lamps?.color }" title="Each lamp its own colour" @click="A.setSceneLook('lamps', { color: undefined })">Their own</button>
      </div>
    </div>

    <!-- quality -->
    <h3><Icon name="gauge" :size="13" /> Quality <small>the most its page draws at</small></h3>
    <div class="keys">
      <button v-for="q in QUALITIES" :key="q" class="tkey" :class="{ on: (look.quality || 'auto') === q }" :title="q === 'auto' ? 'As the device can (phones: low)' : q" @click="A.setLookValue('quality', q === 'auto' ? undefined : q)"><Icon :name="QUALITY_ICON[q]" :size="15" />{{ q[0].toUpperCase() + q.slice(1) }}</button>
    </div>
    <button v-if="state.scene?.look" class="btn" title="No look: the page's background, no fog" @click="A.setSceneProp('look', undefined)"><Icon name="rotate-ccw" :size="13" /> No look</button>
  </section>
</template>

<style scoped>
.lookpanel { display: flex; flex-direction: column; gap: 10px; padding: 12px; overflow: auto; }
.head { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; color: var(--ink-2); }
.head small { margin-left: auto; font-weight: 500; color: var(--ink-3); }
h3 { display: flex; align-items: center; gap: 6px; margin: 6px 0 0; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-2); }
h3 small { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-3); }
.keys { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.keys.k3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.presets .tkey { font-size: 10px; padding: 7px 2px; text-align: center; }
.tkey { display: grid; justify-items: center; gap: 3px; padding: 7px 0; border: 0; border-radius: 10px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10.5px; font-weight: 600; cursor: pointer; min-width: 0; }
.tkey.on { background: var(--cap); color: var(--cap-ink); box-shadow: var(--cap-shadow); }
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
.btn.on { background: var(--cap); color: var(--cap-ink); }
.hint { margin: 0; font-size: 11px; color: var(--ink-3); }
.see, .btn { align-self: flex-start; }
</style>
