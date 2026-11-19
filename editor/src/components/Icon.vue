<script setup>
// An icon of the editor's (icons.js): by Lucide name ("folder-open") or by the emoji that used to stand for it ("📂").
// One it doesn't know (a user's own emoji): shown as it is, the same size.
import { computed } from "vue";
import { iconFor } from "../icons.js";

const props = defineProps({ name: { type: String, default: "" }, size: { type: Number, default: 14 } });
const icon = computed(() => iconFor(props.name));
</script>

<template>
  <component :is="icon" v-if="icon" class="icon" :size="size" :stroke-width="1.75" aria-hidden="true" />
  <span v-else-if="name" class="icon emo" :style="{ fontSize: `${size - 1}px` }" aria-hidden="true">{{ name }}</span>
</template>

<style scoped>
.icon { flex: none; vertical-align: -2px; }
.emo { display: inline-block; font-family: var(--emoji); line-height: 1; }
</style>
