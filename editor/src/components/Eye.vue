<script setup>
// The :eye: and the :lock: on an outliner row: hides the thing in the view (not in the file), or shows it again; locks it (a
// click in the view goes through it, a box leaves it out: picked from here only), or unlocks it.
import { state, isHidden, toggleHidden, isLocked, toggleLocked } from "../store.js";
const props = defineProps({ sel: { type: Object, required: true } });
const off = () => (state.hidden, isHidden(props.sel));
const shut = () => (state.locked, isLocked(props.sel));
</script>

<template>
  <span class="toggles">
    <span class="eye lock" :class="{ off: shut() }" :title="shut() ? 'Locked: can\'t be picked in the view (only here). Click to unlock it' : 'Lock it: not picked in the view by mistake'" @click.stop="toggleLocked(sel)"><Icon :name="shut() ? 'lock' : 'lock-open'" /></span>
    <span class="eye" :class="{ off: off() }" :title="off() ? 'Hidden in the view: click to show it (Alt H: all)' : 'Hide it in the view (H)'" @click.stop="toggleHidden(sel)"><Icon :name="off() ? 'eye-off' : 'eye'" /></span>
  </span>
</template>
