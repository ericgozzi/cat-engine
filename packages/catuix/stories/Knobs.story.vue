<script setup>
import { reactive } from "vue";
const s = reactive({ haze: 0.4, turn: 30, count: 12, color: "#FF7A45" });
</script>

<template>
  <Story title="Knobs" group="controls" :layout="{ type: 'single', iframe: true }">
    <Variant title="Ring knob: how much">
      <div class="cx-stage cx-row">
        <RingKnob :value="s.haze" label="Haze" @change="s.haze = $event" />
        <RingKnob :value="s.haze" label="Warm" :color="s.color" :size="60" @change="s.haze = $event" />
      </div>
      <template #controls><HstText v-model="s.color" title="color" /></template>
    </Variant>
    <Variant title="Knob: a turn, in degrees">
      <div class="cx-stage"><Knob :value="s.turn" label="Turn" @change="s.turn = $event" /><span class="cx-out">{{ s.turn }}°</span></div>
    </Variant>
    <Variant title="Encoder: a count">
      <div class="cx-stage"><Encoder :value="s.count" :max="200" label="Fireflies" @change="s.count = $event" /></div>
    </Variant>
  </Story>
</template>

<docs lang="md">
# Knobs

- **RingKnob** (`value`, `min`, `max`, `step`, `label`, `color`, `size`): how much of something, in a lit ring. Drag up
  or round to turn it (Shift: finer); double-click to type the number.
- **Knob** (`value` in degrees, `step`, `label`): a turn, −180 … 180. Drag up or down by a degree (Ctrl: by its step);
  − and + keys beside it; the angle on a screen to type in.
- **Encoder** (`value`, `min`, `max`, `step`, `label`): an endless ribbed knob that steps a count; the wheel and the arrow
  keys step it once it has the focus.

All three: `change` now and then while turned and when let go, wrapped in the drag hooks.
</docs>
