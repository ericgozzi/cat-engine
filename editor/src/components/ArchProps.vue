<script setup>
// The settings of a column (where, round or square, how thick, how high: up to the floor above, or its own), a beam (its
// ends, how wide and deep, how high: under the floor above, or its own), a terrace (how high, the side its steps go down,
// its railing, its colour), a pool (its water's and its edge's colours, a ladder) or a garden bed (how high, plants, its
// frame's colour). Its screen on top (ArchScope.vue), then keys, faders, knobs and swatches. Part of the properties
// panel, in the Architecture mode (engine/scene/outdoor.js builds them).
import { computed } from "vue";
import { state } from "../store.js";
import * as A from "../actions.js";
import { floorHeight, polygonArea } from "@engine/scene/data.js";
import ArchScope from "./ArchScope.vue";

const sel = computed(() => state.sel);
const KEY = { column: "columns", beam: "beams", terrace: "terraces", pool: "pools", bed: "beds" };
const LABEL = { column: ":landmark: Column", beam: ":minus: Beam", terrace: ":rectangle: Terrace", pool: ":pool: Pool", bed: ":flower: Garden bed" };
const x = computed(() => (state.version, state.scene?.[KEY[sel.value?.kind]]?.[sel.value.i] || null));
const floors = computed(() => (state.version, A.floorsOf(state.scene)));
const floorOf = (o) => o?.level ?? floors.value.find((f) => f.ground)?.id;
const floorOpts = computed(() => floors.value.map((f) => ({ id: f.id, label: f.label, icon: f.ground ? "layers" : "layers-2" })));
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) ? Math.round(v * 100) / 100 : undefined; };
const set = (patch, what) => A.setArch(sel.value.kind, sel.value.i, patch, what);
const upTo = computed(() => Math.round(floorHeight(state.scene, x.value?.level) * 100) / 100);
const area = computed(() => (x.value?.points ? polygonArea(x.value.points).toFixed(1) : null));
// a terrace's steps: on which side (its corners in order: side 1 from the first to the second), or none
const stepSides = computed(() => [{ id: "", label: "None" }, ...(x.value?.points || []).map((_, k) => ({ id: k, label: String(k + 1), tip: `Side ${k + 1}` }))]);
const SHAPES = [{ id: "round", icon: "circle", label: "Round" }, { id: "square", icon: "square", label: "Square" }];
const P = {
  column: ["#ECE7DE", "#FFFFFF", "#C9C2B6", "#8A8278", "#3E4148", "#8A6A4A"],
  beam: ["#8A6A4A", "#5E4632", "#C08A5B", "#ECE7DE", "#3E4148"],
  terrace: ["#B98A5E", "#8C5E3C", "#D2C6B6", "#9A948A", "#E3DCD0"],
  water: ["#3FA7D6", "#2E86AB", "#5BC0BE", "#7FB8D6", "#1D5F87"],
  edge: ["#D9D2C5", "#F2EFE8", "#B8B1A6", "#8A8278"],
  bed: ["#8A6A4A", "#5E4632", "#9A948A", "#C9B79C", "#3E4148"],
};
const DEF = { column: "#ECE7DE", beam: "#8A6A4A", terrace: "#B98A5E", bed: "#8A6A4A" };
</script>

<template>
  <template v-if="x">
    <h2><Label :text="`${LABEL[sel.kind]} ${sel.i + 1}`" /> <small v-if="area" class="kind">{{ area }} m²</small></h2>
    <ArchScope :sel="sel" />
    <div class="ctl">
      <div v-if="floors.length > 1" class="r"><span class="l">Floor</span><Seg :value="floorOf(x)" :options="floorOpts" label="Floor" @change="(id) => A.moveToFloor(sel, id)" /></div>

      <!-- a column -->
      <template v-if="sel.kind === 'column'">
        <div class="r"><span class="l">Shape</span><Seg :value="x.shape || 'round'" :options="SHAPES" label="Shape" @change="(v) => set({ shape: v === 'round' ? undefined : 'square' })" /></div>
        <div class="knobs">
          <RingKnob :value="x.size ?? 0.3" :min="0.05" :max="1.2" :step="0.01" color="#FF7A45" label="thick m" @change="(v) => set({ size: v })" />
        </div>
        <div class="r"><span class="l" /><Toggle :value="x.h === undefined" :label="`Up to the floor above (${upTo} m)`" @change="(v) => set({ h: v ? undefined : upTo })" /></div>
        <div v-if="x.h !== undefined" class="r"><span class="l">High</span><Fader :value="x.h" :min="0.2" :max="10" :step="0.05" unit="m" label="High" @change="(v) => set({ h: v })" /></div>
      </template>

      <!-- a beam -->
      <template v-if="sel.kind === 'beam'">
        <div class="r"><span class="l">Wide</span><Fader look="slot" :value="(x.size || [0.2, 0.25])[0]" :min="0.05" :max="1" :step="0.01" unit="m" color="#FF7A45" label="Wide" @change="(v) => set({ size: [v, (x.size || [0.2, 0.25])[1]] })" /></div>
        <div class="r"><span class="l">Deep</span><Fader look="slot" :value="(x.size || [0.2, 0.25])[1]" :min="0.05" :max="1.5" :step="0.01" unit="m" color="#FF7A45" label="Deep" @change="(v) => set({ size: [(x.size || [0.2, 0.25])[0], v] })" /></div>
        <div class="r"><span class="l" /><Toggle :value="x.y === undefined" :label="`Under the floor above (${upTo} m)`" @change="(v) => set({ y: v ? undefined : upTo })" /></div>
        <div v-if="x.y !== undefined" class="r"><span class="l" title="Its top, from its floor">Top at</span><Fader :value="x.y" :min="0.2" :max="10" :step="0.05" unit="m" label="Top at" @change="(v) => set({ y: v })" /></div>
      </template>

      <!-- a terrace -->
      <template v-if="sel.kind === 'terrace'">
        <div class="r"><span class="l">High</span><Fader :value="x.height ?? 0.6" :min="0.05" :max="3" :step="0.05" unit="m" label="High" @change="(v) => set({ height: v })" /></div>
        <div class="r col"><span class="l" title="The side its steps go down from (side 1: from the first corner to the second)">Steps</span><Seg :value="x.steps ?? ''" :options="stepSides" label="Steps on side" @change="(v) => set({ steps: v === '' ? undefined : v })" /></div>
        <div class="r"><span class="l" /><Toggle :value="x.railing !== false" label="Railing" @change="(v) => set({ railing: v ? undefined : false })" /></div>
      </template>

      <!-- a pool -->
      <template v-if="sel.kind === 'pool'">
        <div class="r"><span class="l">Water</span><Swatches :value="x.color || '#3FA7D6'" :palette="P.water" label="Water colour" @change="(c) => set({ color: c })" /></div>
        <div class="r"><span class="l">Edge</span><Swatches :value="x.edge || '#D9D2C5'" :palette="P.edge" label="Edge colour" @change="(c) => set({ edge: c })" /></div>
        <div class="r"><span class="l" /><Toggle :value="x.ladder !== false" label="A ladder" @change="(v) => set({ ladder: v ? undefined : false })" /></div>
      </template>

      <!-- a garden bed -->
      <template v-if="sel.kind === 'bed'">
        <div class="r"><span class="l">High</span><Fader :value="x.height ?? 0.4" :min="0.1" :max="1.5" :step="0.05" unit="m" label="High" @change="(v) => set({ height: v })" /></div>
        <div class="r"><span class="l" /><Toggle :value="x.plants !== false" label="Plants in it" @change="(v) => set({ plants: v ? undefined : false })" /></div>
      </template>

      <div v-if="sel.kind !== 'pool'" class="r"><span class="l">{{ sel.kind === "bed" ? "Frame" : "Colour" }}</span><Swatches :value="x.color || DEF[sel.kind]" :palette="P[sel.kind]" label="Colour" @change="(c) => set({ color: c })" /></div>
    </div>

    <template v-if="sel.kind === 'column'">
      <h2>Where</h2>
      <div class="grid xyz">
        <label>x</label><input type="number" step="0.05" :value="x.at[0]" @change="set({ at: [num($event), x.at[1]] })">
        <label>z</label><input type="number" step="0.05" :value="x.at[1]" @change="set({ at: [x.at[0], num($event)] })">
      </div>
    </template>
    <template v-if="sel.kind === 'beam'">
      <h2>Its ends</h2>
      <div class="grid ends">
        <span /><b>x</b><b>z</b>
        <label>from</label><input type="number" step="0.05" :value="x.a[0]" @change="set({ a: [num($event), x.a[1]] })"><input type="number" step="0.05" :value="x.a[1]" @change="set({ a: [x.a[0], num($event)] })">
        <label>to</label><input type="number" step="0.05" :value="x.b[0]" @change="set({ b: [num($event), x.b[1]] })"><input type="number" step="0.05" :value="x.b[1]" @change="set({ b: [x.b[0], num($event)] })">
      </div>
    </template>
    <p v-if="x.points" class="hint pad">Click a corner's dot in the view to move that corner. On hilly ground, the ground is made flat under it.</p>
    <div class="keys pad"><span class="sp" /><button class="btn small danger" title="Delete it (Del)" aria-label="Delete it" @click="A.removeArch(sel.kind, sel.i)"><Icon name="trash" /></button></div>
  </template>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 4px 8px; align-items: center; padding: 0 12px; }
.grid.xyz { grid-template-columns: 34px 1fr 38px 1fr; }
.grid.ends { grid-template-columns: 40px 1fr 1fr; }
.grid.ends b { font-size: 11px; color: var(--ink-2); text-align: center; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.pad { padding: 0 12px; margin: 6px 0; }
.ctl { display: grid; gap: 8px; padding: 2px 12px 8px; }
.r { display: flex; align-items: center; gap: 8px; min-width: 0; }
.r > :not(.l) { flex: 1; min-width: 0; }
.r.col { align-items: flex-start; }
.r.col .l { padding-top: 7px; }
.l { flex: none; width: 62px; font-size: 11px; font-weight: 600; color: var(--ink-2); }
.knobs { display: flex; justify-content: space-around; }
.keys { display: flex; gap: 5px; align-items: center; }
.keys.pad { margin: 8px 0 4px; }
.sp { flex: 1; }
.btn.small { padding: 3px 9px; font-size: 10.5px; }
</style>
