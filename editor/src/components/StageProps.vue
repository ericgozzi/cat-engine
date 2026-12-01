<script setup>
// The stage's settings, part of the properties panel: a camera (its name; its filters, FilterRack.vue; its screen, CameraScope.vue: where it is,
// where it looks, how wide it sees, perspective or iso, zoom; icon keys: from the view, through it, main, a key, a cut
// to it, copy, delete), the sun and the sky (where the sun is and what it shines at, their colours and
// power), or a light (point, spot, area: a panel, probe: a room's bounce light; where, its colour, power, reach; a spot's
// cone, a panel's size, and where they shine; a probe's room, baked again on Bake).
import { computed } from "vue";
import { state, select, tlOf } from "../store.js";
import * as A from "../actions.js";
import { view } from "../viewapi.js";
import { lightingOf, LIGHTING, CAMERA_FOV, camerasOf, mainCamera, lightType } from "@engine/index.js";
import { keyPicked } from "../commands.js";
import CameraScope from "./CameraScope.vue";
import LightScope from "./LightScope.vue";
import Nudge from "./Nudge.vue";
import FilterRack from "./FilterRack.vue";

const sel = computed(() => state.sel);
const ci = computed(() => sel.value?.i ?? 0);
const cam = computed(() => (sel.value?.kind === "camera" ? camerasOf(state.scene)[ci.value] || null : null));
const isMain = computed(() => !!cam.value && mainCamera(state.scene)?.name === cam.value.name);
const L = computed(() => lightingOf(state.scene));
const light = computed(() => (sel.value?.kind === "light" ? state.scene?.lights?.[sel.value.i] : null));
const keyed = computed(() => !!cam.value && !!tlOf()?.tracks?.some((tr) => tr.target === cam.value.name && tr.keys?.length));
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) ? Math.round(v * 100) / 100 : undefined; };
// one number of a point ([x, y, z]) changed
const withK = (p, k, e) => { const v = num(e); if (v === undefined) return null; const q = [...p]; q[k] = v; return q; };
const rename = (e) => {
  const v = e.target.value.trim();
  if (!/^[A-Za-z][\w-]*$/.test(v) || camerasOf(state.scene).some((c, j) => c.name === v && j !== ci.value)) { e.target.value = cam.value.name; return; }
  A.setCamera(ci.value, { name: v }, `renamed ${cam.value.name} to ${v}`);
};
const setSun = (key, k, e) => { const q = withK(L.value.sun[key], k, e); if (q) A.setLighting("sun", { [key]: q }); };
const setLightAt = (key, k, e) => { const q = withK(light.value[key], k, e); if (q) A.setLight(sel.value.i, { [key]: q }); };
const AXES = ["x", "y", "z"];
const kind = computed(() => (light.value ? lightType(light.value) : null));
</script>

<template>
  <!-- a camera -->
  <template v-if="sel.kind === 'camera' && cam">
    <h2><Icon name="camera" /> {{ cam.name }} <small class="kind"><Label :text="isMain ? ':star: the main camera' : 'a camera'" />{{ keyed ? " · keyed" : "" }}</small></h2>
    <div class="grid">
      <label>Name</label><input type="text" :value="cam.name" title="its track and the cuts find it by it" @change="rename">
    </div>
    <CameraScope :cam="cam" :main="isMain" :live="state.tl.cam === cam.name" :keyed="keyed" @change="(patch, what) => A.setCamera(ci, patch, what)" />
    <div class="camkeys">
      <button class="ck" title="This camera where the view is (Ctrl Alt 0)" aria-label="From the view" @click="A.cameraFromView(view.vp?.cameraPose(), ci)"><Icon name="scan" :size="15" /></button>
      <button class="ck" :class="{ on: state.tl.cam === cam.name }" :aria-pressed="state.tl.cam === cam.name" title="Look through it (0: the one that's live; Esc: back)" aria-label="Through it" @click="state.tl.cam = state.tl.cam === cam.name ? false : cam.name"><Icon name="eye" :size="15" /></button>
      <button class="ck" :class="{ on: isMain }" :aria-pressed="isMain" :disabled="isMain" title="The main camera: the one seen through (unless the cuts say otherwise), and the export's (Ctrl Numpad 0)" aria-label="Main" @click="A.setMainCamera(ci)"><Icon name="star" :size="15" /></button>
      <button v-if="tlOf()" class="ck" title="A key of it at the playhead, as it is now (I)" aria-label="Key it" @click="keyPicked()"><Icon name="diamond" :size="15" /></button>
      <button v-if="tlOf() && camerasOf(state.scene).length > 1" class="ck" title="From the playhead on, the scene is seen through this one (a cut, on the timeline)" aria-label="Cut to it here" @click="A.cutTo(cam.name, state.tl.t)"><Icon name="clapperboard" :size="15" /></button>
      <span class="sp" />
      <button class="ck" title="A copy (Ctrl D)" aria-label="Copy" @click="A.copyCamera(ci)"><Icon name="copy" :size="15" /></button>
      <button class="ck danger" title="Delete it, its keys and the cuts to it (Del)" aria-label="Delete" @click="A.removeCamera(ci)"><Icon name="trash" :size="15" /></button>
    </div>
    <FilterRack :cam="cam" :i="ci" />
  </template>

  <!-- the sun and the sky -->
  <template v-else-if="sel.kind === 'sun'">
    <h2><Icon name="sun" /> Sun <small class="kind">it casts the shadows</small></h2>
    <div class="grid vec">
      <span /><b v-for="a in AXES" :key="a">{{ a }}</b>
      <label>Where</label><input v-for="(a, k) in AXES" :key="a" type="number" step="0.5" :value="L.sun.at[k]" @change="setSun('at', k, $event)">
      <label>Shines at</label><input v-for="(a, k) in AXES" :key="a" type="number" step="0.5" :value="L.sun.look[k]" @change="setSun('look', k, $event)">
    </div>
    <div class="grid">
      <label>Colour</label><input type="color" :value="L.sun.color" @change="A.setLighting('sun', { color: $event.target.value.toUpperCase() })">
      <label>Power</label><Fader :value="Number(L.sun.power)" :color="L.sun.color" label="Sun power" :min="0" :max="6" :step="0.1" @change="(v) => A.setLighting('sun', { power: v })" />
    </div>
    <h2><Icon name="cloud-sun" /> Sky <small class="kind">a soft light all round</small></h2>
    <div class="grid">
      <label>Above</label><input type="color" :value="L.sky.color" @change="A.setLighting('sky', { color: $event.target.value.toUpperCase() })">
      <label>Below</label><input type="color" :value="L.sky.ground" title="the light from the ground" @change="A.setLighting('sky', { ground: $event.target.value.toUpperCase() })">
      <label>Power</label><Fader :value="Number(L.sky.power)" label="Sky power" :min="0" :max="4" :step="0.1" @change="(v) => A.setLighting('sky', { power: v })" />
    </div>
    <div class="actions">
      <button class="btn" :disabled="!state.scene?.lighting" title="The sun and the sky as the editor always had them" @click="A.setSceneProp('lighting', undefined)"><Icon name="rotate-ccw" /> As usual</button>
    </div>
    <p class="hint pad">Night: dim them both and make the sky blue ({{ LIGHTING.sky.ground }} below is the usual).</p>
  </template>

  <!-- a light -->
  <template v-else-if="light">
    <h2><Icon :name="kind.icon" /> {{ light.name || "Light" }} <small class="kind">{{ kind.note }}</small></h2>
    <div class="grid">
      <label>Name</label><input type="text" :value="light.name" title="its timeline keys find it by it" @change="A.setLight(sel.i, { name: $event.target.value.trim() })">
    </div>
    <LightScope :light="light" @change="(patch, what) => A.setLight(sel.i, patch, what)" @bake="view.vp?.bakeProbes()" />
    <h2>Where</h2>
    <Nudge no-turn :x="light.at[0]" :y="light.at[1]" :z="light.at[2]" :label="light.name || kind.label" @change="(v) => A.setLight(sel.i, { at: [v.x, v.y, v.z] }, 'where it is')" />
    <div v-if="kind.aims" class="grid vec">
      <span /><b v-for="a in AXES" :key="a">{{ a }}</b>
      <label>{{ kind.id === "area" ? "Faces" : "Shines at" }}</label><input v-for="(a, k) in AXES" :key="a" type="number" step="0.1" :value="light.look[k]" @change="setLightAt('look', k, $event)">
    </div>
    <div class="camkeys">
      <button v-if="tlOf()" class="ck" title="A key of where it is and its power at the playhead (I)" aria-label="Key it" @click="keyPicked()"><Icon name="diamond" :size="15" /></button>
      <span class="sp" />
      <button class="ck" title="A copy (Ctrl D)" aria-label="Copy" @click="A.copyLight(sel.i)"><Icon name="copy" :size="15" /></button>
      <button class="ck danger" title="Delete it (Del)" aria-label="Delete" @click="A.removeLight(sel.i)"><Icon name="trash" :size="15" /></button>
    </div>
  </template>
</template>

<style scoped>
.camkeys { display: flex; gap: 5px; padding: 2px 12px 10px; }
.camkeys .sp { flex: 1; }
.ck { display: grid; place-items: center; width: 34px; height: 32px; padding: 0; border: 0; border-radius: 8px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.ck.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.ck:disabled { cursor: default; }
.ck.danger { color: var(--red); }
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 4px 8px; align-items: center; padding: 0 12px; margin-bottom: 8px; }
.grid.vec { grid-template-columns: 70px repeat(3, 1fr); }
.grid.vec b { font-size: 11px; color: var(--ink-2); text-align: center; }
.grid.vec input { min-width: 0; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.range { display: flex; gap: 6px; align-items: center; }
.off { opacity: .4; pointer-events: none; }
.range input { flex: 1; min-width: 0; }
.range output { font-size: 12px; color: var(--ink-2); min-width: 38px; text-align: right; }
.check { justify-self: start; }
.pad { padding: 0 12px; margin: 6px 0; }
.actions { display: flex; gap: 8px; padding: 10px 12px 0; flex-wrap: wrap; }
.btn.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); border-color: transparent; }
</style>
