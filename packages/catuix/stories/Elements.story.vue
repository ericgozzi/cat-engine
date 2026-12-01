<script setup>
import { ref } from "vue";
const on = ref("move"), n = ref(1.25), menu = ref(true);
</script>

<template>
  <Story title="Keys and fields" group="foundations" :layout="{ type: 'single', iframe: true }">
    <Variant title="Keys">
      <div class="cx-stage">
        <div class="cx-row">
          <button class="btn">A key</button>
          <button class="btn on">On: pressed in</button>
          <button class="btn" disabled>Can't</button>
          <button class="btn danger"><Icon name="trash-2" /> Delete</button>
          <kbd>Ctrl</kbd> <kbd>Z</kbd>
        </div>
        <div class="ptabs">
          <button v-for="t in ['move', 'turn', 'size']" :key="t" :class="{ on: on === t }" @click="on = t">{{ t }}</button>
        </div>
      </div>
    </Variant>
    <Variant title="Fields">
      <div class="cx-stage cx-col" style="max-width: 320px">
        <input type="text" value="A screen to type on">
        <input v-model.number="n" type="number" step="0.05" aria-label="drag me">
        <span class="cx-out">number: {{ n }} (press on it and drag left / right)</span>
        <select><option>Matte</option><option>Shiny</option></select>
        <input type="range" min="0" max="1" step="0.01" value="0.4">
        <code>code on a screen</code>
      </div>
    </Variant>
    <Variant title="A menu">
      <div class="cx-stage" style="position: relative; height: 230px">
        <div v-if="menu" class="dropmenu" style="position: static">
          <span class="mh">Add</span>
          <button><Icon name="box" /> A box <kbd>B</kbd></button>
          <button class="on"><Icon name="circle" /> A ball <small>picked</small></button>
          <hr>
          <button><Icon name="lightbulb" /> A light</button>
        </div>
      </div>
    </Variant>
  </Story>
</template>

<docs lang="md">
# Keys and fields

`catuix/styles.css` gives plain elements their look, no component needed:

- `<button class="btn">`, with `.on` (pressed in), `.danger`, `:disabled`.
- `<input>`, `<select>`, `<textarea>`: OLED screens. A number field **drags**: press on it and move left or right (by its
  `step`; Shift a tenth, Ctrl ten), a click without a drag types into it (`installScrub`, on with `app.use(CatUIX)`).
- `<input type="range">`: a groove and a light cap.
- `.ptabs`: a strip of tabs in a groove; `.dropmenu`: a small menu (`.mh` a heading, `.on` the one picked).
- `kbd`, `code`.
</docs>
