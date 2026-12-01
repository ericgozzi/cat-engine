<script setup>
// The inspector's Render key (a scene's): how its page draws it, apart from the sky (the Sun & sky key): its shadows
// (soft, under people, wide), every lamp's power and colour, and the most it draws at (quality). Each number with a
// diamond: a key of it at the playhead (a timeline track "look").
import { computed } from "vue";
import { state } from "../store.js";
import * as A from "../actions.js";
import { lookOf, lookValue, SHADOW_DEFAULTS, QUALITIES } from "@engine/scene/look.js";

const look = computed(() => (state.version, lookOf(state.scene)));
const keyed = computed(() => !!state.scene?.timeline);
const key = (prop) => A.keySceneLook(prop, lookValue(look.value, prop), state.tl.t);
const shadows = computed(() => look.value.shadows);
const setShadows = (patch) => A.setSceneLook("shadows", patch);
const wideOf = computed(() => { const w = shadows.value?.wide; return w === true ? "on" : w === false ? "off" : "auto"; });
const lamps = computed(() => look.value.lamps);
const QUALITY_ICON = { auto: "wand", low: "smartphone", medium: "tablet", high: "monitor" };
const toggleShadows = () => A.setSceneLook("shadows", shadows.value ? null : { soft: SHADOW_DEFAULTS.soft }, shadows.value ? "shadows as usual" : "shadows of its own");
</script>

<template>
  <section class="renderpanel">
    <div class="head"><Icon name="gauge" :size="14" /> Render</div>

    <h3><Icon name="sun-dim" :size="13" /> Shadows
      <button class="btn small" :class="{ on: !!shadows }" :aria-pressed="!!shadows" title="Soft shadows of its own, round the scene" @click="toggleShadows">{{ shadows ? "Its own" : "As usual" }}</button></h3>
    <div v-if="shadows" class="grid">
      <label>Soft</label><div class="row"><Fader :value="shadows.soft" :min="0" :max="1" :step="0.05" label="Shadows soft" @change="(v) => setShadows({ soft: v })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('shadows.soft')"><Icon name="diamond" :size="12" /></button></div>
      <label title="A soft dark spot under each character, where they stand">Under</label><div class="row"><Fader :value="shadows.contact" :min="0" :max="1" :step="0.05" label="Shadows under people" @change="(v) => setShadows({ contact: v || undefined })" /><button v-if="keyed" class="kb" title="A key of it at the playhead" @click="key('shadows.contact')"><Icon name="diamond" :size="12" /></button></div>
      <label title="The sun's shadows sharp across a big island: two cascades (not on phones)">Wide</label>
      <select :value="wideOf" aria-label="Wide shadows" @change="setShadows({ wide: { on: true, off: false, auto: undefined }[$event.target.value] })">
        <option value="auto">For a big scene</option><option value="on">Always</option><option value="off">Never</option>
      </select>
    </div>

    <h3><Icon name="lamp" :size="13" /> Lamps</h3>
    <div class="grid">
      <label>Power</label><div class="row"><Fader :value="lamps?.power ?? 1" :min="0" :max="4" :step="0.05" unit="×" label="Lamps' power" @change="(v) => A.setSceneLook('lamps', { power: v === 1 ? undefined : v })" /><button v-if="keyed && lamps" class="kb" title="A key of it at the playhead" @click="key('lamps.power')"><Icon name="diamond" :size="12" /></button></div>
      <label>Colour</label>
      <div class="row">
        <input type="color" :value="lamps?.color || '#FFE2B0'" :class="{ auto: !lamps?.color }" aria-label="The lamps' colour" @change="A.setSceneLook('lamps', { color: $event.target.value.toUpperCase() })">
        <button class="btn small" :class="{ on: !lamps?.color }" :aria-pressed="!lamps?.color" title="Each lamp its own colour" @click="A.setSceneLook('lamps', { color: undefined })">Their own</button>
      </div>
    </div>

    <h3><Icon name="monitor" :size="13" /> Quality</h3>
    <Rotary :value="look.quality || 'auto'" :options="QUALITIES.map((q) => ({ id: q, label: q[0].toUpperCase() + q.slice(1), icon: QUALITY_ICON[q], tip: q === 'auto' ? 'As the device can (phones: low)' : `The most its page draws at: ${q}` }))" label="Quality" :arc="200" :size="58" @change="(q) => A.setLookValue('quality', q === 'auto' ? undefined : q)" />
  </section>
</template>

<style scoped>
.renderpanel { display: flex; flex-direction: column; gap: 10px; padding: 12px; overflow: auto; }
.head { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; color: var(--ink-2); }
h3 { display: flex; align-items: center; gap: 6px; margin: 6px 0 0; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-2); }
h3 .btn { margin-left: auto; text-transform: none; letter-spacing: 0; }
.keys { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.tkey { display: grid; justify-items: center; gap: 3px; padding: 7px 0; border: 0; border-radius: 10px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10.5px; font-weight: 600; cursor: pointer; min-width: 0; }
.tkey.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.grid { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 6px 8px; align-items: center; }
.grid > label { font-size: 11px; color: var(--ink-2); }
.grid select { min-width: 0; }
.row { display: flex; align-items: center; gap: 6px; min-width: 0; }
.row > :first-child { flex: 1; min-width: 0; }
.kb { flex: none; display: grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.kb:hover { color: var(--active); }
input.auto { opacity: .55; }
.btn.small { padding: 2px 8px; font-size: 10.5px; flex: none; }
</style>
