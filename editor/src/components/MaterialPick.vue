<script setup>
// Pick a material (engine/core/materials.js): a swatch, the library by shelf, and :pencil: to open it (:palette: Materials).
// value: "@oak", a setting's name or "" · none: what "" is called (null: no "" choice) · settings: [[name, label]],
// the asset's material settings, offered first. Emits pick(value).
import { computed } from "vue";
import { state, open } from "../store.js";
import { MATERIAL_LIST, MATERIALS, MATERIAL_GROUPS, materialSwatch } from "@engine/index.js";
import { badgeText } from "@engine/core/badge.js";

const props = defineProps({ value: { type: String, default: "" }, none: { type: String, default: "— none" }, settings: { type: Array, default: () => [] }, tint: { type: String, default: "" } });
const emit = defineEmits(["pick"]);
const shelves = computed(() => (state.version, Object.entries(MATERIAL_GROUPS).map(([g, label]) => [label, MATERIAL_LIST.filter((m) => (m.group || "made") === g)]).filter(([, l]) => l.length)));
const current = computed(() => (state.version, props.value?.startsWith("@") ? MATERIALS[props.value.slice(1)] : null));
const swatch = computed(() => (current.value ? materialSwatch(current.value, 40, props.tint || undefined) : ""));
const edit = () => { const f = state.materials.find((m) => m.id === current.value?.id)?.file; if (f) open(f); };
</script>

<template>
  <span class="pick">
    <img v-if="swatch" :src="swatch" alt="">
    <select :value="value || ''" @change="emit('pick', $event.target.value)">
      <option v-if="none !== null" value="">{{ none }}</option>
      <optgroup v-if="settings.length" label="A setting (each placed copy picks)">
        <option v-for="[id, label] in settings" :key="id" :value="id">{{ label }}</option>
      </optgroup>
      <optgroup v-for="[label, list] in shelves" :key="label" :label="label">
        <option v-for="m in list" :key="m.id" :value="`@${m.id}`">{{ badgeText(m) }} {{ m.label }}</option>
      </optgroup>
      <option v-if="value && value.startsWith('@') && !current" :value="value">{{ value }} (no such material)</option>
    </select>
    <button v-if="current" class="btn small" :title="`Change ${current.label} (everything made of it changes)`" @click="edit"><Icon name="pencil" /></button>
  </span>
</template>

<style scoped>
.pick { display: flex; gap: 6px; align-items: center; min-width: 0; }
.pick img { width: 22px; height: 22px; flex: none; }
.pick select { flex: 1; min-width: 0; }
.btn.small { padding: 2px 6px; font-size: 12px; }
</style>
