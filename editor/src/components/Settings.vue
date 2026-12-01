<script setup>
// The editor's own settings (kept in this browser, not in the files): its theme, the key hints in the status bar,
// snapping, the panels' sizes. More can go here as sections.
import { state } from "../store.js";

const THEMES = [
  { id: "dark", label: "Graphite", hint: "a graphite device: hardware keys, black screens for the fields, a light cap for what's picked" },
  { id: "light", label: "Storybook", hint: "white panels on cream, navy for what's picked" },
  { id: "auto", label: "As the computer", hint: "Graphite or Storybook, as the computer is set (dark or light)" },
];
const SNAPS = { increment: "By steps (5 cm, 15°)", grid: "The grid (every 5 cm)", surface: "A surface (under the mouse)", corner: "A corner (under the mouse)" };
const emit = defineEmits(["reset-panels"]);
</script>

<template>
  <section class="settings">
    <div class="ptabs"><span class="ptab on"><Icon name="settings" /> Settings</span><span style="flex: 1" /><button class="close" title="Back to the work (Esc)" @click="state.page = null"><Icon name="x" /> Close</button></div>
    <div class="body">
      <h1>Settings</h1>
      <p class="hint">The editor's own, kept in this browser (not in the scene files).</p>

      <h2>Theme</h2>
      <div class="themes">
        <button v-for="t in THEMES" :key="t.id" class="theme" :class="{ on: state.settings.theme === t.id }" @click="state.settings.theme = t.id">
          <span class="swatch" :class="t.id"><i /><i /><i /></span>
          <b>{{ t.label }}</b>
          <small>{{ t.hint }}</small>
        </button>
      </div>

      <h2>Help</h2>
      <label class="line"><input v-model="state.settings.hints" type="checkbox"> The keys for what you can do now, in the status bar at the bottom <small>(what a tool asks for is always shown)</small></label>

      <h2>Snapping</h2>
      <label class="line"><input v-model="state.snap.on" type="checkbox"> On <kbd>Shift Tab</kbd></label>
      <div class="line">Onto
        <select v-model="state.snap.to" style="width: 260px">
          <option v-for="(label, k) in SNAPS" :key="k" :value="k">{{ label }}</option>
        </select>
      </div>

      <h2>Panels</h2>
      <div class="line">Drag the lines between them to size them (double-click: back as it was), a panel's tab to move it (outside the window: a window of its own); each workspace keeps its own. <button class="btn" @click="emit('reset-panels')">All back as they first were</button></div>
    </div>
  </section>
</template>

<style scoped>
.settings { display: flex; flex-direction: column; background: var(--panel); min-height: 0; }
.close { display: flex; align-items: center; gap: 5px; border: 0; background: none; color: var(--ink-2); cursor: pointer; padding: 0 12px; font-weight: 600; }
.body { overflow: auto; padding: 18px 28px 40px; max-width: 760px; }
h1 { font-size: 18px; margin: 0 0 4px; }
h2 { margin: 20px 0 10px; }
.themes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.theme { display: grid; gap: 4px; text-align: left; padding: 10px; border: 1px solid var(--line-2); border-radius: 4px; background: var(--field); cursor: pointer; }
.theme.on { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
.theme small { color: var(--ink-2); }
/* (a little picture of each: the frame, a panel, the scene) */
.swatch { display: grid; grid-template-columns: 1fr 2fr; grid-template-rows: 8px 40px; height: 48px; border-radius: 3px; overflow: hidden; border: 1px solid var(--line-2); margin-bottom: 4px; }
.swatch i:first-child { grid-column: 1 / 3; }
.swatch.light i:nth-child(1) { background: #FFFFFF; border-bottom: 1px solid #E6DCC8; }
.swatch.light i:nth-child(2) { background: #FFFFFF; border-right: 1px solid #E6DCC8; box-shadow: inset 0 14px 0 -10px #E7ECF8; }
.swatch.light i:nth-child(3) { background: #FAF5EC; }
.swatch.dark i:nth-child(1) { background: #141415; }
.swatch.dark i:nth-child(2) { background: #252527; box-shadow: inset 0 14px 0 -10px #E6E6E9; }
.swatch.dark i:nth-child(3) { background: #2A2A2C; }
.swatch.auto i:nth-child(1) { background: linear-gradient(90deg, #232323 50%, #FFFFFF 50%); }
.swatch.auto i:nth-child(2) { background: linear-gradient(90deg, #2B2B2B 50%, #FFFFFF 50%); }
.swatch.auto i:nth-child(3) { background: linear-gradient(90deg, #393939 50%, #FAF5EC 50%); }
.line { display: flex; align-items: center; gap: 8px; padding: 4px 0; }
.line small { color: var(--ink-2); }
input[type=checkbox] { accent-color: var(--accent); }
</style>
