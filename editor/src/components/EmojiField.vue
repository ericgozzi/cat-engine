<script setup>
// An emoji setting (a scene's, an asset's, a material's, a character's, an animation's): the emoji, a button; click it
// for the picker (EmojiPicker.vue: every emoji, found by name, the project's own at the top).
import { pickEmoji } from "../store.js";

const props = defineProps({ value: { type: String, default: "" }, title: { type: String, default: "Pick an emoji" } });
const emit = defineEmits(["change"]);
async function pick() {
  const e = await pickEmoji(props.value, props.title);
  if (e && e !== props.value) emit("change", e);
}
</script>

<template>
  <button type="button" class="btn emoji-field" title="Pick another emoji" @click="pick"><span class="em">{{ value || "＋" }}</span> <span class="hint">Change…</span></button>
</template>

<style scoped>
.emoji-field { justify-self: start; display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px 1px 5px; }
.em { font: 17px/22px var(--emoji); }
</style>
