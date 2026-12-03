<script setup>
// The editor's own settings (kept in this browser, not in the files): its theme, the key hints in the status bar,
// snapping, the panels' sizes. More can go here as sections.
import { ref } from "vue";
import { state } from "../store.js";
import { CATALOG, isOn, setPluginOn, reg } from "../plugins.js";
import PluginGraph from "./PluginGraph.vue";

const THEMES = [
  { id: "dark", label: "Graphite", hint: "a graphite device: hardware keys, black screens for the fields, a light cap for what's picked" },
  { id: "light", label: "Storybook", hint: "white panels on cream, navy for what's picked" },
  { id: "auto", label: "As the computer", hint: "Graphite or Storybook, as the computer is set (dark or light)" },
];
const SNAPS = { increment: "By steps (5 cm, 15°)", grid: "The grid (every 5 cm)", surface: "A surface (under the mouse)", corner: "A corner (under the mouse)" };
const emit = defineEmits(["reset-panels"]);
// the plugins (docs/plugins.md): the project's choice, in its engine.config.json; a switch starts the editor again with it
const busy = ref("");
const partsOf = (p) => { const n = reg.entries.filter((x) => x.plugin === p.id).length; return [p.engine && "its part of scenes", p.editor && (n ? `${n} thing${n > 1 ? "s" : ""} in the editor` : "the editor")].filter(Boolean).join(" · "); };
const labelOf = (id) => CATALOG.find((x) => x.id === id)?.label || id;
async function flip(p, yes) { busy.value = p.id; if (!(await setPluginOn(p.id, yes))) busy.value = ""; }
</script>

<template>
  <section class="settings">
    <div class="ptabs"><span class="ptab on"><Icon name="settings" /> Settings</span><span style="flex: 1" /><button class="close" title="Back to the work (Esc)" @click="state.page = null"><Icon name="x" /> Close</button></div>
    <div class="body">
      <h1>Settings</h1>
      <p class="hint">The editor's own, kept in this browser (not in the scene files); the plugins are the project's, in its engine.config.json.</p>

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

      <h2>Plugins</h2>
      <p class="hint">What this project uses, in its <code>engine.config.json</code> ("plugins"). Each sits under what it needs, the core at the top. One that's off (or whose need is off) leaves nothing in the editor (no tool, panel or button) and isn't built in scenes; a scene that has some of it keeps it as it is, and says so. A switch starts the editor again, your tabs as they were.</p>
      <p v-if="state.config?.solo" class="hint">The engine on its own uses all its plugins: open a project to choose.</p>
      <PluginGraph :on="reg.on" />
      <div class="plugs">
        <div v-for="p in CATALOG" :key="p.id" class="plug" :class="{ off: !isOn(p.id) }">
          <span class="pi"><Icon :name="p.icon" :size="18" /></span>
          <span class="pt"><b>{{ p.label }}</b> <small>{{ partsOf(p) }}</small><span class="pa">{{ p.about }}</span><span v-if="p.needs.length" class="pa needs">Needs {{ p.needs.map(labelOf).join(", ") }}<template v-if="p.needs.some((n) => !isOn(n))">: off till it's on</template></span></span>
          <Toggle :value="isOn(p.id)" :label="busy === p.id ? '…' : isOn(p.id) ? 'On' : 'Off'" :tip="`${p.label}: ${isOn(p.id) ? 'on' : 'off'} in this project`" :class="{ dis: state.config?.solo || !!busy }" @change="(v) => !state.config?.solo && !busy && flip(p, v)" />
        </div>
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
.plugs { display: grid; gap: 8px; }
.plug { display: grid; grid-template-columns: auto 1fr auto; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 10px; background: var(--panel-2); box-shadow: inset 0 0 0 1px var(--line); }
.plug.off { opacity: .62; }
.pi { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 9px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); }
.plug:not(.off) .pi { color: var(--active); }
.pt { display: grid; gap: 2px; min-width: 0; }
.pt small { color: var(--ink-3); font-weight: 500; }
.pa { font-size: 11.5px; color: var(--ink-2); }
.pa.needs { color: var(--ink-3); }
.dis { pointer-events: none; opacity: .5; }
.line { display: flex; align-items: center; gap: 8px; padding: 4px 0; }
.line small { color: var(--ink-2); }
input[type=checkbox] { accent-color: var(--accent); }
</style>
