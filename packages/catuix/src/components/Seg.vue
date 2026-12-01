<script setup>
// A row of keys, one pressed in: a small choice (a wall's kind, a roof's style, the stairs' shape), seen at once instead
// of hidden in a dropdown. options: [{ id, icon?, label?, tip? }]; icons only when compact (the label is the tip then).
// "change": the id pressed (the one already in: nothing).
import Icon from "./Icon.vue";
const props = defineProps({
  value: { type: [String, Number, Boolean, null], default: null }, options: { type: Array, required: true },
  label: { type: String, default: "" }, compact: Boolean,
});
const emit = defineEmits(["change"]);
const pick = (o) => { if (o.id !== props.value) emit("change", o.id); };
</script>

<template>
  <span class="seg" :class="{ compact }" role="radiogroup" :aria-label="label">
    <button v-for="o in options" :key="String(o.id)" type="button" role="radio" :aria-checked="o.id === value" :class="{ on: o.id === value }"
      :title="o.tip || o.label" :aria-label="o.label || o.tip" @click="pick(o)">
      <Icon v-if="o.icon" :name="o.icon" :size="compact ? 14 : 13" /><span v-if="o.label && !compact">{{ o.label }}</span>
    </button>
  </span>
</template>

<style scoped>
.seg { display: flex; flex-wrap: wrap; gap: 2px; padding: 3px; border-radius: 9px; background: var(--groove); box-shadow: var(--groove-shadow); min-width: 0; }
/* (a long choice wraps onto a second line rather than cutting its words) */
.seg button { flex: 1 1 auto; min-width: fit-content; display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 26px; padding: 0 6px; border: 0; border-radius: 6px; background: none; color: var(--ink-2); font-size: 10.5px; font-weight: 600; cursor: pointer; white-space: nowrap; overflow: hidden; }
.seg button span { overflow: hidden; text-overflow: ellipsis; }
.seg button:hover { color: var(--ink); }
.seg button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.seg button:focus-visible { outline: 1.5px solid var(--active); outline-offset: 1px; }
.seg.compact button { padding: 0; min-width: 26px; flex: 1 1 0; }
</style>
