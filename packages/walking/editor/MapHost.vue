<script setup>
// The paths' map, open big over the editor (PathScope's ⤢), in a scene (the status slot: always there, shows nothing else).
import { useEditor } from "@cat-engine/editor-api";
import { ui } from "./ui.js";
import NetworkMap from "./NetworkMap.vue";
const ed = useEditor();
</script>

<template>
  <NetworkMap v-if="ui.netMap && ed.doc === 'scene'" />
</template>
