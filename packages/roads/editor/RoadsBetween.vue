<script setup>
// Roads between the scenes, on the World page (the roads plugin's world section: the engine's docs/plugins.md): each
// one's kind and width, a new one drawn point by point in the view (the page draws it and its dots), which side cars
// keep to in the world. The page saves the file.
import { ref } from "vue";
import { KINDS, kindOf } from "./state.js";

defineProps({
  def: { type: Object, required: true },        // the world file
  items: { type: Array, required: true },       // its roads
  drawing: { type: Array, default: null },      // the points of the one being drawn, or null
  set: { type: Function, required: true },      // set(target, key, value): empty takes it out; saved
  remove: { type: Function, required: true },   // remove(name)
  draw: { type: Function, required: true },     // draw({ kind }): a new one, point by point in the view
  finish: { type: Function, required: true },
  drop: { type: Function, required: true },
});
const kind = ref("walkway");
</script>

<template>
  <div v-for="r in items" :key="r.name" class="item">
    <div class="top"><b><Icon :name="kindOf(r).icon" /> {{ r.name }}</b> <small>{{ r.points.length }} points</small>
      <span class="acts"><button class="x" title="Take it away" @click="remove(r.name)"><Icon name="x" /></button></span></div>
    <label class="line">Kind<select :value="r.kind || 'walkway'" @change="set(r, 'kind', $event.target.value)"><option v-for="(k, id) in KINDS" :key="id" :value="id">{{ k.label }}</option></select></label>
    <label class="line">Wide (m)<input type="number" step="0.1" min="0.3" :value="r.widths ? '' : r.width ?? kindOf(r).width" :placeholder="r.widths ? 'its points say' : ''" @change="r.widths = undefined; set(r, 'width', Number($event.target.value) || undefined)"></label>
  </div>
  <p v-if="!items.length && !drawing" class="hint">No roads yet: a walkway, a path, a small road or a street between the scenes.</p>
  <template v-if="drawing">
    <p class="hint">{{ drawing.length ? `${drawing.length} point${drawing.length === 1 ? "" : "s"}: click the next one, the last one again (or Enter) to finish` : "Click where it starts" }} · Esc drops it</p>
    <div class="row"><button class="btn" :disabled="drawing.length < 2" @click="finish"><Icon name="check" /> Done</button><button class="btn" @click="drop"><Icon name="x" /> Drop it</button></div>
  </template>
  <div v-else class="row">
    <select v-model="kind" title="What it is"><option v-for="(k, id) in KINDS" :key="id" :value="id">{{ k.label }}</option></select>
    <button class="btn" @click="draw({ kind })"><Icon name="plus" /> Draw a road</button>
  </div>
  <label class="line">Cars keep<select :value="def.driveOn || 'right'" @change="set(def, 'driveOn', $event.target.value === 'left' ? 'left' : undefined)"><option value="right">to the right</option><option value="left">to the left</option></select></label>
  <p class="hint">Its lanes' ends join the walking points near them (within 1.2 m): a road between two scenes joins their paths. Click a dot to move a point.</p>
</template>
