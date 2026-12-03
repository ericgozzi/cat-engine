<script setup>
// :earth: The ground (ground mode), part of the properties panel: none or one; its shape (a preset, or :pencil: an outline drawn
// in the view), how big, the underside (an island's rock, or flat), what it's made of; :paintbrush: its painted areas (sand, a
// path, a pond: a material each); :mountain: the brush that sculpts its heights. engine/scene/ground.js builds it.
import { computed } from "vue";
import { plainLabel } from "../icons.js";
import { state } from "../store.js";
import * as A from "../actions.js";
import { GROUND_SIZES } from "@engine/index.js";
import MaterialPick from "./MaterialPick.vue";

const g = computed(() => state.scene?.ground || null);
const SHAPES = [["disc", ":circle: Round"], ["hex", ":shapes: Hexagon"], ["blob", ":cloud: Blob"], ["square", ":square: Square"], ["long", ":rectangle: Long"], ["outline", ":pencil: Drawn"]];
const size = computed(() => g.value?.size || GROUND_SIZES[g.value?.shape || "disc"] || GROUND_SIZES.square);
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null; };
const setSize = (k, e) => { const v = num(e); if (v === null) return; const s = [...size.value]; s[k] = v; A.setGround({ size: s }, "the ground's size"); };
// a preset: back from a drawn outline (it's kept: :pencil: Drawn has it again)
const setShape = (shape) => {
  if (shape === "outline" && !g.value.outline) { tool("outline"); return; }
  A.setGround({ shape }, `the ground: ${shape}`);
};
const heights = computed(() => Object.keys(g.value?.relief?.h || {}).length);
const tool = (t) => { state.draft = null; state.placing = null; state.tool = state.tool === t ? null : t; };
const BRUSHES = [["raise", ":mountain: Raise"], ["lower", ":arrow-down-to-line: Lower"], ["smooth", ":audio-waveform: Smooth"], ["flatten", ":rectangle: Level"]];
</script>

<template>
  <h2><Icon name="earth" /> The ground</h2>
  <div class="grid">
    <label>Ground</label>
    <span class="seg">
      <button :class="{ on: !g }" title="No ground: the scene floats on its own (rooms, a stage…)" @click="g && A.setGround(null)">None</button>
      <button :class="{ on: !!g }" title="A ground under the scene" @click="!g && A.setGround({ shape: 'disc', color: '#8FBF6A' }, 'a ground')">One</button>
    </span>
  </div>
  <template v-if="g">
    <div class="grid">
      <label>Shape</label>
      <select :value="g.shape || 'disc'" @change="setShape($event.target.value)">
        <option v-for="[id, label] in SHAPES" :key="id" :value="id">{{ plainLabel(label) }}</option>
      </select>
      <template v-if="g.shape !== 'outline'">
        <label title="metres, left to right × front to back">Size</label>
        <span class="two">
          <input type="number" min="0.5" step="0.5" :value="size[0]" title="width (m)" @change="setSize(0, $event)">×
          <input type="number" min="0.5" step="0.5" :value="size[1]" title="depth (m)" @change="setSize(1, $event)">
        </span>
      </template>
      <label title="What's under it: an island's rock, hanging in the air, or flat (ground on the ground)">Under</label>
      <span class="seg">
        <button :class="{ on: g.under !== 'flat' }" @click="A.setGround({ under: undefined }, 'rock under the ground')"><Icon name="mountain" /> Rock</button>
        <button :class="{ on: g.under === 'flat' }" @click="A.setGround({ under: 'flat' }, 'a flat ground')"><Icon name="rectangle" /> Flat</button>
      </span>
      <label>Made of</label>
      <MaterialPick :value="g.material || ''" none="— just a colour" :tint="g.color" @pick="(v) => A.setGround({ material: v || undefined }, 'what the ground is made of')" />
      <label>Colour</label>
      <input type="color" :value="g.color || '#8FBF6A'" @change="A.setGround({ color: $event.target.value.toUpperCase() }, 'the ground\'s colour')">
      <template v-if="!g.material">
        <label>Pattern</label>
        <select :value="g.tiles ? 'tiles' : g.planks ? 'planks' : ''" @change="A.setGround({ tiles: $event.target.value === 'tiles' || undefined, planks: $event.target.value === 'planks' || undefined }, 'the ground\'s pattern')">
          <option value="">— plain</option><option value="tiles">Tiles</option><option value="planks">Planks</option>
        </select>
      </template>
    </div>
    <div class="actions">
      <button class="btn" :class="{ on: state.tool === 'outline' }" title="Click its outline point by point in the view; the first point again (or Enter) closes it" @click="tool('outline')"><Icon name="pencil" /> Draw its outline</button>
    </div>
    <p v-if="state.tool === 'outline'" class="hint pad">Click round it in the view{{ state.draft?.length ? ` (${state.draft.length} so far)` : "" }}. The first point again, or <kbd>Enter</kbd>, closes it; <kbd>Esc</kbd> drops it.</p>

    <h2><Icon name="paintbrush" /> Painted areas <small class="kind">{{ g.paint?.length || 0 }}</small></h2>
    <div v-for="(p, k) in g.paint || []" :key="k" class="grid paint">
      <label>Area {{ k + 1 }}</label>
      <span class="row">
        <MaterialPick :value="p.material || ''" none="— a colour" :tint="p.color" @pick="(v) => A.setPaint(k, { material: v || undefined }, 'what an area is made of')" />
        <input type="color" :value="p.color || '#E3D2A8'" title="its colour" @change="A.setPaint(k, { color: $event.target.value.toUpperCase() }, 'an area\'s colour')">
        <button class="btn danger" title="Delete this area" @click="A.removePaint(k)"><Icon name="trash" /></button>
      </span>
    </div>
    <div class="actions">
      <button class="btn" :class="{ on: state.tool === 'paint' }" title="Click the area's outline point by point in the view; the first point again (or Enter) closes it" @click="tool('paint')"><Icon name="paintbrush" /> Paint an area</button>
    </div>
    <p v-if="state.tool === 'paint'" class="hint pad">Click round the area{{ state.draft?.length ? ` (${state.draft.length} so far)` : "" }}: it's sand to start with, pick what it's made of here after.</p>

    <h2><Icon name="mountain" /> Hills and dips <small class="kind">{{ heights ? `${heights} heights` : "flat" }}</small></h2>
    <div class="grid">
      <label>Brush</label>
      <span class="seg">
        <button v-for="[id, label] in BRUSHES" :key="id" :class="{ on: state.brush.kind === id }" @click="state.brush.kind = id; state.tool = 'sculpt'"><Label :text="label" /></button>
      </span>
      <label>Size</label>
      <span class="range"><input v-model.number="state.brush.radius" type="range" min="0.2" max="4" step="0.1"><output>{{ state.brush.radius }} m</output></span>
      <label>Strength</label>
      <span class="range"><input v-model.number="state.brush.strength" type="range" min="0.05" max="1" step="0.05"><output>{{ Math.round(state.brush.strength * 100) }} %</output></span>
    </div>
    <div class="actions">
      <button class="btn" :class="{ on: state.tool === 'sculpt' }" title="Then drag on the ground in the view" @click="tool('sculpt')"><Icon name="mountain" /> Sculpt</button>
      <button v-if="heights" class="btn" title="Every height back to 0" @click="A.flattenGround()"><Icon name="rectangle" /> Flatten all</button>
    </div>
    <p class="hint pad">{{ state.tool === "sculpt" ? "Drag on the ground: each stroke is one step to undo. Middle-drag turns the view." : "Things and people stand at their own height (y): put them on a hill by raising them." }}</p>
  </template>
  <p v-else class="hint pad">No ground: what's in the scene stands on nothing (fine for rooms, or a stage). <b>One</b> gives it a ground to shape.</p>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 4px 8px; align-items: center; padding: 0 12px; margin-bottom: 8px; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.two { display: flex; gap: 6px; align-items: center; color: var(--ink-2); }
.two input { min-width: 0; flex: 1; }
.row { display: flex; gap: 6px; align-items: center; min-width: 0; }
.row :deep(.pick) { flex: 1; min-width: 0; }
.row input[type=color] { width: 34px; flex: none; }
.seg { display: inline-flex; flex-wrap: wrap; border: 1px solid var(--line-2); border-radius: 4px; overflow: hidden; justify-self: start; }
.seg button { border: 0; border-right: 1px solid var(--line); background: var(--field); padding: 3px 8px; cursor: pointer; font-weight: 600; color: var(--ink-2); white-space: nowrap; }
.seg button:last-child { border-right: 0; }
.seg button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.range { display: flex; gap: 6px; align-items: center; }
.range input { flex: 1; min-width: 0; }
.range output { font-size: 12px; color: var(--ink-2); min-width: 38px; text-align: right; }
.pad { padding: 0 12px; margin: 6px 0; }
.actions { display: flex; gap: 8px; padding: 4px 12px 8px; flex-wrap: wrap; }
.btn.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); border-color: transparent; }
</style>
