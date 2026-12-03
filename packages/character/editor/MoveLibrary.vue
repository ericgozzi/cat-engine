<script setup>
// The animations, in the library (the Characters plugin's part of it): click one to open it. find: the library's search.
import { computed } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import { MOVE_LIST } from "../lib/engine.js";
const props = defineProps({ find: { type: String, default: "" } });
const ed = useEditor();
const list = computed(() => (ed.version, MOVE_LIST.filter((m) => !props.find || `${m.label} ${m.id}`.toLowerCase().includes(props.find.toLowerCase()))));
</script>

<template>
  <div class="groups">
    <div class="group">
      <div class="glabel"><Icon name="person" /> Animations</div>
      <div class="tiles">
        <button v-for="m in list" :key="m.id" class="tile" :class="{ on: ed.scene?.id === m.id }" :title="m.label" @click="ed.open(ed.fileOf('moves', m.id))">
          <span class="scr"><Badge :of="m" kind="move" :size="22" /></span><small>{{ m.label }}</small>
        </button>
      </div>
    </div>
  </div>
</template>
