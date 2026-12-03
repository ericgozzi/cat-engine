<script setup>
// A character, in the inspector (the Characters plugin's part: docs/plugins.md): their id, name, badge, and their look
// (animal, fur, clothes and colours, hat, extra; a cast member's book). Every change: one undo step.
import { computed } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import * as A from "./actions.js";
import { normalizeLook, animalOf, TOPS, PANTS, HATS, ACCS, TOP_COLORS, PANTS_COLORS, ANIMALS } from "../lib/engine.js";
const state = useEditor();   // (the file: state.scene)
const { badgeText } = state.engine;
const look = computed(() => normalizeLook(state.scene?.look, state.scene?.id));
const isCast = (id) => state.cast.some((c) => c.id === id);
</script>

<template>
  <h2><Badge :of="state.scene" kind="character" /> {{ state.scene.label }} <small class="kind">{{ isCast(state.scene.id) ? "one of the cast" : "a character" }}</small></h2>
  <div class="grid">
    <label>Id</label><code :title="`a scene's local is them with look: &quot;@${state.scene.id}&quot;`">@{{ state.scene.id }}</code>
    <label>Name</label><input type="text" :value="state.scene.label" @change="A.setSceneProp('label', $event.target.value)">
    <label>Badge</label><BadgeField :of="state.scene" kind="character" :title="`A badge for ${state.scene.label}`" @change="A.setBadge($event)" />
  </div>
  <p v-if="isCast(state.scene.id)" class="hint pad">The app's {{ state.scene.label }}: this is their look until it's changed in the app (each phone can dress them its own way).</p>
  <h2>Their look <button class="btn small dice" title="Another outfit (the same animal)" @click="A.randomOutfit()"><Icon name="dices" /></button></h2>
  <div class="grid">
    <label>Animal</label>
    <select :value="look.animal" @change="A.setLook({ animal: $event.target.value })">
      <option v-for="a in ANIMALS" :key="a.id" :value="a.id">{{ a.emoji }} {{ a.label }}</option>
    </select>
    <label>Fur</label>
    <span class="swatches">
      <button v-for="c in animalOf(look.animal).furs" :key="c" class="sw" :class="{ on: c === look.fur }" :style="{ background: c }" :title="c" @click="A.setLook({ fur: c })" />
      <input type="color" :value="look.fur" @change="A.setLook({ fur: $event.target.value.toUpperCase() })">
    </span>
    <label>Top</label>
    <select :value="look.top" @change="A.setLook({ top: $event.target.value })">
      <option v-for="t in TOPS" :key="t.id" :value="t.id">{{ t.emoji }} {{ t.label }}{{ t.fun ? " (a costume)" : "" }}</option>
    </select>
    <span />
    <span class="swatches">
      <button v-for="c in TOP_COLORS" :key="c" class="sw" :class="{ on: c === look.topColor }" :style="{ background: c }" :title="c" @click="A.setLook({ topColor: c })" />
      <input type="color" :value="look.topColor" @change="A.setLook({ topColor: $event.target.value.toUpperCase() })">
    </span>
    <label>Trousers</label>
    <select :value="look.pants" @change="A.setLook({ pants: $event.target.value })">
      <option v-for="t in PANTS" :key="t.id" :value="t.id">{{ t.emoji }} {{ t.label }}</option>
    </select>
    <span />
    <span class="swatches">
      <button v-for="c in PANTS_COLORS" :key="c" class="sw" :class="{ on: c === look.pantsColor }" :style="{ background: c }" :title="c" @click="A.setLook({ pantsColor: c })" />
      <input type="color" :value="look.pantsColor" @change="A.setLook({ pantsColor: $event.target.value.toUpperCase() })">
    </span>
    <label>Hat</label>
    <select :value="look.hat" @change="A.setLook({ hat: $event.target.value })">
      <option value="none">— none</option>
      <option v-for="t in HATS" :key="t.id" :value="t.id">{{ badgeText(t) }} {{ t.label }}</option>
    </select>
    <label>Extra</label>
    <select :value="look.acc" @change="A.setLook({ acc: $event.target.value })">
      <option value="none">— none</option>
      <option v-for="t in ACCS" :key="t.id" :value="t.id">{{ badgeText(t) }} {{ t.label }}</option>
    </select>
    <template v-if="state.scene.book">
      <label>Their book</label><input type="color" :value="state.scene.book" @change="A.setSceneProp('book', $event.target.value.toUpperCase())">
    </template>
  </div>
  <p class="hint pad">Or click a piece of clothing in the wardrobe below. The wardrobe's things are made in code (engine/content/wardrobe/); a thing to wear can also be an asset (<Icon name="puzzle" /> Assets: Worn).</p>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 4px 8px; align-items: center; padding: 2px 10px; }
.grid label { font-weight: 500; font-size: 11px; color: var(--ink-2); }
.pad { padding: 0 12px; margin: 6px 0; }
.swatches { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.sw { width: 18px; height: 18px; border-radius: 50%; border: 1px solid rgba(0,0,0,.18); cursor: pointer; padding: 0; }
.sw.on { outline: 2px solid var(--accent); outline-offset: 1px; }
.swatches input[type=color] { width: 30px; height: 22px; padding: 0; }
.dice { float: right; text-transform: none; }
</style>
