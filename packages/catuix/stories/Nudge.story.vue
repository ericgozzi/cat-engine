<script setup>
import { reactive } from "vue";
const p = reactive({ x: 1.2, y: 0, z: -0.5, turn: 30 });
</script>

<template>
  <Story title="Nudge" group="controls" :layout="{ type: 'single', iframe: true }">
    <div class="cx-stage" style="max-width: 300px">
      <Nudge v-bind="p" label="the sofa" @change="Object.assign(p, $event)" />
      <span class="cx-out">{{ p }}</span>
    </div>
  </Story>
</template>

<docs lang="md">
# Nudge

Move and turn something by steps, as seen from above (x across, z down): a cross moves it along the ground, ⤒ ⤓ up and
down, ↺ ↻ turn it; an endless dial picks the step (1 cm … 1 m) and keys the turn's (5°, 15°, 45°). Hold a key and it goes
on. `change`: `{ x, y, z, turn }` (turn in degrees). `noTurn`: no turn keys (a light); `bare`: no screen of its own.
</docs>
