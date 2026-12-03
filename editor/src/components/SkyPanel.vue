<script setup>
// The inspector's Sun & sky key (a scene's; the Look workspace opens it): looks to start from (small keys: the
// engine's presets and the project's content/looks/, written into the scene), the sky screen (SkyScope.vue) and its
// keys, and under it only what its focus changes: Sun (SunPanel.vue: the time, a mixer, where the scene is), Sky, Fog,
// Night (LookPanel.vue). In its bar: save this as one of the project's looks, and all of it as usual again.
// Shadows, lamps and quality: the Render key (RenderPanel.vue).
import { computed, ref, onMounted } from "vue";
import { state, batch } from "../store.js";
import * as A from "../actions.js";
import * as api from "../api.js";
import { lookOf, LOOK_PRESETS } from "@engine/scene/look.js";
import SkyScope from "./SkyScope.vue";
import SunPanel from "./SunPanel.vue";
import LookPanel from "./LookPanel.vue";

const look = computed(() => (state.version, lookOf(state.scene)));
const ownLooks = ref([]);
const loadLooks = async () => { try { ownLooks.value = await api.getLooks(); } catch { ownLooks.value = []; } };
onMounted(loadLooks);
const presets = computed(() => [...LOOK_PRESETS, ...ownLooks.value.map((l) => ({ ...l, icon: l.icon || "star", own: true }))]);
const preset = computed(() => look.value.preset);
const presetTip = (p) => `${p.label}: its sky, sun, fog, shadows and lamps, written into the scene (change any of it after)${p.own ? " · the project's" : ""}`;
async function saveAsLook() {
  const label = prompt("A name for this look (it's saved in the project's content/looks/)", presets.value.find((p) => p.id === preset.value)?.label || "My look");
  if (await A.saveLookPreset(label)) loadLooks();
}
const own = computed(() => !!(state.scene?.lighting || state.scene?.look?.sky || state.scene?.look?.environment || state.scene?.look?.fog || state.scene?.look?.night));
function usual() {
  batch("the sun and the sky as usual", () => {
    A.setSceneProp("lighting", undefined);
    for (const part of ["sky", "environment", "fog", "night"]) A.setSceneLook(part, null);
  });
}
</script>

<template>
  <section class="skypanel">
    <div class="head">
      <Icon name="sun" :size="14" /> Sun &amp; sky
      <span class="tools">
        <button class="ib" :disabled="!own" title="This sun and sky as one of the project's looks (content/looks/)" aria-label="Save as a look" @click="saveAsLook"><Icon name="save" :size="13" /></button>
        <button class="ib" :disabled="!own" title="The sun and the sky as usual: no sky, fog or night of its own" aria-label="As usual" @click="usual"><Icon name="rotate-ccw" :size="13" /></button>
      </span>
    </div>
    <!-- the looks to start from: a dial (golden hour, rainy day, party night…) -->
    <Rotary :value="preset" :options="presets.map((p) => ({ id: p.id, label: p.label, icon: p.icon, tip: presetTip(p) }))" label="A look to start from" @change="(id) => A.applyLookPreset(presets.find((p) => p.id === id))" />
    <SkyScope :focus="state.skyFocus" @focus="(f) => (state.skyFocus = f)" />
    <SunPanel v-if="state.skyFocus === 'sun'" />
    <LookPanel v-else />
  </section>
</template>

<style scoped>
.skypanel { display: flex; flex-direction: column; gap: 12px; padding: 12px; overflow: auto; }
.head { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; color: var(--ink-2); }
.tools { margin-left: auto; display: flex; gap: 4px; }
.ib { display: grid; place-items: center; width: 24px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.ib:disabled { opacity: .4; cursor: default; }
.presets { display: flex; flex-wrap: wrap; gap: 4px; }
.chip { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border: 0; border-radius: 11px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.chip.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
</style>
