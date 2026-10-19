<script setup>
// The selected thing's settings: what it is, where (x, y, z, which way it faces), its asset's settings (colours, size,
// text…), and what it carries (spots, walking points, places). Nothing picked: the scene's own settings.
import { computed } from "vue";
import { state } from "../store.js";
import { setItem, setParam, setSceneProp, copyItem, removeItem } from "../actions.js";
import { LIBRARY, LIBRARY_BY_ID, paramsDef, paramsOf } from "@engine/index.js";

const item = computed(() => (state.sel?.kind === "item" ? state.scene?.layout?.[state.sel.i] : null));
const asset = computed(() => item.value && LIBRARY_BY_ID[item.value.asset]);
const defs = computed(() => (asset.value ? Object.entries(paramsDef(asset.value)) : []));
const values = computed(() => (asset.value ? paramsOf(asset.value, item.value) : {}));
const library = computed(() => LIBRARY.filter((a) => !a.wear));
const rooms = computed(() => Object.entries(state.scene?.rooms || {}));
const place = computed(() => (state.sel?.kind === "place" ? state.sel.name : null));
const placeData = computed(() => {
  if (!place.value) return null;
  const top = state.scene.places?.[place.value];
  if (top !== undefined) return { on: null, value: top };
  const it = (state.scene.layout || []).find((x) => x.places?.[place.value] !== undefined);
  return it ? { on: it.name, value: it.places[place.value] } : null;
});

const i = () => state.sel.i;
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : undefined; };
const deg = computed(() => Math.round(((item.value?.turn || 0) * 180) / Math.PI));
const setDeg = (e) => { const d = Number(e.target.value); if (Number.isFinite(d)) setItem(i(), { turn: Math.round(((d * Math.PI) / 180) * 1000) / 1000 }); };
const rename = (e) => {
  const v = e.target.value.trim();
  if (!/^[A-Za-z][\w-]*$/.test(v)) { e.target.value = item.value.name || ""; return; }
  if ((state.scene.layout || []).some((x, j) => j !== i() && x.name === v)) { e.target.value = item.value.name || ""; return; }
  setItem(i(), { name: v }, `renamed to ${v}`);
};
const paramValue = (def, e) => (def.type === "number" ? num(e) : def.type === "bool" ? e.target.checked : e.target.value);
const carried = computed(() => {
  const it = item.value || {};
  return [["🪑 spots", it.spots], ["• walking points", it.nodes], ["📍 places", it.places]].filter(([, v]) => v && Object.keys(v).length).map(([k, v]) => [k, Object.keys(v)]);
});
const opts = (def) => (def.options || []).map((o) => (typeof o === "object" ? o : { value: o, label: o }));
</script>

<template>
  <aside class="panel props">
    <!-- a placed thing -->
    <template v-if="item">
      <h2>{{ asset?.emoji }} {{ item.name || item.asset }}</h2>
      <div class="grid">
        <label>Name</label><input type="text" :value="item.name" @change="rename">
        <label>Thing</label>
        <select :value="item.asset" @change="setItem(i(), { asset: $event.target.value, p: undefined }, `now a ${$event.target.value}`)">
          <option v-for="a in library" :key="a.id" :value="a.id">{{ a.emoji }} {{ a.label }}</option>
        </select>
        <template v-if="rooms.length">
          <label>Room</label>
          <select :value="item.room || ''" @change="setItem(i(), { room: $event.target.value })">
            <option value="">—</option>
            <option v-for="[id, r] in rooms" :key="id" :value="id">{{ r.label || id }}</option>
          </select>
        </template>
      </div>
      <h2>Where</h2>
      <div class="grid xyz">
        <label>x</label><input type="number" step="0.05" :value="item.x" @change="setItem(i(), { x: num($event) ?? 0 })">
        <label>z</label><input type="number" step="0.05" :value="item.z" @change="setItem(i(), { z: num($event) ?? 0 })">
        <label>y</label><input type="number" step="0.05" :value="item.y || 0" title="raised (on a stand…)" @change="setItem(i(), { y: num($event) })">
        <label>turn °</label><input type="number" step="15" :value="deg" @change="setDeg">
      </div>
      <template v-if="defs.length">
        <h2>Settings</h2>
        <div class="grid">
          <template v-for="[key, def] in defs" :key="key">
            <label :title="key">{{ def.label || key }}</label>
            <input v-if="def.type === 'color'" type="color" :value="values[key]" @change="setParam(i(), key, $event.target.value.toUpperCase())">
            <select v-else-if="def.type === 'select'" :value="values[key]" @change="setParam(i(), key, $event.target.value)">
              <option v-for="o in opts(def)" :key="o.value" :value="o.value">{{ o.label }}</option>
            </select>
            <input v-else-if="def.type === 'bool'" type="checkbox" class="check" :checked="!!values[key]" @change="setParam(i(), key, paramValue(def, $event))">
            <input v-else-if="def.type === 'number'" type="number" :min="def.min" :max="def.max" :step="def.step || 0.05" :value="values[key]" @change="setParam(i(), key, paramValue(def, $event))">
            <input v-else type="text" :value="values[key]" @change="setParam(i(), key, $event.target.value)">
          </template>
        </div>
      </template>
      <template v-if="carried.length">
        <h2>It carries</h2>
        <p v-for="[k, names] in carried" :key="k" class="carried"><b>{{ k }}</b> {{ names.join(", ") }}</p>
        <p class="hint pad">These move and turn with it. People and the app use them by name.</p>
      </template>
      <div class="actions">
        <button class="btn" title="Ctrl D" @click="copyItem(i())">⧉ Copy</button>
        <button class="btn danger" title="Del" @click="removeItem(i())">🗑 Delete</button>
      </div>
    </template>

    <!-- a place -->
    <template v-else-if="place">
      <h2>📍 {{ place }}</h2>
      <p class="hint pad">{{ placeData?.on ? `A place on ${placeData.on}: it moves with it.` : "A place of the scene." }}
        The app puts something here by this name.</p>
      <pre class="value">{{ JSON.stringify(placeData?.value) }}</pre>
      <p class="hint pad">Moving places with the mouse comes next; for now, in the file.</p>
    </template>

    <!-- the scene -->
    <template v-else-if="state.scene">
      <h2>{{ state.scene.emoji }} The scene</h2>
      <div class="grid">
        <label>Id</label><code>{{ state.scene.id }}</code>
        <label>Name</label><input type="text" :value="state.scene.label" @change="setSceneProp('label', $event.target.value)">
        <label>Emoji</label><input type="text" :value="state.scene.emoji" @change="setSceneProp('emoji', $event.target.value)">
      </div>
      <h2>About</h2>
      <div class="pad"><textarea rows="3" :value="state.scene.about" @change="setSceneProp('about', $event.target.value)" /></div>
      <template v-if="state.scene.ground">
        <h2>Ground</h2>
        <div class="grid">
          <label>Shape</label>
          <select :value="state.scene.ground.shape || 'disc'" @change="setSceneProp('ground', { ...state.scene.ground, shape: $event.target.value })">
            <option v-for="sh in ['disc', 'hex', 'blob', 'square', 'long']" :key="sh">{{ sh }}</option>
          </select>
          <label>Colour</label>
          <input type="color" :value="state.scene.ground.color || '#8FBF6A'" @change="setSceneProp('ground', { ...state.scene.ground, color: $event.target.value.toUpperCase() })">
        </div>
      </template>
      <p class="hint pad">Click a thing in the view or the list to change it; pick something in the library below to place it.</p>
    </template>
  </aside>
</template>

<style scoped>
.props { border-left: 1px solid var(--line); padding-bottom: 20px; }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 6px 8px; align-items: center; padding: 0 12px; }
.grid.xyz { grid-template-columns: 22px 1fr 44px 1fr; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.check { justify-self: start; }
.pad { padding: 0 12px; margin: 4px 0; }
.carried { margin: 2px 12px; font-size: 12px; }
.actions { display: flex; gap: 8px; padding: 14px 12px 0; }
.value { margin: 6px 12px; padding: 8px; background: var(--panel-2); border-radius: 8px; font: 12px ui-monospace, Consolas, monospace; white-space: pre-wrap; }
</style>
