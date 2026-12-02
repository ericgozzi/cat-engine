<script setup>
// The wardrobe, in the library (the Characters plugin's part): click a thing, they wear it (a hat or an extra clicked
// again comes off). find: the library's search.
import { computed } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import { setLook } from "./actions.js";
import { normalizeLook, ANIMALS, TOPS, PANTS, HATS, ACCS } from "../lib/engine.js";
const props = defineProps({ find: { type: String, default: "" } });
const ed = useEditor();
const look = computed(() => normalizeLook(ed.scene?.look, ed.scene?.id));
const wardrobe = computed(() => [["animal", ":paw-print: Animals", ANIMALS], ["top", ":shirt: Tops", TOPS], ["pants", ":shirt: Trousers", PANTS], ["hat", ":crown: Hats", HATS], ["acc", ":sparkles: Extras", ACCS]]
  .map(([key, label, list]) => ({ key, label, items: list.filter((t) => !props.find || `${t.label} ${t.id}`.toLowerCase().includes(props.find.toLowerCase())) }))
  .filter((w) => w.items.length));
const wear = (key, id) => setLook({ [key]: (key === "hat" || key === "acc") && look.value?.[key] === id ? "none" : id }, `wears ${id}`);
</script>

<template>
  <div class="groups">
    <div v-for="w in wardrobe" :key="w.key" class="group">
      <div class="glabel"><Label :text="w.label" /></div>
      <div class="tiles">
        <button v-for="t in w.items" :key="t.id" class="tile" :class="{ on: look?.[w.key] === t.id }" :title="t.label" @click="wear(w.key, t.id)">
          <span class="scr"><Badge :of="t" kind="asset" :size="22" /></span><small>{{ t.label }}</small>
        </button>
      </div>
    </div>
  </div>
</template>
