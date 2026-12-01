<script setup>
// One box of a material's graph (NodeGraph.vue), read left to right: its ways in on the left (each one not joined has
// its own value right there: a number, a colour), its title, its settings (a choice: which way, which kind), its ways
// out on the right. Changing a value changes the material (undoable); the preview follows.
import { computed } from "vue";
import { Handle, Position } from "@vue-flow/core";
import { NODE_KINDS } from "@engine/core/nodes.js";
import * as A from "../actions.js";

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const box = computed(() => props.data.box);
const K = computed(() => NODE_KINDS[box.value.kind] || { label: box.value.kind, icon: "help", ins: {}, outs: {} });
const ins = computed(() => Object.entries(K.value.ins || {}));
const outs = computed(() => Object.entries(K.value.outs || {}));
const opts = computed(() => Object.entries(K.value.opts || {}));
const joined = (name) => props.data.joined.has(name);
const value = (name, I) => box.value[name] ?? (typeof I.d === "function" ? undefined : I.d);
const setNum = (name, e) => { const v = Number(e.target.value); A.setMaterialNode(box.value.id, { [name]: Number.isFinite(v) ? v : undefined }); };
const TYPE_TIP = { float: "a number", color: "a colour", vec3: "a point or a direction (x, y, z)" };
</script>

<template>
  <div class="nbox" :class="[K.group, { picked: selected, bad: data.bad }]" :title="data.bad || K.note || ''">
    <header><Icon :name="K.icon" :size="13" /> {{ K.label }} <small>{{ box.id }}</small></header>
    <div v-for="[name, t] in outs" :key="`o-${name}`" class="row out">
      <span>{{ name }}</span>
      <Handle :id="name" type="source" :position="Position.Right" :class="t" :title="TYPE_TIP[t]" />
    </div>
    <div v-for="[name, O] in opts" :key="`s-${name}`" class="row">
      <label>{{ name }}</label>
      <select class="nodrag" :value="box[name] ?? O.d" @change="A.setMaterialNode(box.id, { [name]: $event.target.value === O.d ? undefined : $event.target.value })">
        <option v-for="o in O.options" :key="o" :value="o">{{ o }}</option>
      </select>
    </div>
    <div v-for="[name, I] in ins" :key="`i-${name}`" class="row in">
      <Handle v-if="!I.fixed" :id="name" type="target" :position="Position.Left" :class="I.type" :title="TYPE_TIP[I.type]" />
      <label>{{ I.label || name }}</label>
      <template v-if="!joined(name) || I.fixed">
        <small v-if="I.d === undefined" class="hint">as the material</small>
        <input v-else-if="I.type === 'float'" class="nodrag" type="number" step="0.05" :min="I.min" :max="I.max" :value="value(name, I)" @change="setNum(name, $event)">
        <input v-else-if="I.type === 'color'" class="nodrag" type="color" :value="value(name, I) || '#808080'" @change="A.setMaterialNode(box.id, { [name]: $event.target.value.toUpperCase() })">
        <small v-else class="hint">{{ typeof I.d === "function" ? "where it is" : "—" }}</small>
      </template>
    </div>
  </div>
</template>

<style scoped>
.nbox { min-width: 170px; background: var(--panel); border: 1px solid var(--line-2); border-top: 3px solid var(--c, var(--ink-3)); border-radius: 6px; font-size: 11px; color: var(--ink); }
.nbox.input { --c: #3B7DD8; } .nbox.pattern { --c: #3FA266; } .nbox.maths { --c: #D9A920; } .nbox.output { --c: #D2457A; }
.nbox.picked { box-shadow: 0 0 0 2px var(--accent); }
.nbox.bad { border-color: var(--red); }
header { display: flex; align-items: center; gap: 5px; padding: 4px 8px; font-weight: 600; border-bottom: 1px solid var(--line); }
header small { margin-left: auto; color: var(--ink-3); font-weight: 400; }
.row { position: relative; display: flex; align-items: center; gap: 6px; padding: 2px 10px; min-height: 22px; }
.row.out { justify-content: flex-end; }
.row label { color: var(--ink-2); flex: 1; }
.row input[type=number] { width: 60px; }
.row input[type=color] { width: 44px; height: 18px; padding: 0; }
.row select { max-width: 96px; }
.row :deep(.vue-flow__handle) { width: 9px; height: 9px; border: 1px solid var(--panel); }
.row :deep(.vue-flow__handle.float) { background: #9A9A9A; }
.row :deep(.vue-flow__handle.color) { background: #E3B341; }
.row :deep(.vue-flow__handle.vec3) { background: #6C7CE0; }
</style>
