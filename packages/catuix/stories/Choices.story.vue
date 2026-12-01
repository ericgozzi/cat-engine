<script setup>
import { reactive } from "vue";
const s = reactive({ kind: "ext", shape: "straight", mode: "day", on: true, color: "#C8B8A0" });
const KINDS = [{ id: "ext", label: "Outside", icon: "brick-wall" }, { id: "int", label: "Inside", icon: "panel-left" }];
const SHAPES = [{ id: "straight", icon: "move-up", tip: "Straight" }, { id: "L", icon: "corner-up-right", tip: "L" }, { id: "U", icon: "undo-2", tip: "U" }, { id: "spiral", icon: "rotate-cw", tip: "Spiral" }];
const MODES = [{ id: "dawn", label: "Dawn", icon: "sunrise" }, { id: "day", label: "Day", icon: "sun" }, { id: "dusk", label: "Dusk", icon: "sunset" }, { id: "night", label: "Night", icon: "moon" }, { id: "party", label: "Party", icon: "party-popper" }];
const WOODS = ["#C8B8A0", "#A87B4F", "#6B4A2E", "#E9DFC9", "#3A3226"];
</script>

<template>
  <Story title="Choices" group="choices" :layout="{ type: 'single', iframe: true }">
    <Variant title="Seg: keys in a row">
      <div class="cx-stage cx-col" style="max-width: 320px">
        <Seg :value="s.kind" :options="KINDS" label="Kind" @change="s.kind = $event" />
        <Seg :value="s.shape" :options="SHAPES" label="Shape" compact @change="s.shape = $event" />
      </div>
    </Variant>
    <Variant title="Rotary: a mode dial">
      <div class="cx-stage" style="max-width: 340px"><Rotary :value="s.mode" :options="MODES" label="Light" @change="s.mode = $event" /></div>
    </Variant>
    <Variant title="Toggle: yes or no">
      <div class="cx-stage"><Toggle :value="s.on" label="Shadows" @change="s.on = $event" /></div>
    </Variant>
    <Variant title="Swatches: a colour at a click">
      <div class="cx-stage"><Swatches :value="s.color" :palette="WOODS" label="Wood" @change="s.color = $event" /><span class="cx-out">{{ s.color }}</span></div>
    </Variant>
  </Story>
</template>

<docs lang="md">
# Choices

- **Seg** (`value`, `options: [{ id, label?, icon?, tip? }]`, `compact`): a small choice seen at once, the one picked
  pressed in. `compact`: icons only, the label as the tip.
- **Rotary** (`value`, `options`, `arc`, `size`): a camera's mode dial, the choices round a knob, a light at each. Click a
  choice, turn the knob (it clicks into place), or the wheel and arrow keys.
- **Toggle** (`value`, `label`): a slide switch.
- **Swatches** (`value`, `palette`): colours that suit the thing, the last chip any colour of your own (it opens the
  colour picker). `change`: `"#RRGGBB"`.
</docs>
