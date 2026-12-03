<script setup>
// Colours to pick at a click: a few that suit the thing (a roof's tiles, a floor's woods, a pool's waters), the one it
// has ringed, and the last chip any colour of your own. "change": "#RRGGBB" (upper case).
import Icon from "./Icon.vue";
import { computed } from "vue";
const props = defineProps({ value: { type: String, default: "" }, palette: { type: Array, default: () => [] }, label: { type: String, default: "colour" } });
const emit = defineEmits(["change"]);
const now = computed(() => (props.value || "").toUpperCase());
const own = computed(() => !!now.value && !props.palette.some((c) => c.toUpperCase() === now.value));
</script>

<template>
  <span class="swatches" role="radiogroup" :aria-label="label">
    <button v-for="c in palette" :key="c" type="button" role="radio" class="sw" :class="{ on: c.toUpperCase() === now }" :aria-checked="c.toUpperCase() === now" :title="c" :aria-label="`${label}: ${c}`"
      :style="{ background: c }" @click="emit('change', c.toUpperCase())" />
    <label class="sw own" :class="{ on: own }" :title="own ? `Its own: ${now}` : 'A colour of your own'" :style="own ? { background: now } : null">
      <Icon v-if="!own" name="plus" :size="11" />
      <input type="color" :value="now || '#FFFFFF'" :aria-label="`${label}: your own`" @change="emit('change', $event.target.value.toUpperCase())">
    </label>
  </span>
</template>

<style scoped>
.swatches { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; min-width: 0; }
.sw { position: relative; flex: none; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 50%; cursor: pointer; box-shadow: inset 0 0 0 1px rgba(255,255,255,.14), 0 1px 2px rgba(0,0,0,.4); }
:root:not([data-theme="dark"]) .sw { box-shadow: inset 0 0 0 1px rgba(31,36,51,.18); }
.sw.on { box-shadow: 0 0 0 2px var(--panel), 0 0 0 3.5px var(--active); }
.own { display: grid; place-items: center; background: var(--key); color: var(--key-ink); overflow: hidden; }
.own input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; padding: 0; }
.sw:focus-visible, .own:focus-within { outline: 1.5px solid var(--active); outline-offset: 2px; }
</style>
