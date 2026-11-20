<script setup>
// The stage's settings, part of the properties panel: a camera (its name, where it is, where it looks, how wide it
// sees; the main one or not; from the view; through it; its keys; a cut to it), the sun and the sky (where the sun is and what it shines at, their colours and
// power), or a light (point, spot, area: a panel, probe: a room's bounce light; where, its colour, power, reach; a spot's
// cone, a panel's size, and where they shine; a probe's room, baked again on Bake).
import { computed } from "vue";
import { state, select, tlOf } from "../store.js";
import * as A from "../actions.js";
import { view } from "../viewapi.js";
import { lightingOf, LIGHTING, CAMERA_FOV, camerasOf, mainCamera, LIGHT_TYPES, LIGHT_DEFAULTS, lightType } from "@engine/index.js";
import { keyPicked } from "../commands.js";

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
const setCam = (key, k, e) => { const q = withK(cam.value[key], k, e); if (q) A.setCamera(ci.value, { [key]: q }); };
const rename = (e) => {
  const v = e.target.value.trim();
  if (!/^[A-Za-z][\w-]*$/.test(v) || camerasOf(state.scene).some((c, j) => c.name === v && j !== ci.value)) { e.target.value = cam.value.name; return; }
  A.setCamera(ci.value, { name: v }, `renamed ${cam.value.name} to ${v}`);
};
const setSun = (key, k, e) => { const q = withK(L.value.sun[key], k, e); if (q) A.setLighting("sun", { [key]: q }); };
const setLightAt = (key, k, e) => { const q = withK(light.value[key], k, e); if (q) A.setLight(sel.value.i, { [key]: q }); };
const AXES = ["x", "y", "z"];
const kind = computed(() => (light.value ? lightType(light.value) : null));
const D = computed(() => LIGHT_DEFAULTS[kind.value?.id] || LIGHT_DEFAULTS.point);
const setSize = (k, e) => { const q = withK(light.value.size || D.value.size, k, e); if (q && q.every((x) => x > 0)) A.setLight(sel.value.i, { size: q }); };
const SIZE_AXES = ["width", "height", "depth"];
</script>

<template>
  <!-- a camera -->
  <template v-if="sel.kind === 'camera' && cam">
    <h2><Icon name="camera" /> {{ cam.name }} <small class="kind"><Label :text="isMain ? ':star: the main camera' : 'a camera'" />{{ keyed ? " · keyed" : "" }}</small></h2>
    <div class="grid">
      <label>Name</label><input type="text" :value="cam.name" title="its track and the cuts find it by it" @change="rename">
    </div>
    <div class="grid">
      <label title="Perspective: a fixed view, through a lens. Iso: flat, nothing gets smaller with distance, and fingers can still turn it">Type</label>
      <select :value="cam.projection || 'perspective'" @change="A.setCamera(ci, { projection: $event.target.value === 'perspective' ? '' : $event.target.value }, `${cam.name}: ${$event.target.value}`)"><option value="perspective">Perspective</option><option value="iso">Iso</option></select>
      <label title="How close: 2 is twice as close">Zoom</label>
      <input type="number" step="0.1" min="0.05" :value="cam.zoom ?? 1" @change="A.setCamera(ci, { zoom: num($event) === 1 ? '' : num($event) })">
    </div>
    <div class="grid vec">
      <span /><b v-for="a in AXES" :key="a">{{ a }}</b>
      <label>Where</label><input v-for="(a, k) in AXES" :key="a" type="number" step="0.1" :value="cam.at[k]" @change="setCam('at', k, $event)">
      <label>Looks at</label><input v-for="(a, k) in AXES" :key="a" type="number" step="0.1" :value="cam.look[k]" @change="setCam('look', k, $event)">
    </div>
    <div class="grid">
      <label title="how wide it sees (degrees, top to bottom): small = a long lens">Field</label>
      <Fader :value="Number(cam.fov ?? CAMERA_FOV)" :min="10" :max="90" :step="1" unit="°" :class="{ off: cam.projection === 'iso' }" @change="(v) => A.setCamera(ci, { fov: v === CAMERA_FOV ? undefined : v }, 'how wide it sees')" />
    </div>
    <div class="actions">
      <button class="btn" title="Ctrl Alt Numpad 0: this camera where the view is" @click="A.cameraFromView(view.vp?.cameraPose(), ci)"><Icon name="camera" /> From the view</button>
      <button class="btn" :class="{ on: state.tl.cam === cam.name }" title="Look through this one (Numpad 0: the one that's live)" @click="state.tl.cam = state.tl.cam === cam.name ? false : cam.name"><Icon name="eye" /> Through it</button>
      <button v-if="!isMain" class="btn" title="Ctrl Numpad 0: the one seen through (unless the cuts say otherwise), and the export's" @click="A.setMainCamera(ci)"><Icon name="star" /> Main</button>
    </div>
    <div v-if="tlOf()" class="actions">
      <button class="btn" title="I: a key of it at the playhead, as it is now" @click="keyPicked()"><Icon name="diamond" /> Key it</button>
      <button v-if="camerasOf(state.scene).length > 1" class="btn" title="From the playhead on, the scene is seen through this one (a cut, on the timeline)" @click="A.cutTo(cam.name, state.tl.t)"><Icon name="clapperboard" /> Cut to it here</button>
    </div>
    <div class="actions">
      <button class="btn" title="Ctrl D" @click="A.copyCamera(ci)"><Icon name="copy" /> Copy</button>
      <button class="btn danger" title="Del (its keys and the cuts to it too)" @click="A.removeCamera(ci)"><Icon name="trash" /> Delete</button>
    </div>
    <p class="hint pad">Drag it (or <kbd>G</kbd>), and the dot it looks at. On the timeline its keys move it (<kbd>I</kbd>, or <Icon name="circle-dot" /> Auto key); with several cameras, <Icon name="clapperboard" /> cuts choose which one is seen through, from when.</p>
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
      <label>Kind</label>
      <select :value="light.type || 'point'" @change="A.setLight(sel.i, { type: $event.target.value })">
        <option v-for="t in LIGHT_TYPES" :key="t.id" :value="t.id">{{ t.label }}: {{ t.note }}</option>
      </select>
      <template v-if="kind.id !== 'probe'"><label>Colour</label><input type="color" :value="light.color || D.color" @change="A.setLight(sel.i, { color: $event.target.value.toUpperCase() })"></template>
      <label>Power</label><Fader :value="Number(light.power ?? D.power)" :color="light.color || D.color" label="Power" :min="0" :max="kind.id === 'probe' ? 4 : 30" :step="kind.id === 'probe' ? 0.05 : 0.5" @change="(v) => A.setLight(sel.i, { power: v })" />
      <template v-if="kind.id === 'point' || kind.id === 'spot'"><label>Reach</label><Fader :value="Number(light.reach ?? 6)" :min="0.5" :max="20" :step="0.5" unit="m" @change="(v) => A.setLight(sel.i, { reach: v })" /></template>
      <template v-if="kind.id === 'area'">
        <label>Width</label><Fader :value="Number(light.width ?? D.width)" :min="0.1" :max="8" :step="0.05" unit="m" @change="(v) => A.setLight(sel.i, { width: v })" />
        <label>Height</label><Fader :value="Number(light.height ?? D.height)" :min="0.1" :max="8" :step="0.05" unit="m" @change="(v) => A.setLight(sel.i, { height: v })" />
      </template>
      <template v-if="light.type === 'spot'">
        <label>Cone</label><Fader :value="Number(light.angle ?? 35)" :min="5" :max="85" :step="1" unit="°" @change="(v) => A.setLight(sel.i, { angle: v })" />
        <label>Edge</label><Fader :value="Number(light.soft ?? 0.3)" :min="0" :max="1" :step="0.05" @change="(v) => A.setLight(sel.i, { soft: v })" />
      </template>
      <template v-if="kind.id !== 'probe'"><label>Shadows</label><input type="checkbox" class="check" :checked="!!light.shadow" :title="kind.id === 'area' ? 'it casts soft shadows (a soft spot on the panel carries part of its light; costs a little)' : 'it casts shadows (costs a little)'" @change="A.setLight(sel.i, { shadow: $event.target.checked || undefined })"></template>
    </div>
    <template v-if="kind.id === 'probe'">
      <div class="grid vec">
        <span /><b v-for="a in SIZE_AXES" :key="a">{{ a[0] }}</b>
        <label title="The room it lights: a box round where it is (m)">Room</label><input v-for="(a, k) in SIZE_AXES" :key="a" type="number" step="0.1" min="0.2" :value="(light.size || D.size)[k]" :aria-label="`The room's ${a}`" @change="setSize(k, $event)">
      </div>
      <p class="hint pad">The light bouncing round the room, baked from where it is (a probe every metre or so; not on phones). It fades out past its box.</p>
      <div class="actions"><button class="btn" title="Bake it again: the room as it is now" @click="view.vp?.bakeProbes()"><Icon name="refresh-cw" /> Bake again</button></div>
    </template>
    <div class="grid vec">
      <span /><b v-for="a in AXES" :key="a">{{ a }}</b>
      <label>Where</label><input v-for="(a, k) in AXES" :key="a" type="number" step="0.1" :value="light.at[k]" @change="setLightAt('at', k, $event)">
      <template v-if="kind.aims"><label>{{ kind.id === "area" ? "Faces" : "Shines at" }}</label><input v-for="(a, k) in AXES" :key="a" type="number" step="0.1" :value="light.look[k]" @change="setLightAt('look', k, $event)"></template>
    </div>
    <p class="hint pad">On the timeline: <kbd>I</kbd> keys where it is and its power (a track of its <b>power</b> fades it in and out).</p>
    <div class="actions">
      <button class="btn" title="Ctrl D" @click="A.copyLight(sel.i)"><Icon name="copy" /> Copy</button>
      <button class="btn danger" title="Del" @click="A.removeLight(sel.i)"><Icon name="trash" /> Delete</button>
    </div>
  </template>
</template>

<style scoped>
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
.btn.on { background: var(--accent-soft); border-color: var(--accent); }
</style>
