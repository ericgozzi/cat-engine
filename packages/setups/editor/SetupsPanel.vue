<script setup>
// The Setups panel (the Setups plugin's: the engine's docs/plugins.md): the scene's setups, each with its eye (see it:
// the scene with it on; several at once, the later winning) and its key (edit it: what you do in the view goes into it,
// the scene underneath stays). Under the one being edited: what it adds, changes and hides (each picked by a click,
// taken back with ×) and who's in it (someone added at a spot, doing something). Every change: one undo step.
import { computed, ref, nextTick } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import { setupsOf, labelOf } from "../index.js";
import { shown, showSetups, toggleShown, toggleEditing } from "./index.js";

const ed = useEditor();
const file = computed(() => (ed.version, ed.lens, ed.file0 || {}));
const setups = computed(() => setupsOf(file.value));
const names = computed(() => Object.keys(setups.value));
const sh = computed(() => (ed.version, ed.lens, shown()));
const editing = computed(() => sh.value.editing);
const open = ref(null);   // (the one whose lists are open; the one being edited's are)
const detail = computed(() => (editing.value && setups.value[editing.value] ? editing.value : open.value && setups.value[open.value] ? open.value : null));
const S = computed(() => (detail.value ? setups.value[detail.value] : null));

const count = (s) => [
  s.add?.length && `+${s.add.length}`, s.change && Object.keys(s.change).length && `~${Object.keys(s.change).length}`,
  s.hide?.length && `−${s.hide.length}`, s.people?.length && `${s.people.length} people`,
].filter(Boolean).join(" · ") || "nothing yet";
const tip = (s) => `${s.add?.length || 0} added · ${Object.keys(s.change || {}).length} changed · ${s.hide?.length || 0} hidden · ${s.people?.length || 0} people`;
const relens = () => { const { on, editing: e } = shown(); if (on.length) showSetups(on, e); };

// ── new, renamed, deleted ──
const naming = ref(false), newLabel = ref(""), newInput = ref(null);
const idOf = (label) => {
  const base = (label.trim().toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : "")).replace(/^[^a-z]+/, "") || "setup");
  let id = base, k = 2;
  while (setups.value[id]) id = `${base}${k++}`;
  return id;
};
async function startNew() { naming.value = true; newLabel.value = ""; await nextTick(); newInput.value?.focus(); }
function makeNew() {
  const label = newLabel.value.trim();
  naming.value = false;
  if (!label) return;
  const id = idOf(label);
  ed.change(`new setup: ${label}`, (s) => { s.setups ||= {}; s.setups[id] = { label }; });
  toggleEditing(id);
  ed.status(`Editing ${label}: what you add, move or delete now is the setup's`);
}
function rename(name, label) {
  label = label.trim();
  if (!label || label === labelOf(file.value, name)) return;
  ed.change(`setup renamed: ${label}`, (s) => { s.setups[name].label = label; });
  relens();
}
function remove(name) {
  const { on, editing: e } = shown();
  if (on.includes(name)) showSetups(on.filter((n) => n !== name), e === name ? null : e);
  ed.change(`deleted the setup ${labelOf(file.value, name)}`, (s) => { delete s.setups[name]; if (!Object.keys(s.setups).length) delete s.setups; });
  if (open.value === name) open.value = null;
}
const setIcon = (name, icon) => { ed.change("the setup's icon", (s) => { if (icon) s.setups[name].icon = icon; else delete s.setups[name].icon; }); };

// ── its lists: picked in the view (when it's shown), taken back ──
const viewIndex = (list, test) => (ed.scene?.[list] || []).findIndex((x) => x._from && test(x._from));
const baseIndex = (name) => (file.value.layout || []).findIndex((x) => x.name === name);
const pickAdded = (k) => { const i = viewIndex("layout", (m) => m.add?.[0] === detail.value && m.add[1] === k); if (i >= 0) ed.select({ kind: "item", i }); else ed.status("Shown with the setup on (its eye)", false); };
const pickChanged = (name) => { const b = baseIndex(name), i = viewIndex("layout", (m) => m.base === b); if (i >= 0) ed.select({ kind: "item", i }); };
const pickPerson = (k) => { const i = viewIndex("locals", (m) => m.person?.[0] === detail.value && m.person[1] === k); if (i >= 0) ed.select({ kind: "local", i }); else ed.status("Shown with the setup on (its eye)", false); };
const edit = (what, fn) => { const n = detail.value; ed.select(null); ed.change(what, (s) => { fn(s.setups[n]); for (const k of ["add", "hide", "people"]) if (Array.isArray(s.setups[n][k]) && !s.setups[n][k].length) delete s.setups[n][k]; if (s.setups[n].change && !Object.keys(s.setups[n].change).length) delete s.setups[n].change; }); };
const unAdd = (k) => edit("taken out of the setup", (s) => s.add.splice(k, 1));
const unChange = (name) => edit(`${name}: as in the scene`, (s) => { delete s.change[name]; });
const unHide = (name) => edit(`${name}: shown again`, (s) => { s.hide = s.hide.filter((h) => h !== name); });
const unPerson = (k) => edit("someone out of the setup", (s) => s.people.splice(k, 1));
const changeSaid = (c) => Object.keys(c || {}).map((k) => (["x", "z", "y"].includes(k) ? "moved" : k === "turn" ? "turned" : k === "p" ? "colours" : k)).filter((v, i, a) => a.indexOf(v) === i).join(", ");
const assetName = (it) => `${it.asset}${it.at ? ` @ ${it.at}${it.point != null ? ` ${it.point + 1}` : ""}` : ""}`;

// ── someone in it: who, doing what, where (a spot of the scene) ──
const cast = computed(() => ed.cast || []);
const moves = computed(() => (ed.version, ed.files("moves").map((m) => m.id).sort()));
const spots = computed(() => { try { return ed.resolve(ed.scene || {}).spots || {}; } catch { return {}; } });
const who = ref(""), act = ref("idle"), where = ref("");
function addPerson() {
  const sp = spots.value[where.value];
  if (!who.value || !sp) return ed.status("Someone, and the spot they're at", false);
  const p = { who: who.value, look: `@${who.value}`, at: [Math.round(sp.x * 1000) / 1000, Math.round(sp.z * 1000) / 1000], turn: Math.round((sp.rot ?? 0) * 1000) / 1000, act: act.value || "idle", spot: where.value };
  if (sp.pose) p.pose = sp.pose;
  edit(`${who.value} in the setup`, (s) => { (s.people ||= []).push(p); });
}
const ICONS = ["layers", "tree-pine", "cake", "gift", "heart", "flower-2", "sun", "snowflake", "ghost", "party-popper", "utensils", "dumbbell", "sofa", "moon"];
</script>

<template>
  <div class="setups">
    <p v-if="!names.length && !naming" class="hint">
      A setup is the scene another way: for Christmas, yoga, a dinner for six. Make one, then add, move or delete things
      in the view: they go into it, the scene underneath stays as it is. The page switches setups on and off.
    </p>
    <div v-for="n in names" :key="n" class="row" :class="{ editing: editing === n }">
      <button class="x" :class="{ on: sh.on.includes(n) }" :title="sh.on.includes(n) ? 'Shown: click to hide it' : 'See the scene with it'" @click="toggleShown(n)"><Icon :name="sh.on.includes(n) ? 'eye' : 'eye-off'" /></button>
      <Icon :name="setups[n].icon || 'layers'" class="ic" />
      <input class="name" :value="labelOf(file, n)" :title="`${n}: ${tip(setups[n])}`" @change="(e) => rename(n, e.target.value)" @keydown.enter="(e) => e.target.blur()" />
      <button class="note" :title="tip(setups[n])" @click="open = open === n ? null : n">{{ count(setups[n]) }}</button>
      <button class="x" :class="{ on: editing === n }" :title="editing === n ? 'Editing it: click to stop (what you do then is the scene\'s)' : 'Edit it: what you add, move or delete goes into it'" @click="toggleEditing(n)"><Icon name="pencil" /></button>
      <button class="x del" title="Delete this setup" @click="remove(n)"><Icon name="trash-2" /></button>
    </div>
    <div class="keys">
      <template v-if="naming">
        <input ref="newInput" v-model="newLabel" class="name grow" placeholder="Its name: Christmas, Yoga…" @keydown.enter="makeNew" @keydown.esc="naming = false" @blur="makeNew" />
      </template>
      <button v-else class="mini" title="A new setup, edited at once" @click="startNew"><Icon name="plus" />New setup</button>
      <span class="sp" />
      <button v-if="sh.on.length" class="mini" title="The scene as it is, no setup on" @click="showSetups([])"><Icon name="eye-off" />As it is</button>
    </div>

    <div v-if="S" class="card">
      <div class="head">
        <b>{{ labelOf(file, detail) }}</b>
        <small v-if="editing === detail">what you do in the view goes in here</small>
        <small v-else-if="!sh.on.includes(detail)">its eye shows it in the view</small>
      </div>
      <div class="icons">
        <button v-for="ic in ICONS" :key="ic" class="x" :class="{ on: (S.icon || 'layers') === ic }" :title="ic" @click="setIcon(detail, ic === 'layers' ? null : ic)"><Icon :name="ic" /></button>
      </div>

      <h4 v-if="S.add?.length"><Icon name="plus" /> Adds</h4>
      <div v-for="(it, k) in S.add || []" :key="`a${k}`" class="it">
        <button class="lnk" @click="pickAdded(k)">{{ assetName(it) }}</button>
        <small v-if="it.size && it.size !== 1">× {{ it.size }}</small>
        <button class="x sm" title="Take it out of the setup" @click="unAdd(k)"><Icon name="x" /></button>
      </div>
      <h4 v-if="S.change && Object.keys(S.change).length"><Icon name="move" /> Changes</h4>
      <div v-for="(c, name) in S.change || {}" :key="`c${name}`" class="it">
        <button class="lnk" @click="pickChanged(name)">{{ name }}</button>
        <small>{{ changeSaid(c) }}</small>
        <button class="x sm" title="As it is in the scene" @click="unChange(name)"><Icon name="undo-2" /></button>
      </div>
      <h4 v-if="S.hide?.length"><Icon name="eye-off" /> Hides</h4>
      <div v-for="name in S.hide || []" :key="`h${name}`" class="it">
        <button class="lnk" @click="pickChanged(name)">{{ name }}</button>
        <button class="x sm" title="Shown again" @click="unHide(name)"><Icon name="eye" /></button>
      </div>
      <h4><Icon name="users" /> People</h4>
      <div v-for="(p, k) in S.people || []" :key="`p${k}`" class="it">
        <button class="lnk" @click="pickPerson(k)">{{ p.who || p.look || "someone" }}</button>
        <small>{{ p.act || "idle" }}{{ p.spot ? ` · ${p.spot}` : "" }}</small>
        <button class="x sm" title="Out of the setup" @click="unPerson(k)"><Icon name="x" /></button>
      </div>
      <div class="add">
        <select v-model="who" title="Who"><option value="" disabled>who</option><option v-for="c in cast" :key="c.id" :value="c.id">{{ c.label || c.id }}</option></select>
        <select v-model="act" title="Doing what"><option v-for="m in moves" :key="m" :value="m">{{ m }}</option></select>
        <select v-model="where" title="At which spot"><option value="" disabled>where</option><option v-for="(s, id) in spots" :key="id" :value="id">{{ id }}</option></select>
        <button class="x" title="Add them" @click="addPerson"><Icon name="user-plus" /></button>
      </div>
      <p v-if="!cast.length" class="hint">The project's cast (engine.config.json) is who can be in a setup.</p>
    </div>
  </div>
</template>

<style scoped>
.setups { display: grid; align-content: start; gap: 4px; padding: 8px 0; flex: 1; min-height: 0; overflow-y: auto; }
.hint { margin: 2px 12px 6px; color: var(--ink-2); font-size: 11px; line-height: 1.45; }
.row { display: flex; align-items: center; gap: 5px; margin: 0 8px; padding: 2px 4px; border-radius: 9px; }
.row .del { opacity: 0; }
.row:hover .del, .row .del:focus-visible { opacity: 1; }
.row.editing { box-shadow: inset 0 0 0 1.5px var(--yellow, #ffd23f); }
.ic { flex: none; opacity: 0.75; }
.name { flex: 1; min-width: 0; height: 24px; border: 0; border-radius: 6px; padding: 0 6px; background: transparent; color: var(--ink); font: inherit; font-size: 12px; font-weight: 600; }
.name:hover, .name:focus { background: var(--panel-2); outline: none; box-shadow: inset 0 0 0 1px var(--line); }
.name.grow { flex: 1; }
.note { flex: none; max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border: 0; background: none; color: var(--ink-2); font-size: 10.5px; cursor: pointer; padding: 0 2px; }
.keys { display: flex; align-items: center; gap: 5px; margin: 6px 12px 2px; }
.sp { flex: 1; }
.x { background: var(--key); width: 24px; height: 24px; color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; border: 0; border-radius: 7px; flex: none; place-items: center; padding: 0; display: grid; }
.x.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.x.sm { width: 20px; height: 20px; border-radius: 6px; }
.mini { background: var(--key); height: 24px; color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; border: 0; border-radius: 7px; flex: none; align-items: center; gap: 4px; padding: 0 8px; font-size: 10.5px; font-weight: 600; display: inline-flex; }
.mini.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.card { background: var(--panel-2); box-shadow: inset 0 0 0 1px var(--line); border-radius: 10px; gap: 4px; margin: 6px 12px 4px; padding: 8px; display: grid; }
.head { display: flex; align-items: baseline; gap: 8px; }
.head small, .it small { color: var(--ink-2); font-size: 10.5px; }
.icons { display: flex; flex-wrap: wrap; gap: 4px; margin: 2px 0 4px; }
h4 { display: flex; align-items: center; gap: 5px; margin: 6px 0 1px; font-size: 10.5px; color: var(--ink-2); text-transform: uppercase; letter-spacing: 0.04em; }
.it { display: flex; align-items: center; gap: 6px; min-height: 22px; }
.lnk { flex: 1; min-width: 0; text-align: left; border: 0; background: none; color: var(--ink); font: inherit; font-size: 12px; cursor: pointer; padding: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lnk:hover { text-decoration: underline; }
.add { display: flex; gap: 4px; align-items: center; margin-top: 4px; }
.add select { flex: 1; min-width: 0; height: 24px; border-radius: 6px; border: 0; background: var(--panel); color: var(--ink); box-shadow: inset 0 0 0 1px var(--line); font-size: 11px; }
</style>
