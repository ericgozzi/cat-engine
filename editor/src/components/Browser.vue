<script setup>
// :folder-open: The browser: every scene, asset, material, character and animation as a card with its picture (thumbs.js), by
// kind and group on the left (:history: the ones opened last first), found by typing, sorted, bigger or smaller. Click a card:
// what it is on the right (where it's used, its file, whose it is); double-click or Enter: open it. An asset can be
// placed in the scene that's open, a material painted on its parts. ＋ New makes one (in your project). In a project,
// each card says whose it is: the starter pack's (read-only: your first change makes your copy) or yours.
import { docEntry, docKnown } from "../plugins.js";
import { computed, ref, watch, onMounted } from "vue";
import { plainLabel } from "../icons.js";
import { state, open, askNew, isCast, select, deleteScene } from "../store.js";
import * as api from "../api.js";
import { LIBRARY_BY_ID, MATERIALS, CHARACTERS, MOVES } from "@engine/index.js";
import { thumb } from "../thumbs.js";
import Thumb from "./Thumb.vue";
import { badgeOf } from "@engine/core/badge.js";

const KINDS = [
  { id: "recent", icon: "history", label: "Recent" },
  { id: "scene", icon: "clapperboard", label: "Scenes" },
  { id: "asset", icon: "puzzle", label: "Assets" },
  { id: "material", icon: "palette", label: "Materials" },
  { id: "character", icon: "smile", label: "Characters" },
  { id: "move", icon: "music", label: "Moves" },
];
const GROUPS = {
  scenes: ":house: Scenes", "scenes/islands": ":tree-palm: Islands", "content/islands": ":tree-palm: Islands", starter: ":toolbox: Starter pack",
  nature: ":tree: Nature", furniture: ":armchair: Furniture", home: ":house: Home", lights: ":lightbulb: Lights", people: ":smile: People", made: ":puzzle: Made", decor: ":ribbon: Decor",
  moments: ":sparkles: Moments", reminders: ":bell: Reminders", party: ":party-popper: Party", town: ":building-2: Town",
  wood: ":rectangle: Wood", paint: ":paintbrush: Paint", fabric: ":spool: Fabric", metal: ":wrench: Metal", stone: ":mountain: Stone", glass: ":app-window: Glass",
  cast: ":star: The cast", others: ":smile: Others", stand: ":person: Standing", sit: ":armchair: Sitting", chair: ":armchair: On a chair", sofa: ":sofa: On a sofa", bed: ":bed: In bed", lie: ":bed-single: Lying",
};
const groupLabel = (g) => plainLabel(GROUPS[g] || g);
// what an asset is now, as text (its picture is drawn again when it changes; one made in code: its id)
const stampOf = (id, d) => { try { return `${id}:${JSON.stringify(d)}`; } catch { return `code:${id}`; } };

// ── the cards: one list per kind, each { kind, file, id, emoji, label, group, what, stamp, code, starter } ──
const solo = computed(() => !!state.config?.solo);   // (the engine on its own: everything is the starter pack, and yours to change)
const all = computed(() => {
  state.version;   // (the file being edited: its picture follows it)
  const cur = (file, data) => (file === state.file && state.scene ? state.scene : data);
  const starter = (x) => !solo.value && x.layer === "starter";
  return {
    scene: state.scenes.map((s) => ({ kind: "scene", file: s.file, id: s.id, badge: badgeOf(s), label: s.label || s.id, starter: starter(s),
      group: starter(s) ? "starter" : s.file.split("/").slice(0, -1).join("/") || "scenes",
      stamp: s.file === state.file ? JSON.stringify(state.scene) : s.file })),
    // (the server says which are files the editor can change: data true; what they are is the engine's library)
    asset: state.assets.map((a) => {
      const d = cur(a.file, LIBRARY_BY_ID[a.id]) || {};
      return { kind: "asset", file: a.file, id: a.id, badge: badgeOf(d), label: d.label || a.id, group: d.group || "made", code: !a.data, starter: starter(a), stamp: stampOf(a.id, d) };
    }),
    material: state.materials.map((m) => {
      const d = cur(m.file, MATERIALS[m.id]) || { id: m.id };
      return { kind: "material", file: m.file, id: m.id, badge: badgeOf(d), label: d.label || m.id, group: d.group || "made", starter: starter(m), what: d };
    }),
    character: state.characters.map((c) => {
      const d = cur(c.file, CHARACTERS[c.id]) || { id: c.id };
      return { kind: "character", file: c.file, id: c.id, badge: badgeOf(d), label: d.label || c.id, group: isCast(c.id) ? "cast" : "others", starter: starter(c), what: d };
    }),
    move: state.moves.map((f) => {
      const m = MOVES[f.id] || { id: f.id }, d = cur(f.file, m);
      return { kind: "move", file: f.file, id: f.id, badge: badgeOf(d), label: d.label || f.id, group: d.pose || "stand", starter: starter(f), what: d };
    }),
  };
});
const byFile = computed(() => new Map(Object.values(all.value).flat().map((c) => [c.file, c])));
const kinds = computed(() => KINDS.filter((k) => !docKnown(k.id) || docEntry(k.id)).filter((k) => k.id !== "character" || state.config?.content?.characters)
  .map((k) => ({ ...k, n: k.id === "recent" ? recentCards.value.length : all.value[k.id].length })));
const recentCards = computed(() => state.recent.map((f) => byFile.value.get(f)).filter(Boolean));
const kind = computed(() => state.browse.kind);
const cardsOfKind = computed(() => (kind.value === "recent" ? recentCards.value : all.value[kind.value] || []));
const groups = computed(() => {
  if (kind.value === "recent") return [];
  const n = {};
  for (const c of cardsOfKind.value) n[c.group] = (n[c.group] || 0) + 1;
  return Object.entries(n).map(([id, count]) => ({ id, count, label: groupLabel(id) })).sort((a, b) => a.label.localeCompare(b.label));
});
const setKind = (k) => { state.browse.kind = k; state.browse.group = null; picked.value = null; };

// ── where things are used: every scene read once (also their pictures) ──
const sceneJson = new Map();
const loadScene = (file) => { if (!sceneJson.has(file)) sceneJson.set(file, api.readFile(file).catch(() => null)); return sceneJson.get(file); };
const scenesText = ref(null);   // [{ file, label, json, text }]
onMounted(async () => {
  const list = await Promise.all(state.scenes.map(async (s) => { const json = s.file === state.file ? state.scene : await loadScene(s.file); return json && { file: s.file, label: s.label || s.id, badge: badgeOf(s), kind: "scene", json, text: JSON.stringify(json) }; }));
  scenesText.value = list.filter(Boolean);
});
const assetsText = computed(() => state.assets.map((a) => ({ a, d: LIBRARY_BY_ID[a.id] })).filter(({ d }) => d).map(({ a, d }) => ({ file: a.file, label: d.label || a.id, badge: badgeOf(d), kind: "asset", text: stampOf(a.id, d) })));
/** Where it's used: [{ file, label, badge, kind }] (scenes; a material: assets too), or null (not counted). */
function usedIn(c) {
  if (!scenesText.value) return null;
  if (c.kind === "asset") return scenesText.value.filter((s) => (s.json.layout || []).some((it) => it.asset === c.id));
  if (c.kind === "material") return [...scenesText.value, ...assetsText.value].filter((s) => s.text.includes(`"@${c.id}"`));
  if (c.kind === "move") return scenesText.value.filter((s) => s.text.includes(`"act":"${c.id}"`));
  return null;
}
const uses = computed(() => new Map(cardsOfKind.value.map((c) => [c.file, usedIn(c)])));

// ── what's shown: found, by group, sorted ──
const find = ref("");
const sort = ref((() => { try { return localStorage.getItem("editor-browse-sort") || "name"; } catch { return "name"; } })());
const size = ref((() => { try { return localStorage.getItem("editor-browse-size") || "m"; } catch { return "m"; } })());
watch([sort, size], () => { try { localStorage.setItem("editor-browse-sort", sort.value); localStorage.setItem("editor-browse-size", size.value); } catch {} });
const unused = ref(false);
const countable = computed(() => ["asset", "material", "move"].includes(kind.value));
const cards = computed(() => {
  const q = find.value.trim().toLowerCase();
  let list = cardsOfKind.value.filter((c) => (!state.browse.group || c.group === state.browse.group) && (!q || `${c.label} ${c.id} ${groupLabel(c.group)}`.toLowerCase().includes(q)));
  if (unused.value && countable.value) list = list.filter((c) => uses.value.get(c.file)?.length === 0);
  if (kind.value === "recent") return list;
  const by = { name: (a, b) => a.label.localeCompare(b.label), group: (a, b) => groupLabel(a.group).localeCompare(groupLabel(b.group)) || a.label.localeCompare(b.label),
    used: (a, b) => (uses.value.get(b.file)?.length ?? -1) - (uses.value.get(a.file)?.length ?? -1) || a.label.localeCompare(b.label) };
  return [...list].sort(by[sort.value] || by.name);
});
const SIZES = { s: 128, m: 176, l: 248 };

// ── a card picked: what it is; open it ──
const picked = ref(null);
const pickedCard = computed(() => (picked.value && byFile.value.get(picked.value)) || null);
const pickedUses = computed(() => pickedCard.value && usedIn(pickedCard.value));
function openCard(c) {
  if (!c || c.code) return;
  state.page = null;
  if (c.file !== state.file) open(c.file);
}
// (an asset: placed in the scene that's open; a material: its parts painted with it)
const sceneOpen = computed(() => state.doc === "scene" && state.scene);
function place(c) { state.page = null; state.tool = null; select(null); state.placing = c.id; }
function paint(c) { state.page = null; state.tool = null; select(null); state.placing = `@mat:${c.id}`; }
const pictureOf = (c) => () => (c.kind === "scene" ? loadScene(c.file).then((json) => json && thumb("scene", c.file === state.file ? state.scene : json, c.stamp)) : thumb(c.kind, c.kind === "asset" ? c.id : c.what, c.stamp));
const keys = (e) => {
  if (e.key === "Enter" && pickedCard.value) openCard(pickedCard.value);
};
const searchEl = ref(null);
onMounted(() => { searchEl.value?.focus(); picked.value = state.file; });
const NEW = { scene: ":plus: New scene", asset: ":plus: New asset", material: ":plus: New material", character: ":plus: New character", move: ":plus: New animation" };
// :trash: a scene of yours (the engine on its own: any of its scenes), after asking
async function removeScene(c) {
  if (!confirm(`Delete the scene “${c.label}” (${c.file})? Its file goes${state.config?.solo ? "" : " (git has it back, if you committed it)"}.`)) return;
  try { await deleteScene(c.file); picked.value = null; } catch (e) { alert(`Couldn't delete it: ${e.message}`); }
}
// whose it is, said in a line (the engine on its own: nothing to say, it's all the starter pack's)
const whose = (c) => (solo.value ? null : c.code && c.starter ? "The starter pack's, written as code: change it in the engine (cat run engine)"
  : c.starter ? "The starter pack's: your first change makes your own copy in the project (theirs stays as it was)" : "Yours: in your project");
</script>

<template>
  <section class="browser" @keydown="keys">
    <div class="ptabs"><span class="ptab on"><Icon name="folder-open" /> Browse</span><span style="flex: 1" /><button class="close" title="Back to the work (Esc)" @click="state.page = null"><Icon name="x" /> Close</button></div>
    <div class="cols">
      <!-- the kinds, and the groups of the one shown -->
      <nav class="side">
        <template v-for="k in kinds" :key="k.id">
          <button class="kind" :class="{ on: kind === k.id && !state.browse.group }" @click="setKind(k.id)"><span class="ic"><Icon :name="k.icon" /></span> {{ k.label }} <small>{{ k.n }}</small></button>
          <template v-if="kind === k.id">
            <button v-for="g in groups" :key="g.id" class="grp" :class="{ on: state.browse.group === g.id }" @click="state.browse.group = state.browse.group === g.id ? null : g.id">{{ g.label }} <small>{{ g.count }}</small></button>
          </template>
        </template>
      </nav>

      <!-- the cards -->
      <div class="main">
        <div class="bar">
          <input ref="searchEl" v-model="find" type="text" class="find" :placeholder="`Find in ${kinds.find((k) => k.id === kind)?.label.toLowerCase()}…`" aria-label="Find">
          <select v-if="kind !== 'recent'" v-model="sort" aria-label="Sort" title="In what order">
            <option value="name">A → Z</option>
            <option value="group">By group</option>
            <option v-if="countable" value="used">Most used</option>
          </select>
          <label v-if="countable" class="opt" title="Not in any scene (a material: nor in any asset)"><input v-model="unused" type="checkbox"> Unused only</label>
          <span class="sp" />
          <span class="seg" title="How big the cards are">
            <button v-for="(px, k) in SIZES" :key="k" :class="{ on: size === k }" @click="size = k">{{ k.toUpperCase() }}</button>
          </span>
          <button v-if="NEW[kind]" class="btn" @click="askNew(kind)"><Label :text="NEW[kind]" /></button>
        </div>
        <div class="grid" :style="{ gridTemplateColumns: `repeat(auto-fill, minmax(${SIZES[size]}px, 1fr))` }">
          <button v-for="c in cards" :key="c.file" class="card" :class="{ on: picked === c.file, open: c.file === state.file, code: c.code }"
            :title="c.code ? `${c.label}: made in code (not editable here)` : `${c.label} · double-click to open`" @click="picked = c.file" @dblclick="openCard(c)">
            <Thumb :of="c" :kind="c.kind" :load="pictureOf(c)" :stamp="c.stamp || ''" />
            <span class="name"><Badge :of="c" :kind="c.kind" /> {{ c.label }}</span>
            <span class="meta">{{ kind === "recent" ? kinds.find((k) => k.id === c.kind)?.label : groupLabel(c.group) }}<template v-if="uses.get(c.file)"> · {{ uses.get(c.file).length ? `in ${uses.get(c.file).length}` : "unused" }}</template></span>
            <span v-if="c.file === state.file" class="badge">open</span>
            <span v-else-if="c.code" class="badge soft">code</span>
            <span v-if="!solo" class="layer" :class="{ mine: !c.starter }" :title="whose(c)"><Label :text="c.starter ? ':toolbox: starter' : ':folder: yours'" /></span>
          </button>
          <p v-if="!cards.length" class="hint empty">Nothing {{ find ? `called “${find}”` : "here" }}.</p>
        </div>
      </div>

      <!-- the one picked -->
      <aside class="info">
        <template v-if="pickedCard">
          <Thumb :of="pickedCard" :kind="pickedCard.kind" :load="pictureOf(pickedCard)" :stamp="pickedCard.stamp || ''" class="big" />
          <h1><Badge :of="pickedCard" :kind="pickedCard.kind" :size="20" /> {{ pickedCard.label }}</h1>
          <div class="facts">
            <span>Name</span><code>{{ pickedCard.id }}</code>
            <span>Group</span><span>{{ groupLabel(pickedCard.group) }}</span>
            <span>File</span><code class="file" :title="pickedCard.file">{{ pickedCard.file }}</code>
            <template v-if="whose(pickedCard)"><span>Whose</span><span class="whose">{{ whose(pickedCard) }}</span></template>
          </div>
          <div class="acts">
            <button v-if="pickedCard.file === state.file" class="btn primary" title="It's the one open: back to it (Esc)" @click="state.page = null"><Icon name="check" /> Open now · back to it</button>
            <button v-else class="btn primary" :disabled="pickedCard.code" @click="openCard(pickedCard)">{{ pickedCard.code ? "Made in code" : "Open (Enter)" }}</button>
            <button v-if="pickedCard.kind === 'scene' && !pickedCard.starter" class="btn danger" title="Delete this scene (its file)" @click="removeScene(pickedCard)"><Icon name="trash" /> Delete</button>
            <button v-if="pickedCard.kind === 'asset' && sceneOpen" class="btn" :title="`Then click where it goes in ${state.scene.label || state.scene.id}`" @click="place(pickedCard)"><Icon name="plus" /> Place in {{ state.scene.label || state.scene.id }}</button>
            <button v-if="pickedCard.kind === 'material' && (sceneOpen || state.doc === 'asset')" class="btn" title="Then click parts: they're made of it" @click="paint(pickedCard)"><Icon name="palette" /> Paint parts with it</button>
          </div>
          <template v-if="pickedUses">
            <h2>Used in · {{ pickedUses.length }}</h2>
            <button v-for="u in pickedUses" :key="u.file" class="use" @click="state.page = null; u.file !== state.file && open(u.file)"><Badge :of="u" :kind="u.kind" /> {{ u.label }}</button>
            <p v-if="!pickedUses.length" class="hint">Nowhere yet.</p>
          </template>
        </template>
        <p v-else class="hint">Click a card to see what it is; double-click to open it.</p>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.browser { display: flex; flex-direction: column; background: var(--panel); min-height: 0; }
.close { border: 0; background: none; color: var(--ink-2); cursor: pointer; padding: 0 12px; font-weight: 600; }
.cols { flex: 1; min-height: 0; display: grid; grid-template-columns: 210px minmax(0, 1fr) 300px; }
.side { overflow: auto; padding: 6px 0; background: var(--panel-2); border-right: 1px solid var(--line); display: flex; flex-direction: column; }
.side button { display: flex; align-items: center; gap: 6px; border: 0; background: none; text-align: left; cursor: pointer; color: var(--ink); white-space: nowrap; }
.side small { margin-left: auto; color: var(--ink-3); font-weight: 400; }
.kind { height: 28px; padding: 0 12px; font-weight: 600; }
.grp { height: 24px; padding: 0 12px 0 34px; color: var(--ink-2) !important; }
.side button:hover { background: var(--panel); }
.side button.on { background: var(--pick); color: var(--pick-ink) !important; }
.ic { width: 18px; text-align: center; }
.main { display: flex; flex-direction: column; min-height: 0; }
.bar { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--line); }
.find { max-width: 320px; }
.bar select { width: auto; }
.opt { display: flex; align-items: center; gap: 4px; color: var(--ink-2); white-space: nowrap; }
.sp { flex: 1; }
.seg { display: inline-flex; border: 1px solid var(--line-2); border-radius: 4px; overflow: hidden; }
.seg button { border: 0; border-right: 1px solid var(--line); background: var(--field); padding: 2px 8px; cursor: pointer; font-weight: 600; color: var(--ink-2); }
.seg button:last-child { border-right: 0; }
.seg button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.grid { flex: 1; min-height: 0; overflow: auto; display: grid; grid-auto-rows: max-content; gap: 10px; padding: 12px; align-content: start; }
.card { position: relative; display: flex; flex-direction: column; gap: 2px; padding: 0 0 6px; border: 1px solid var(--line-2); border-radius: 4px; background: var(--field); cursor: pointer; text-align: left; min-width: 0; }
.card > .thumb { flex: none; border-radius: 3px 3px 0 0; }
.card:hover { border-color: var(--accent); }
.card.on { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
.card.code { opacity: .75; }
.card .name { padding: 4px 8px 0; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.card .meta { padding: 0 8px; font-size: 11px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.badge { position: absolute; top: 6px; right: 6px; padding: 0 6px; border-radius: 3px; background: var(--hot); color: var(--hot-ink); font-size: 10.5px; font-weight: 700; }
.badge.soft { background: var(--panel-3); color: var(--ink-2); }
.layer { position: absolute; top: 6px; left: 6px; padding: 0 5px; border-radius: 3px; background: var(--panel-3); color: var(--ink-2); font-size: 10px; font-weight: 600; }
.layer.mine { background: var(--accent-soft); color: var(--ink); }
.whose { color: var(--ink-2); line-height: 1.35; }
.empty { grid-column: 1 / -1; }
.info { overflow: auto; border-left: 1px solid var(--line); padding: 12px; display: flex; flex-direction: column; gap: 8px; }
.info .big { border: 1px solid var(--line); border-radius: 4px; }
.info h1 { font-size: 15px; margin: 4px 0 0; }
.facts { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 4px 8px; align-items: center; color: var(--ink-2); }
.facts .file { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.acts { display: flex; flex-wrap: wrap; gap: 6px; }
.btn.primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
.info h2 { margin: 6px -12px 2px; }
.use { border: 0; background: none; text-align: left; padding: 3px 4px; border-radius: 3px; cursor: pointer; color: var(--ink); }
.use:hover { background: var(--panel-2); }
</style>
