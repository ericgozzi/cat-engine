<script setup>
// A character's poses, in the outliner (the Characters plugin's part): how they're shown while you dress them.
import { POSES, pose } from "./poses.js";
</script>

<template>
  <h2>Shown</h2>
  <button v-for="(p, id) in POSES" :key="id" class="row" :class="{ on: pose === id }" @click="pose = id"><Label :text="p.label" /></button>
</template>
