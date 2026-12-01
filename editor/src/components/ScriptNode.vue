<script setup>
// One box of a script (ScriptView.vue's graph), read top to bottom: its ways in along the top (a "when" has none: it
// starts a chain), its title in its group's colour, its settings right on it (the rare ones behind ⋯), its ways out
// along the bottom (one, or yes / no, there / setting off…). Changing a setting changes the script (undoable).
import { computed, ref, inject, watch } from "vue";
import { Handle, Position } from "@vue-flow/core";
import { SCRIPT_NODES, outsOf, insOf, endingsOf, inputsOf } from "@engine/index.js";
import { state, open } from "../store.js";
import * as api from "../api.js";
import { badgeText } from "@engine/core/badge.js";

const ed = inject("scriptEditor");
const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const node = computed(() => props.data.node);
const def = computed(() => SCRIPT_NODES[node.value.type] || { group: "flow", icon: "help", label: node.value.type, fields: [] });
const outs = computed(() => outsOf(node.value));
const ins = computed(() => insOf(node.value));
const opened = ref(false);
const fields = computed(() => def.value.fields.filter((f) => !f.more || opened.value || (node.value[f.key] ?? "") !== ""));
const hidden = computed(() => def.value.fields.some((f) => f.more) && !opened.value && def.value.fields.some((f) => f.more && (node.value[f.key] ?? "") === ""));
// (the ports spread along the edge: a third, two thirds…)
const spread = (i, n) => ({ left: `${((i + 1) / (n + 1)) * 100}%` });

const value = (f) => node.value[f.key] ?? f.default ?? "";
// (a choice's words: how it's shown)
const CHOICE = { walk: ":footprints: walking", run: ":rabbit: running", cycle: ":bike: by bike", drive: ":car: by car", open: "opens", close: "closes", toggle: "opens or closes",
  closeup: "close up", portrait: "a portrait", full: "all of them", wide: "wide", right: "right hand", left: "left hand" };
async function set(f, v) {
  if (f.kind === "number") return ed.setField(node.value.id, f.key, v === "" ? undefined : Number(v));
  if (f.kind === "bool") return ed.setField(node.value.id, f.key, v);
  // (:play: a script: how it can end are this box's ways out)
  if (f.kind === "script") return ed.setFields(node.value.id, { [f.key]: v, ends: await endsOf(v) });
  ed.setField(node.value.id, f.key, typeof v === "string" ? v.trim() : v);
}
async function endsOf(file) {
  if (!file?.endsWith(".json")) return undefined;
  const ends = endingsOf(await api.readFile(file).catch(() => null));
  return ends.length > 1 ? ends : undefined;
}
// (a script: open it, in :puzzle: Scripts)
const openScript = (file) => { state.page = null; open(file); };
// :play: a script's inputs: what this box gives it (with: { name: value }; empty: the script's default)
const wants = ref([]);
watch(() => node.value.type === "script" && node.value.script, async (file) => {
  wants.value = typeof file === "string" && file.endsWith(".json") ? inputsOf(await api.readFile(file).catch(() => null)) : [];
}, { immediate: true });
function give(name, v) {
  const w = { ...(node.value.with || {}) };
  if (v === "" || v === undefined) delete w[name]; else w[name] = v;
  ed.setFields(node.value.id, { with: Object.keys(w).length ? w : undefined });
}
const givenOf = (e, inp) => (inp.kind === "number" && e.target.value !== "" ? Number(e.target.value) : e.target.value.trim());
</script>

<template>
  <div class="box" :class="[def.group, { on: selected, live: data.live, bad: !!data.bad }]">
    <Handle v-for="(i, k) in ins" :id="i" :key="i" type="target" :position="Position.Top" class="port in" :style="spread(k, ins.length)" :title="ins.length > 1 ? `way in ${k + 1}` : 'in'" />
    <div class="title"><span class="em"><Icon :name="def.icon" /></span> {{ def.label }}<span v-if="data.bad" class="warn" :title="data.bad"><Icon name="warning" /></span></div>
    <div v-if="fields.length" class="fields nodrag nopan">
      <label v-for="f in fields" :key="f.key" :class="{ check: f.kind === 'bool' }">
        <template v-if="f.kind === 'bool'">
          <input type="checkbox" :checked="value(f) !== false" @change="set(f, $event.target.checked)"> {{ f.label }}
        </template>
        <template v-else>
          <span class="lbl">{{ f.label }}</span>
          <span v-if="f.kind === 'color'" class="row">
            <input type="color" :value="value(f) || '#FFD58A'" @change="set(f, $event.target.value)">
            <button v-if="node[f.key]" class="x" title="As it is" @click.prevent="set(f, '')"><Icon name="x" /></button>
          </span>
          <select v-else-if="f.kind === 'choice'" :value="value(f)" @change="set(f, $event.target.value)">
            <option v-if="f.optional" value="">(as usual)</option>
            <option v-for="o in f.options" :key="o" :value="o">{{ CHOICE[o] || o }}</option>
          </select>
          <span v-else-if="f.kind === 'script'" class="row">
            <select :value="value(f)" @change="set(f, $event.target.value)">
              <option value="">Pick a script…</option>
              <option v-for="x in state.scripts" :key="x.file" :value="x.file">{{ badgeText(x) }} {{ x.label }}{{ x.code ? " (.js)" : "" }}</option>
            </select>
            <button v-if="value(f)" class="x" title="Open it (Scripts)" @click.prevent="openScript(value(f))"><Icon name="external-link" /></button>
          </span>
          <input v-else :type="f.kind === 'number' ? 'number' : 'text'" :step="f.kind === 'number' ? 0.5 : undefined" :list="data.lists?.[f.kind] ? `script-names-${f.kind}` : undefined"
            :value="value(f)" :placeholder="f.optional ? '(empty)' : ''" @change="set(f, $event.target.value)" @keydown.enter="$event.target.blur()">
        </template>
      </label>
      <label v-for="inp in wants" :key="`with.${inp.name}`" class="given">
        <span class="lbl">${{ inp.name }}</span>
        <input :type="inp.kind === 'number' ? 'number' : 'text'" :list="data.lists?.[inp.kind] ? `script-names-${inp.kind}` : undefined" :value="node.with?.[inp.name] ?? ''"
          :placeholder="String(inp.default ?? '') || '(empty)'" :title="`What it's given (empty: the script's own, ${inp.default || 'nothing'})`"
          @change="give(inp.name, givenOf($event, inp))" @keydown.enter="$event.target.blur()">
      </label>
      <button v-if="hidden" class="more" title="Its other settings" @click="opened = true">⋯</button>
    </div>
    <div v-if="outs.length > 1" class="outs"><span v-for="o in outs" :key="o.id" :class="o.id">{{ o.label }}</span></div>
    <Handle v-for="(o, k) in outs" :id="o.id" :key="o.id" type="source" :position="Position.Bottom" class="port" :class="o.id" :style="spread(k, outs.length)" :title="o.label || 'then'" />
    <p v-if="data.bad" class="badline">{{ data.bad }}</p>
  </div>
</template>

<style scoped>
/* the groups' colours: when (orange), a world's scripts (pink), someone (blue), the world (green), the camera (purple), wait / choose (yellow) */
.box { --c: #8A93A6; --soft: rgba(138, 147, 166, 0.14); position: relative; width: 200px; border-radius: 10px; background: var(--panel); border: 1px solid var(--line-2); border-top: 0;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1); font-size: 12px; color: var(--ink); overflow: visible; }
.box.when { --c: #E8833A; --soft: rgba(232, 131, 58, 0.14); border-radius: 18px 18px 10px 10px; }
.box.someone { --c: #3B7DD8; --soft: rgba(59, 125, 216, 0.14); }
.box.world { --c: #3FA266; --soft: rgba(63, 162, 102, 0.14); }
.box.camera { --c: #8E5BD8; --soft: rgba(142, 91, 216, 0.14); }
.box.flow { --c: #D9A920; --soft: rgba(217, 169, 32, 0.16); }
.box.story { --c: #D2457A; --soft: rgba(210, 69, 122, 0.13); width: 220px; }
.title { padding: 6px 10px; border-radius: inherit; border-bottom-left-radius: 0; border-bottom-right-radius: 0; background: var(--c); color: #FFF; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.box.flow .title { color: #2A2206; }
.em { margin-right: 2px; }
.warn { float: right; }
.fields { display: grid; gap: 4px; padding: 7px 10px 9px; background: var(--soft); border-radius: 0 0 10px 10px; cursor: default; }
.fields label { display: grid; gap: 1px; font-size: 10.5px; color: var(--ink-2); }
.fields label.check { display: flex; align-items: center; gap: 5px; font-size: 11px; }
.fields input[type=text], .fields input[type=number] { width: 100%; height: 22px; padding: 1px 6px; font-size: 11.5px; box-sizing: border-box; }
.fields select { flex: 1; min-width: 0; height: 22px; font-size: 11.5px; }
.fields input[type=color] { width: 40px; height: 22px; padding: 0; }
.row { display: flex; gap: 4px; align-items: center; }
.x, .more { border: 0; background: none; color: var(--ink-3); cursor: pointer; padding: 0 4px; }
.more { justify-self: start; font-size: 14px; line-height: 1; }
.given .lbl { font: 600 10.5px var(--mono); color: var(--c); }
.outs { display: flex; justify-content: space-around; padding: 2px 6px 6px; font-size: 10px; color: var(--ink-2); }
.outs .no { color: var(--red); }
.badline { margin: 0; padding: 4px 10px 6px; font-size: 10.5px; color: var(--red); }
.box.on { outline: 2px solid var(--c); outline-offset: 2px; }
.box.live { box-shadow: 0 0 0 4px var(--soft), 0 0 12px var(--c); }
.box.bad { border-color: var(--red); }
.port { width: 11px; height: 11px; border: 2px solid var(--panel); background: var(--c); }
.port.in { background: var(--ink-3); }
.port.no { background: var(--red); }
.port.off { background: var(--ink-2); }
</style>
