<script setup>
// A thing's badge setting (a scene's, an asset's, a material's, a character's, an animation's): the badge, a button;
// click it for the picker (BadgePicker.vue: an emoji or an icon; none: its kind's icon). @change gives the new badge
// ({ emoji } | { icon } | {} for none).
import { pickBadge } from "../store.js";
import Badge from "./Badge.vue";

const props = defineProps({ of: { type: Object, default: null }, kind: { type: String, default: "" }, title: { type: String, default: "Pick a badge" } });
const emit = defineEmits(["change"]);
async function pick() {
  const b = await pickBadge(props.of, props.title, props.kind);
  if (b) emit("change", b);
}
</script>

<template>
  <button type="button" class="btn badge-field" title="An emoji or an icon for it" @click="pick"><Badge :of="of" :kind="kind" :size="17" /> <span class="hint">Change…</span></button>
</template>

<style scoped>
.badge-field { justify-self: start; display: inline-flex; align-items: center; gap: 6px; padding: 1px 8px 1px 5px; min-height: 24px; }
</style>
