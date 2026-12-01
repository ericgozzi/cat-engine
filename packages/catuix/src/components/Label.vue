<script setup>
// A label as the editor's strings write it (":folder-open: Browse", "then :hammer: Bake"): each :name: drawn as its
// Lucide icon (icons.js), the rest as text. A user's own label ("🦊 Fox"): its emoji shown as it is.
import { computed } from "vue";
import { labelParts } from "../icons.js";
import Icon from "./Icon.vue";

const props = defineProps({ text: { type: [String, Number], default: "" }, size: { type: Number, default: 14 } });
const parts = computed(() => labelParts(props.text));
</script>

<template>
  <span class="label"><template v-for="(p, k) in parts" :key="k"><Icon v-if="p.icon || p.emoji" :name="p.icon || p.emoji" :size="size" :class="{ lead: k === 0 }" /><template v-else>{{ p.text }}</template></template></span>
</template>

<style scoped>
.label { display: inline; min-width: 0; }
.label .icon { margin: 0 3px; }
.label .icon.lead { margin: 0 6px 0 0; }
</style>
