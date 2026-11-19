<script setup>
// The settings of a column (where, round or square, how thick, how high: empty up to the floor above), a beam (its ends,
// how big, how high), a terrace (how high, its colour, which side the steps go down, its railing), a pool (its water's and
// its edge's colours, a ladder) or a garden bed (how high, its frame's colour, plants). Part of the properties panel, in
// the Architecture mode (engine/scene/outdoor.js builds them).
import { computed } from "vue";
import { state } from "../store.js";
import * as A from "../actions.js";
import { floorHeight } from "@engine/scene/data.js";

const sel = computed(() => state.sel);
const KEY = { column: "columns", beam: "beams", terrace: "terraces", pool: "pools", bed: "beds" };
const LABEL = { column: ":landmark: Column", beam: ":minus: Beam", terrace: ":rectangle: Terrace", pool: ":pool: Pool", bed: ":flower: Garden bed" };
const x = computed(() => state.scene?.[KEY[sel.value?.kind]]?.[sel.value.i] || null);
const floors = computed(() => (state.version, A.floorsOf(state.scene)));
const floorOf = (o) => o?.level ?? floors.value.find((f) => f.ground)?.id;
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) ? Math.round(v * 100) / 100 : undefined; };
const set = (patch, what) => A.setArch(sel.value.kind, sel.value.i, patch, what);
const upTo = computed(() => Math.round(floorHeight(state.scene, x.value?.level) * 100) / 100);
</script>

<template>
  <template v-if="x">
    <h2>{{ LABEL[sel.kind] }} {{ sel.i + 1 }}</h2>
    <div class="grid">
      <template v-if="floors.length > 1"><label>Floor</label><select :value="floorOf(x)" @change="A.moveToFloor(sel, $event.target.value)"><option v-for="f in floors" :key="f.id" :value="f.id">{{ f.label }}</option></select></template>

      <template v-if="sel.kind === 'column'">
        <label>x · z</label><span class="two"><input type="number" step="0.05" :value="x.at[0]" @change="set({ at: [num($event), x.at[1]] })"><input type="number" step="0.05" :value="x.at[1]" @change="set({ at: [x.at[0], num($event)] })"></span>
        <label>Shape</label><select :value="x.shape || 'round'" @change="set({ shape: $event.target.value === 'round' ? undefined : 'square' })"><option value="round">Round</option><option value="square">Square</option></select>
        <label>Thick</label><input type="number" step="0.05" min="0.05" :value="x.size ?? 0.3" @change="set({ size: num($event) })">
        <label title="Empty: up to the floor above">High</label><input type="number" step="0.05" min="0.2" :value="x.h ?? ''" :placeholder="`up to the floor above: ${upTo} m`" @change="set({ h: $event.target.value === '' ? undefined : num($event) })">
      </template>

      <template v-if="sel.kind === 'beam'">
        <label>From</label><span class="two"><input type="number" step="0.05" :value="x.a[0]" @change="set({ a: [num($event), x.a[1]] })"><input type="number" step="0.05" :value="x.a[1]" @change="set({ a: [x.a[0], num($event)] })"></span>
        <label>To</label><span class="two"><input type="number" step="0.05" :value="x.b[0]" @change="set({ b: [num($event), x.b[1]] })"><input type="number" step="0.05" :value="x.b[1]" @change="set({ b: [x.b[0], num($event)] })"></span>
        <label>Wide · deep</label><span class="two"><input type="number" step="0.02" min="0.05" :value="(x.size || [0.2, 0.25])[0]" @change="set({ size: [num($event), (x.size || [0.2, 0.25])[1]] })"><input type="number" step="0.02" min="0.05" :value="(x.size || [0.2, 0.25])[1]" @change="set({ size: [(x.size || [0.2, 0.25])[0], num($event)] })"></span>
        <label title="Its top, from its floor (empty: under the floor above)">Top at</label><input type="number" step="0.05" :value="x.y ?? ''" :placeholder="`under the floor above: ${upTo} m`" @change="set({ y: $event.target.value === '' ? undefined : num($event) })">
      </template>

      <template v-if="sel.kind === 'terrace'">
        <label>High</label><input type="number" step="0.05" min="0.05" :value="x.height ?? 0.6" @change="set({ height: num($event) })">
        <label title="The side the steps go down from (its corners in order: side 1 is from the first to the second)">Steps</label>
        <select :value="x.steps ?? ''" @change="set({ steps: $event.target.value === '' ? undefined : Number($event.target.value) })"><option value="">— none</option><option v-for="(p, k) in x.points" :key="k" :value="k">side {{ k + 1 }}</option></select>
        <label>Railing</label><input type="checkbox" class="check" :checked="x.railing !== false" @change="set({ railing: $event.target.checked ? undefined : false })">
      </template>

      <template v-if="sel.kind === 'pool'">
        <label>Water</label><input type="color" :value="x.color || '#3FA7D6'" @change="set({ color: $event.target.value.toUpperCase() })">
        <label>Edge</label><input type="color" :value="x.edge || '#D9D2C5'" @change="set({ edge: $event.target.value.toUpperCase() })">
        <label>Ladder</label><input type="checkbox" class="check" :checked="x.ladder !== false" @change="set({ ladder: $event.target.checked ? undefined : false })">
      </template>

      <template v-if="sel.kind === 'bed'">
        <label>High</label><input type="number" step="0.05" min="0.1" :value="x.height ?? 0.4" @change="set({ height: num($event) })">
        <label>Plants</label><input type="checkbox" class="check" :checked="x.plants !== false" @change="set({ plants: $event.target.checked ? undefined : false })">
      </template>

      <template v-if="sel.kind !== 'pool'"><label>Colour</label><input type="color" :value="x.color || { column: '#ECE7DE', beam: '#8A6A4A', terrace: '#B98A5E', bed: '#8A6A4A' }[sel.kind]" @change="set({ color: $event.target.value.toUpperCase() })"></template>
    </div>
    <p v-if="x.points" class="hint pad">Drag the arrows to move it; click a corner's dot to move that corner. On hilly ground, the ground is made flat under it.</p>
    <div class="actions"><button class="btn danger" title="Del" @click="A.removeArch(sel.kind, sel.i)"><Icon name="trash" /> Delete it</button></div>
  </template>
</template>

<style scoped>
.two { display: flex; gap: 4px; }
.two input { width: 0; flex: 1; }
</style>
