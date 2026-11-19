<script setup>
// A mesh part's mesh (part of the properties panel): what it is, who else is it, :pencil: Edit shape and, while editing, the
// tools: points or faces, extrude, inset, merge, delete, subdivide, smooth, flip, symmetry, X-ray (a poly mesh), or the
// outline's settings (a turned or cut-out one: sides, thickness, round edge, smooth curve) and Bake.
import { computed } from "vue";
import { state } from "../store.js";
import * as A from "../actions.js";

const props = defineProps({ i: { type: Number, required: true } });
const part = computed(() => state.scene.parts[props.i]);
const md = computed(() => A.meshOfPart(state.scene, part.value));
const name = computed(() => part.value.mesh);
const shared = computed(() => name.value?.startsWith("@"));
const users = computed(() => A.meshUsers(state.scene, name.value));
const editing = computed(() => state.mesh?.part === props.i);
const poly = computed(() => md.value?.kind === "poly");
const counts = computed(() => (poly.value ? { v: md.value.verts.length / 3, f: md.value.faces.length } : null));
const picked = computed(() => state.mesh?.sel.length || 0);
const faces = computed(() => state.mesh?.emode === "face");
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : undefined; };
const prop = (k, v) => A.setMeshProp(name.value, k, v);
const sculpt = computed(() => state.mesh?.emode === "sculpt");
const MODES = [["point", ":dot: Points", 1], ["edge", "─ Edges", 2], ["face", ":square: Faces", 3], ["sculpt", ":paintbrush: Sculpt", 4]];
const BRUSHES = [["pull", ":arrow-up: Pull"], ["push", ":arrow-down: Push"], ["smooth", ":audio-waveform: Smooth"], ["grab", ":hand-grab: Grab"]];
const share = () => { const label = prompt("A name for the shared mesh (every asset's library shows it), e.g. Leaf")?.trim(); if (label) A.shareMesh(props.i, label); };
</script>

<template>
  <div v-if="md" class="mesh" :class="{ editing }">
    <p class="head"><Label :text="A.MESH_KINDS[md.kind]" /> <code>{{ shared ? md.label || name : name }}</code>
      <small v-if="shared"> · shared (every asset with it)</small><small v-else-if="users > 1"> · {{ users }} parts here are it</small></p>

    <template v-if="!editing">
      <div class="row">
        <button v-if="!shared" class="btn" title="Tab" @click="A.editMesh(true)"><Icon name="pencil" /> Edit shape <kbd>Tab</kbd></button>
        <button v-if="shared || users > 1" class="btn" title="A copy of its mesh, just for this part: change it here only" @click="A.ownMesh(i)"><Icon name="copy" /> Its own mesh</button>
        <button v-if="!shared" class="btn" title="A file of its own in the shared meshes: every asset can have it (the library's Meshes)" @click="share"><Icon name="upload" /> Share</button>
      </div>
      <p v-if="shared" class="hint">A shared mesh changes everywhere: edit it in the <Icon name="puzzle" /> asset workshop, or make it this part's own.</p>
    </template>

    <template v-else-if="poly">
      <div class="seg">
        <button v-for="[m, t, k] in MODES" :key="m" :class="{ on: state.mesh.emode === m }" :title="`key ${k}`" @click="A.setEmode(m)">{{ t }}</button>
      </div>
      <template v-if="sculpt">
        <div class="seg">
          <button v-for="[b, t] in BRUSHES" :key="b" :class="{ on: state.mesh.brush === b }" @click="state.mesh.brush = b"><Label :text="t" /></button>
        </div>
        <div class="grid">
          <label>Brush size</label><span class="range"><input v-model.number="state.mesh.radius" type="range" min="0.005" max="0.3" step="0.005"><output>{{ Math.round(state.mesh.radius * 100) }} cm</output></span>
          <label>Strength</label><span class="range"><input v-model.number="state.mesh.strength" type="range" min="0.05" max="1" step="0.05"><output>{{ state.mesh.strength }}</output></span>
        </div>
        <p class="hint">Drag on the mesh to sculpt (<kbd>Alt</kbd>-drag or middle-drag: turn the view). Few points? <b>Subdivide</b> or <b>Smooth all</b> first: the brush moves points.</p>
      </template>
      <p v-else class="hint">{{ counts.v }} points, {{ counts.f }} faces · {{ picked ? `${picked} picked` : "nothing picked" }}. Click to pick (<kbd>Shift</kbd>: more, drag: a box), then drag the arrows (<kbd>G</kbd> move, <kbd>R</kbd> turn, <kbd>S</kbd> size).</p>
      <div class="row">
        <button class="btn" title="Pull the picked faces out (new sides round them)" :disabled="!faces || !picked" @click="A.meshOp('extrude')">⇡ Extrude <kbd>E</kbd></button>
        <button class="btn" title="A smaller face inside each picked one" :disabled="!faces || !picked" @click="A.meshOp('inset')">⧈ Inset <kbd>I</kbd></button>
        <button class="btn" title="The picked points (edges: their points) become one" :disabled="faces || sculpt || picked < (state.mesh.emode === 'edge' ? 1 : 2)" @click="A.meshOp('merge')">⊕ Merge <kbd>M</kbd></button>
        <button class="btn" title="The picked faces (points, edges: the faces they're in)" :disabled="!picked" @click="A.meshOp('delete')"><Icon name="trash" /> Delete <kbd>X</kbd></button>
        <button class="btn" title="Cut the picked faces (or all) into four" @click="A.meshOp('subdivide')"><Icon name="scissors" /> Subdivide</button>
        <button class="btn" title="Subdivide and round it all off (a cube becomes a pebble)" @click="A.meshOp('smooth')"><Icon name="egg" /> Smooth all</button>
        <button class="btn" title="Turn the picked faces (or all) inside out: for faces you only see from behind" @click="A.meshOp('flip')"><Icon name="arrow-right-left" /> Flip</button>
        <button class="btn" title="A new ring of edges round it, through the picked edge (on through the four-sided faces)" :disabled="sculpt || !(state.mesh.emode === 'edge' ? picked : state.mesh.emode === 'point' && picked === 2)" @click="A.meshOp('loopcut')">⫼ Loop cut <kbd>Ctrl R</kbd></button>
        <button class="btn" title="Pick all / nothing" :disabled="sculpt" @click="A.meshOp('all')"><Icon name="square-dashed" /> All <kbd>A</kbd></button>
      </div>
      <label class="check"><input v-model="state.mesh.sym" type="checkbox"> <Icon name="move-horizontal" /> Symmetry: left = right <small>(x = 0 the middle)</small></label>
      <label class="check"><input v-model="state.mesh.xray" type="checkbox"> <Icon name="eye" /> X-ray: see and pick through it</label>
      <label class="check"><input v-model="state.mesh.soft" type="checkbox"> ◎ Soft: the points nearby follow, less the further they are <kbd>O</kbd></label>
      <div v-if="state.mesh.soft" class="grid"><label>How far</label><span class="range"><input v-model.number="state.mesh.softRadius" type="range" min="0.01" max="0.5" step="0.01"><output>{{ Math.round(state.mesh.softRadius * 100) }} cm</output></span></div>
    </template>

    <template v-else>
      <p class="hint">Draw its outline in the panel over the view.</p>
      <div class="grid">
        <template v-if="md.kind === 'lathe'"><label>Sides</label><input type="number" min="3" max="48" step="1" :value="md.sides || 24" title="24 is round, 6 a hexagonal pot" @change="prop('sides', Math.max(3, Math.round(num($event) || 24)))"></template>
        <template v-else>
          <label>Thickness</label><input type="number" min="0.002" max="0.3" step="0.005" :value="md.depth ?? 0.04" @change="prop('depth', num($event))">
          <label>Round edge</label><input type="number" min="0" max="0.03" step="0.001" :value="md.bevel || 0" @change="prop('bevel', num($event) || undefined)">
        </template>
      </div>
      <label class="check"><input type="checkbox" :checked="!!md.curve" @change="prop('curve', $event.target.checked)"> Smooth curve through the points</label>
      <div class="row"><button class="btn" title="To model it further: its outline can't be drawn afterwards (Ctrl Z can)" @click="A.meshOp('bake')"><Icon name="hammer" /> Bake into points and faces</button></div>
    </template>

    <template v-if="!shared">
      <label class="check"><input type="checkbox" :checked="!!md.flat" @change="prop('flat', $event.target.checked)"> Faceted <small>(a low-poly look)</small></label>
      <label class="check"><input type="checkbox" :checked="!!md.double" @change="prop('double', $event.target.checked)"> Both sides show <small>(an open vase, a leaf)</small></label>
    </template>
    <div v-if="editing" class="row"><button class="btn primary" @click="A.editMesh(false)"><Icon name="check" /> Done <kbd>Tab</kbd></button></div>
  </div>
</template>

<style scoped>
.mesh { margin: 10px 12px 0; padding: 8px 10px; border: 1px solid var(--line); border-radius: 6px; display: grid; gap: 7px; font-size: 12px; }
.mesh.editing { border-color: var(--accent); background: var(--accent-soft); }
.head { margin: 0; font-weight: 600; }
.head small { color: var(--ink-2); font-weight: 400; }
.hint { margin: 0; }
.row { display: flex; gap: 5px; flex-wrap: wrap; }
.row .btn { padding: 3px 8px; font-size: 12px; }
.seg { display: inline-flex; background: var(--panel-3); border-radius: 4px; padding: 2px; justify-self: start; }
.seg button { border: 0; background: none; padding: 2px 8px; border-radius: 4px; font-weight: 600; cursor: pointer; color: var(--ink-2); white-space: nowrap; font-size: 12px; }
.seg button.on { background: var(--panel); color: var(--ink); box-shadow: 0 0 0 1px var(--line-2); }
.check { display: flex; gap: 6px; align-items: center; cursor: pointer; }
.check small { color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 74px minmax(0, 1fr); gap: 4px 8px; align-items: center; }
.grid label { font-weight: 600; color: var(--ink-2); }
.range { display: flex; gap: 6px; align-items: center; }
.range input { flex: 1; min-width: 0; }
.range output { flex: none; width: 40px; text-align: right; color: var(--ink-2); }
</style>
