<script setup>
// The road tool's hint: what it draws (a walkway, a path, a small road, a street).
import { KINDS, drawing } from "./state.js";
</script>

<template>
  <select v-model="drawing" class="kindpick" title="What it is" aria-label="What it draws">
    <option v-for="(k, id) in KINDS" :key="id" :value="id">{{ k.label }}</option>
  </select>
</template>

<style scoped>
.kindpick { flex: none; width: auto; max-width: 140px; height: 22px; padding: 0 6px; margin-right: 6px; font-size: 11px; }
</style>
