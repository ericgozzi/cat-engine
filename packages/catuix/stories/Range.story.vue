<script setup>
import { ref } from "vue";
const r = ref([8, 40]);
</script>

<template>
  <Story title="Range" group="controls" :layout="{ type: 'single', iframe: true }">
    <div class="cx-stage" style="max-width: 360px">
      <Range :from="r[0]" :to="r[1]" :min="0" :max="100" :step="1" unit="m" label="Fog" :names="['starts', 'hides']" @change="r = $event" />
      <span class="cx-out">change: [{{ r.join(", ") }}]</span>
    </div>
  </Story>
</template>

<docs lang="md">
# Range

Two caps on one groove: where something starts and where it ends (fog, a light's reach). Drag a cap, or click the
groove (the nearer cap goes there); the arrow keys move the cap in focus. They never cross. `change`: `[from, to]`.
</docs>
