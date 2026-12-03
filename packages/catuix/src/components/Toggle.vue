<script setup>
// A slide switch (as the camera's perspective / iso): yes or no, its label beside it, lit when on. "change": the new value.
defineProps({ value: Boolean, label: { type: String, default: "" }, tip: { type: String, default: "" } });
const emit = defineEmits(["change"]);
</script>

<template>
  <button type="button" class="toggle" :class="{ on: value }" role="switch" :aria-checked="value" :title="tip || label" @click="emit('change', !value)">
    <span class="slide"><i /></span><span v-if="label" class="lbl">{{ label }}</span>
  </button>
</template>

<style scoped>
.toggle { display: inline-flex; align-items: center; gap: 7px; padding: 0; border: 0; background: none; color: var(--ink-2); font-size: 11px; font-weight: 600; cursor: pointer; min-width: 0; }
.slide { position: relative; flex: none; width: 36px; height: 20px; border-radius: 10px; background: var(--groove); box-shadow: var(--groove-shadow); }
.slide i { position: absolute; top: 3px; left: 3px; width: 16px; height: 14px; border-radius: 7px; background: var(--key); box-shadow: var(--key-shadow); transition: left .15s ease-out, background .15s; }
.toggle.on .slide i { left: 17px; background: var(--cap); box-shadow: var(--cap-shadow); }
.toggle.on .slide { background: color-mix(in srgb, var(--active) 35%, var(--groove)); }
.toggle.on .lbl { color: var(--on-ink); }
.toggle:focus-visible .slide { outline: 1.5px solid var(--active); outline-offset: 2px; }
.lbl { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
