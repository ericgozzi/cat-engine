<script setup>
// The 👁 on an outliner row: hides the thing in the view (not in the file), or shows it again.
import { state, isHidden, toggleHidden } from "../store.js";
const props = defineProps({ sel: { type: Object, required: true } });
const off = () => (state.hidden, isHidden(props.sel));
</script>

<template>
  <span class="eye" :class="{ off: off() }" :title="off() ? 'Hidden in the view: click to show it (Alt H: all)' : 'Hide it in the view (H)'" @click.stop="toggleHidden(sel)">{{ off() ? "◡" : "👁" }}</span>
</template>
