<script setup>
// A thing's badge (engine/core/badge.js): its emoji, its icon, or none: the icon of its kind (KIND_ICON in icons.js).
// of: the thing (a file's data, a list's entry: badge, or an older emoji); kind: "scene" | "asset" | … for the none case.
import { computed } from "vue";
import { badgeOf } from "@engine/core/badge.js";
import { KIND_ICON } from "../icons.js";
import { Icon } from "catuix";

const props = defineProps({ of: { type: Object, default: null }, kind: { type: String, default: "" }, size: { type: Number, default: 14 } });
const b = computed(() => badgeOf(props.of));
</script>

<template>
  <span v-if="b?.emoji" class="badge emo" :style="{ fontSize: `${size}px` }" aria-hidden="true">{{ b.emoji }}</span>
  <Icon v-else :name="b?.icon || KIND_ICON[kind] || 'square-dashed'" :size="size" class="badge" />
</template>

<style scoped>
.badge { flex: none; vertical-align: -2px; }
.emo { display: inline-block; font-family: var(--emoji); line-height: 1; }
</style>
