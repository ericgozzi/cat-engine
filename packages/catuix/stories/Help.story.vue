<script setup>
import { ref } from "vue";
const open = ref(false), done = ref("");
const ITEMS = [
  { group: ":box: Shapes", icon: "box", label: "A box", keys: "B", run: () => (done.value = "A box") },
  { group: ":box: Shapes", icon: "circle", label: "A ball", run: () => (done.value = "A ball") },
  { group: ":lightbulb: Lights", icon: "lightbulb", label: "A light", hint: "all round", run: () => (done.value = "A light") },
  { group: ":lightbulb: Lights", icon: "rectangle-horizontal", label: "A panel", hint: "a soft window", run: () => (done.value = "A panel") },
];
</script>

<template>
  <Story title="Help and menus" group="help" :layout="{ type: 'single', iframe: true }">
    <Variant title="Help: a bubble, a popover">
      <div class="cx-stage cx-col" style="min-height: 260px; align-content: start">
        <span class="cx-row">Soft shadows <Help tip="How blurred a shadow's edge is: 0 sharp, 1 very soft." /></span>
        <span class="cx-row">Exposure <Help tip="How bright the picture is." title="Exposure">
          <p>The camera's exposure multiplies the light it sees: 2 is twice as bright.</p>
          <p>Use it for one shot; for the whole scene, change the lights.</p>
        </Help></span>
      </div>
    </Variant>
    <Variant title="Palette: a menu to type in">
      <div class="cx-stage" style="min-height: 380px">
        <button class="btn" @click="open = true"><Icon name="search" /> Open it (as Shift A)</button>
        <span class="cx-out">{{ done && `did: ${done}` }}</span>
        <Palette v-if="open" :items="ITEMS" title="Add" @close="open = false" />
      </div>
    </Variant>
  </Story>
</template>

<docs lang="md">
# Help and menus

**Help** is how catUIX explains things, in the app rather than in paragraphs under the controls: a small **?** next to what
it explains.

- `tip`: a short one, in a comic speech bubble on hover or focus.
- the slot (and `title`): a longer one, in a popover when the ? is clicked (Esc or a click away closes it).
- `page`: one of the app's help pages, opened by `hooks.openPage(page)` (no hook: no page).

**Palette** is a menu you type in, as Blender's Shift A and F3: `items: [{ group, label, icon, hint?, keys?, run }]`
(group and label can have `:icon:` names), ↑ ↓ and Enter or a click runs one, Esc closes it (`close`). Slot `#icon`
(`{ item }`) draws an item's picture your own way.
</docs>
