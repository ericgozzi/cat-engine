<script setup>
// In the status line while setups are shown (the Setups plugin's): which ones, and the one being edited, so you always
// know where what you do goes. A click: the Setups panel.
import { computed } from "vue";
import { useEditor } from "@cat-engine/editor-api";

const ed = useEditor();
const l = computed(() => (ed.lens?.id === "setups" ? ed.lens : null));
</script>

<template>
  <button v-if="l" class="setupstat" :class="{ editing: l.editing }" :title="l.editing ? 'What you add, move or delete goes into this setup (Setups panel)' : 'The scene shown with these setups on (Setups panel)'" @click="ed.showPanel('setups')">
    <Icon :name="l.editing ? 'pencil' : 'layers'" /> {{ l.label }}
  </button>
</template>

<style scoped>
.setupstat { display: inline-flex; align-items: center; gap: 5px; height: 20px; padding: 0 8px; border: 0; border-radius: 10px; background: var(--panel-2); color: var(--ink); font: inherit; font-size: 11px; font-weight: 600; cursor: pointer; box-shadow: inset 0 0 0 1px var(--line); }
.setupstat.editing { background: var(--yellow, #ffd23f); color: #1a1a1a; box-shadow: none; }
</style>
