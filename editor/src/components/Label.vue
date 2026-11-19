<script setup>
// A label as the editor's strings write it ("📂 Browse", "🧱 Walls"): its leading emoji drawn as its icon
// (icons.js), then the text. A label with no emoji first: just the text. An emoji the table doesn't know (a user's
// own): shown small, as it is.
import { computed } from "vue";
import { splitLabel } from "../icons.js";
import Icon from "./Icon.vue";

const props = defineProps({ text: { type: [String, Number], default: "" }, size: { type: Number, default: 14 } });
const part = computed(() => splitLabel(props.text));
</script>

<template>
  <span class="label"><Icon v-if="part.emoji" :name="part.emoji" :size="size" />{{ part.text }}</span>
</template>

<style scoped>
.label { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
</style>
