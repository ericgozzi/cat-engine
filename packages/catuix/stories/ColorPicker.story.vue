<script setup>
import { ref } from "vue";
const color = ref("#FF7A45");
</script>

<template>
  <Story title="Colour picker" group="pickers" :layout="{ type: 'single', iframe: true }">
    <div class="cx-stage cx-col" style="max-width: 260px; min-height: 620px; align-content: start">
      <span class="cx-cap">Click the field: catUIX's picker opens beside it</span>
      <input type="color" :value="color.toLowerCase()" aria-label="Paint" @change="color = $event.target.value.toUpperCase()">
      <span class="cx-out">change: {{ color }}</span>
      <span class="cx-cap">data-native-color: the system's picker</span>
      <input type="color" data-native-color value="#24459a" aria-label="Native">
      <ColorPicker />
    </div>
  </Story>
</template>

<docs lang="md">
# Colour picker

With `app.use(CatUIX)`, **every `<input type="color">`** opens catUIX's picker beside it (mount `<ColorPicker />` once
in the app). What's picked goes into that field as if picked there (`input` at once, `change` now and then while dragging
and when let go), so each field's own `@change` keeps working. Esc puts the colour back. `data-native-color` on a field
(or round it) keeps the system's picker.

Colour is in **OKLCH**: L how light it looks, C how vivid, H the hue. Five ways to find one: the *Mountain* (the colours a
screen can show, in 3D, and a slice of it), the *Planet*, the *Light* (on a ball in the sun, the shade, a night, a lamp,
tone-mapped; how much light it reflects), the *Palette* (`hooks.colors.palette()`: the colours of what's being edited)
and *Harmony*. The bottom: L C H on ring knobs, the hex, the eyedropper, the recent ones.

`hooks.colors.light()` (`{ sun: { color, power }, sky: { color, power }, lamp }`) adds a *Scene's light* switch to the
Light tab.
</docs>
