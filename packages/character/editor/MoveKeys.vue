<script setup>
// An animation's keys, in the outliner (the Characters plugin's part of it): click one to pick it.
import { useEditor } from "@cat-engine/editor-api";
import { M } from "./moves.js";
import { CHANNELS } from "../lib/engine.js";
const ed = useEditor();
const joints = (k) => Object.keys(k).filter((n) => CHANNELS[n]).length;
</script>

<template>
  <h2>Keys · {{ (ed.scene?.keys || []).length }}</h2>
  <button v-for="(k, i) in ed.scene?.keys || []" :key="i" class="row" :class="{ on: M.key === i }" @click="M.playing = false; M.key = i">
    <span class="ic"><Icon name="diamond" /></span> key {{ i + 1 }} <small>{{ k.at }} s · {{ joints(k) }} joints</small>
  </button>
</template>
