<script setup>
import { ref } from "vue";
import { ICON_NAMES } from "../src/icons.js";
const q = ref("light");
const found = () => ICON_NAMES.filter((n) => n.includes(q.value.trim().toLowerCase())).slice(0, 60);
</script>

<template>
  <Story title="Icons and labels" group="foundations" :layout="{ type: 'single', iframe: true }">
    <Variant title="Label">
      <div class="cx-stage cx-col">
        <Label text=":folder-open: Browse" />
        <Label text="Pick it, then :hammer: Bake" />
        <Label text="🦊 Fox (a user's own emoji)" />
      </div>
    </Variant>
    <Variant title="Every icon">
      <div class="cx-stage cx-col">
        <input v-model="q" type="search" placeholder="Find an icon…">
        <div class="grid"><span v-for="n in found()" :key="n" class="ic" :title="n"><Icon :name="n" :size="18" /><small>{{ n }}</small></span></div>
      </div>
    </Variant>
  </Story>
</template>

<docs lang="md">
# Icons and labels

`<Icon name="folder-open" :size="14">`: any of [Lucide](https://lucide.dev)'s icons by name (a few short names of ours:
`ALIAS`). A name that isn't an icon (an emoji) is shown as it is, the same size.

`<Label text=":folder-open: Browse">`: a string with `:name:` in it, each drawn as its icon. Where only text can go (a
tooltip, an `<option>`), `plainLabel(text)` leaves the icons out.
</docs>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 6px; }
.ic { display: grid; justify-items: center; gap: 4px; padding: 8px 4px; border-radius: 8px; background: var(--panel-2); color: var(--ink); }
.ic small { font-size: 9.5px; color: var(--ink-3); text-align: center; overflow-wrap: anywhere; }
</style>
