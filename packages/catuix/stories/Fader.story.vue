<script setup>
import { reactive } from "vue";
const s = reactive({ power: 1.2, fine: 0.35, preview: 0.6, left: 0.7, right: 0.45, step: 0.05, min: 0, max: 2, color: "#FFB070" });
</script>

<template>
  <Story title="Fader" group="controls" :layout="{ type: 'single', iframe: true }">
    <Variant title="Rail (the usual)">
      <div class="cx-stage">
        <Fader :value="s.power" :min="s.min" :max="s.max" :step="s.step" unit="×" label="Power" @change="s.power = $event" />
        <span class="cx-out">change: {{ s.power }}</span>
      </div>
      <template #controls>
        <HstNumber v-model="s.min" title="min" />
        <HstNumber v-model="s.max" title="max" />
        <HstNumber v-model="s.step" title="step" />
      </template>
    </Variant>
    <Variant title="Slot: one small fine number">
      <div class="cx-stage"><Fader look="slot" :value="s.fine" :step="0.01" label="Soft" @change="s.fine = $event" /></div>
    </Variant>
    <Variant title="Screen: the number that matters">
      <div class="cx-stage"><Fader look="screen" :value="s.preview" :step="0.01" unit="m" label="Height" @change="s.preview = $event" /></div>
    </Variant>
    <Variant title="In a colour">
      <div class="cx-stage"><Fader :value="s.power" :max="2" :step="0.05" :color="s.color" label="Lamp" @change="s.power = $event" /></div>
      <template #controls><HstText v-model="s.color" title="color" /></template>
    </Variant>
    <Variant title="Standing up, with meters (a mixer)">
      <div class="cx-stage cx-row">
        <Fader vertical meter :value="s.left" label="Left" @change="s.left = $event" />
        <Fader vertical meter :value="s.right" label="Right" color="#5BC98A" @change="s.right = $event" />
      </div>
    </Variant>
  </Story>
</template>

<docs lang="md">
# Fader

A hardware fader: a groove, its fill lit up to the value, a cap you drag (or click anywhere on the groove). Shift while
dragging: finer. The arrow keys move it by a `step` (Shift: ten).

```vue
<Fader :value="power" :min="0" :max="2" :step="0.05" unit="×" label="Power" @change="power = $event" />
```

| prop | | |
|---|---|---|
| `value`, `min`, `max`, `step` | numbers | `step` also sets the decimals shown |
| `unit`, `label` | text | the label is for screen readers |
| `color` | a colour | the fill's (a light's own colour) |
| `look` | `"rail"` · `"slot"` · `"screen"` | a light cap · a ribbed thumb under a screen counting steps · the cap is a screen |
| `vertical`, `meter`, `height` | | standing up, with a lit meter, its groove's height |

`change` comes **now and then while dragging** (at most every 80 ms) **and when let go**. The drag is wrapped in the
`dragStart` / `dragEnd` hooks, so an app with undo can make the whole drag one step.
</docs>
