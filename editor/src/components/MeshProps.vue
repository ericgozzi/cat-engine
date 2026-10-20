<script setup>
// A mesh part's mesh (part of the properties panel): what it is, who else is it, ✏️ Edit shape and, while editing, the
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
</script>

<template>
  <div v-if="md" class="mesh" :class="{ editing }">
    <p class="head">{{ A.MESH_KINDS[md.kind] }} <code>{{ shared ? md.label || name : name }}</code>
      <small v-if="shared"> · shared (every asset with it)</small><small v-else-if="users > 1"> · {{ users }} parts here are it</small></p>

    <template v-if="!editing">
      <div class="row">
        <button v-if="!shared" class="btn" title="Tab" @click="A.editMesh(true)">✏️ Edit shape <kbd>Tab</kbd></button>
        <button v-if="shared || users > 1" class="btn" title="A copy of its mesh, just for this part: change it here only" @click="A.ownMesh(i)">⧉ Its own mesh</button>
      </div>
      <p v-if="shared" class="hint">A shared mesh changes everywhere: edit it in the 🧩 asset workshop, or make it this part's own.</p>
    </template>

    <template v-else-if="poly">
      <div class="seg">
        <button :class="{ on: !faces }" title="key 1" @click="A.setEmode('point')">• Points</button>
        <button :class="{ on: faces }" title="key 3" @click="A.setEmode('face')">▢ Faces</button>
      </div>
      <p class="hint">{{ counts.v }} points, {{ counts.f }} faces · {{ picked ? `${picked} picked` : "nothing picked" }}. Click to pick (<kbd>Shift</kbd>: more), then drag the arrows: <kbd>W</kbd> move, <kbd>R</kbd> turn, <kbd>S</kbd> size.</p>
      <div class="row">
        <button class="btn" title="Pull the picked faces out (new sides round them)" :disabled="!faces || !picked" @click="A.meshOp('extrude')">⇡ Extrude <kbd>E</kbd></button>
        <button class="btn" title="A smaller face inside each picked one" :disabled="!faces || !picked" @click="A.meshOp('inset')">⧈ Inset <kbd>I</kbd></button>
        <button class="btn" title="The picked points become one" :disabled="faces || picked < 2" @click="A.meshOp('merge')">⊕ Merge <kbd>M</kbd></button>
        <button class="btn" title="The picked faces (points: the faces they're in)" :disabled="!picked" @click="A.meshOp('delete')">🗑 Delete <kbd>X</kbd></button>
        <button class="btn" title="Cut the picked faces (or all) into four" @click="A.meshOp('subdivide')">✂ Subdivide</button>
        <button class="btn" title="Subdivide and round it all off (a cube becomes a pebble)" @click="A.meshOp('smooth')">🫧 Smooth all</button>
        <button class="btn" title="Turn the picked faces (or all) inside out: for faces you only see from behind" @click="A.meshOp('flip')">⇄ Flip</button>
        <button class="btn" title="Pick all / nothing" @click="A.meshOp('all')">☐ All <kbd>A</kbd></button>
      </div>
      <label class="check"><input v-model="state.mesh.sym" type="checkbox"> ⇋ Symmetry: left = right <small>(x = 0 the middle)</small></label>
      <label class="check"><input v-model="state.mesh.xray" type="checkbox"> 👁 X-ray: see and pick through it</label>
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
      <div class="row"><button class="btn" title="To model it further: its outline can't be drawn afterwards (Ctrl Z can)" @click="A.meshOp('bake')">🔨 Bake into points and faces</button></div>
    </template>

    <template v-if="!shared">
      <label class="check"><input type="checkbox" :checked="!!md.flat" @change="prop('flat', $event.target.checked)"> Faceted <small>(a low-poly look)</small></label>
      <label class="check"><input type="checkbox" :checked="!!md.double" @change="prop('double', $event.target.checked)"> Both sides show <small>(an open vase, a leaf)</small></label>
    </template>
    <div v-if="editing" class="row"><button class="btn primary" @click="A.editMesh(false)">✓ Done <kbd>Tab</kbd></button></div>
  </div>
</template>

<style scoped>
.mesh { margin: 10px 12px 0; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; display: grid; gap: 7px; font-size: 12px; }
.mesh.editing { border-color: var(--accent); background: var(--accent-soft); }
.head { margin: 0; font-weight: 600; }
.head small { color: var(--ink-2); font-weight: 400; }
.hint { margin: 0; }
.row { display: flex; gap: 5px; flex-wrap: wrap; }
.row .btn { padding: 3px 8px; font-size: 12px; }
.seg { display: inline-flex; background: var(--panel-2); border-radius: 999px; padding: 2px; justify-self: start; }
.seg button { border: 0; background: none; padding: 2px 10px; border-radius: 999px; font-weight: 600; cursor: pointer; color: var(--ink-2); }
.seg button.on { background: var(--panel); color: var(--ink); box-shadow: 0 1px 3px rgba(0,0,0,.15); }
.check { display: flex; gap: 6px; align-items: center; cursor: pointer; }
.check small { color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 80px 1fr; gap: 6px 8px; align-items: center; }
.grid label { font-weight: 600; color: var(--ink-2); }
</style>
