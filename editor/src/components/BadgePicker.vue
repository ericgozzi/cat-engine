<script setup>
// The badge picker (store.js pickBadge): a thing's badge (engine/core/badge.js) is an emoji or an icon.
// Emoji: every one the engine's font draws (Google's Noto Color Emoji, engine/fonts/; the list: editor/src/emojis.json,
// fonts/update.mjs makes it), by group, found by name ("lamp", "cat", "tree"); at the top the ones picked last (kept in
// the browser) and the project's own; at the end, plain signs (＋ • ★). Or type any text in "Your own".
// Icons: all of Lucide's (https://lucide.dev), found by name ("flame", "tree", "cake"); the ones picked last first.
// "None": no badge, the editor shows the icon of its kind. Enter: the first one found; Esc: closed, nothing picked.
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from "vue";
import { state } from "../store.js";
import { LIBRARY, MATERIAL_LIST, CHARACTER_LIST, MOVE_LIST, badgeOf } from "@engine/index.js";
import { ICON_NAMES } from "../icons.js";
import GROUPS from "../emojis.json";
import Badge from "./Badge.vue";

const pick = state.badgePick;
const SIGNS = [["＋", "plus"], ["•", "dot"], ["★", "star"], ["☆", "star outline"], ["✦", "sparkle"], ["✓", "tick"], ["✕", "cross"],
  ["◆", "diamond"], ["◇", "diamond outline"], ["●", "circle"], ["○", "circle outline"], ["■", "square"], ["□", "square outline"],
  ["▲", "triangle"], ["▼", "triangle down"], ["▶", "play"], ["♥", "heart"], ["♡", "heart outline"], ["♪", "note music"],
  ["♫", "notes music"], ["☀", "sun"], ["☁", "cloud"], ["☂", "umbrella"], ["☃", "snowman"], ["✿", "flower"], ["❀", "flower outline"],
  ["⌂", "house home"], ["⚑", "flag"], ["✎", "pencil edit"], ["✂", "scissors cut"], ["⚙", "gear settings"], ["☰", "menu"],
  ["⋯", "more dots"], ["⤓", "download export"], ["↺", "undo back"], ["⟳", "again redo"], ["→", "arrow right"], ["←", "arrow left"]];
const NAME = new Map(GROUPS.flatMap((g) => g.list.map(([e, label]) => [e, label])));
const now = badgeOf({ badge: pick.value });
const tab = ref(now?.icon ? "icons" : "emoji");

// ── the picked last (this browser) and the project's own ──
const load = (key) => { try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; } };
const keep = (key, list, v) => { try { localStorage.setItem(key, JSON.stringify([v, ...list.filter((r) => r !== v)].slice(0, 24))); } catch {} };
const RECENT = "editor-emoji-recent", RECENT_ICONS = "editor-icon-recent";
const recent = load(RECENT), recentIcons = load(RECENT_ICONS).filter((n) => ICON_NAMES.includes(n));
const own = (() => {
  const seen = new Map();
  const add = (x, what) => { const e = badgeOf(x)?.emoji; if (e && !seen.has(e)) seen.set(e, [e, what]); };
  for (const s of state.scenes) add(s, `${s.label || s.id} (a scene)`);
  for (const a of LIBRARY) add(a, `${a.label || a.id} (an asset)`);
  for (const m of MATERIAL_LIST) add(m, `${m.label || m.id} (a material)`);
  for (const c of CHARACTER_LIST) add(c, `${c.label || c.id} (a character)`);
  for (const m of MOVE_LIST) add(m, `${m.label || m.id} (an animation)`);
  return [...seen.values()];
})();
const sections = [
  ...(recent.length ? [{ label: "Picked last", icon: "history", list: recent.map((e) => [e, NAME.get(e) || e]) }] : []),
  ...(own.length ? [{ label: "In this project", icon: "folder", list: own }] : []),
  ...GROUPS,
  { label: "Signs", icon: "asterisk", list: SIGNS, plain: true },
];

// ── finding one by name ──
const query = ref("");
const words = computed(() => query.value.toLowerCase().trim().split(/\s+/).filter(Boolean));
const found = computed(() => {
  if (!words.value.length) return null;
  const w = words.value, out = [], seen = new Set();
  for (const s of sections) for (const [e, label, more] of s.list) {
    const hay = `${label} ${more || ""}`.toLowerCase();
    if (seen.has(e) || !w.every((x) => hay.includes(x))) continue;
    seen.add(e);
    out.push({ e, label, plain: s.plain, first: label.toLowerCase().startsWith(w[0]) });
  }
  return out.sort((a, b) => b.first - a.first);
});
// the icons: those found by name (all of them: the first 400 shown), else the picked last and then the rest
const SHOWN = 400;
// with nothing typed: the picked last, then a friendly few (the things scenes are about), then the rest
const FIRST = ["house", "cat", "dog", "rabbit", "bird", "fish", "paw-print", "tree-deciduous", "trees", "flower-2", "leaf", "sun", "moon",
  "cloud", "snowflake", "umbrella", "waves", "mountain", "tent", "heart", "star", "sparkles", "smile", "party-popper", "gift", "cake",
  "coffee", "pizza", "apple", "wine", "music", "book-open", "camera", "palette", "shirt", "crown", "gem", "key", "bell", "clock",
  "lamp", "sofa", "bed", "armchair", "door-open", "car", "bike", "bus", "sailboat", "rocket", "map", "compass", "ghost", "flame"].filter((n) => ICON_NAMES.includes(n));
const icons = computed(() => {
  const w = words.value;
  if (!w.length) return [...new Set([...recentIcons, ...FIRST, ...ICON_NAMES])].slice(0, SHOWN);
  const hits = ICON_NAMES.filter((n) => w.every((x) => n.includes(x)));
  return hits.sort((a, b) => b.startsWith(w[0]) - a.startsWith(w[0]) || a.length - b.length).slice(0, SHOWN);
});
const iconCount = computed(() => (words.value.length ? ICON_NAMES.filter((n) => words.value.every((x) => n.includes(x))).length : ICON_NAMES.length));

const peek = ref(null);   // the one under the mouse: { badge, name }
const mine = ref("");
const search = ref(null), body = ref(null);
function chooseEmoji(e) {
  e = String(e || "").trim();
  if (!e) return;
  keep(RECENT, recent, e);
  pick.done({ emoji: e });
}
function chooseIcon(n) { keep(RECENT_ICONS, recentIcons, n); pick.done({ icon: n }); }
const none = () => pick.done({});
const close = () => pick.done(null);
const enter = () => {
  if (tab.value === "icons") { if (icons.value.length) chooseIcon(icons.value[0]); }
  else if (found.value?.length) chooseEmoji(found.value[0].e);
};
const jump = (i) => { query.value = ""; nextTick(() => body.value?.querySelector(`[data-s="${i}"]`)?.scrollIntoView({ block: "start" })); };
const over = (e) => {
  const b = e.target.closest?.("[data-e], [data-i]");
  if (b) peek.value = b.dataset.i ? { badge: { icon: b.dataset.i }, name: b.dataset.i.replace(/-/g, " ") } : { badge: { emoji: b.dataset.e }, name: b.title };
};
const setTab = (t) => { tab.value = t; nextTick(() => { body.value && (body.value.scrollTop = 0); search.value?.focus(); }); };

const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
onMounted(() => { search.value?.focus(); addEventListener("keydown", esc, true); });
onBeforeUnmount(() => removeEventListener("keydown", esc, true));
</script>

<template>
  <div class="veil" @click.self="close">
    <div class="dialog" @mouseover="over">
      <header>
        <b>{{ pick.title }}</b>
        <span class="now">now <Badge :of="{ badge: pick.value }" :kind="pick.kind" :size="16" /></span>
        <button class="x" title="Close (Esc)" @click="close"><Icon name="x" /></button>
      </header>
      <div class="seg">
        <button :class="{ on: tab === 'emoji' }" @click="setTab('emoji')"><Icon name="smile" /> Emoji</button>
        <button :class="{ on: tab === 'icons' }" @click="setTab('icons')"><Icon name="shapes" /> Icons</button>
        <button class="none" :title="`No badge: the icon of its kind`" @click="none"><Badge :of="null" :kind="pick.kind" :size="13" /> None</button>
      </div>
      <input ref="search" v-model="query" class="search" type="search" :placeholder="tab === 'icons' ? 'Find one: flame, tree, cake, music…' : 'Find one: lamp, cat, tree, party…'" @keydown.enter="enter">
      <nav v-if="tab === 'emoji'" class="tabs">
        <button v-for="(s, i) in sections" :key="s.label" :title="s.label" :class="{ plain: s.plain }" @click="jump(i)"><Icon :name="s.icon" :size="16" /></button>
      </nav>
      <p v-else class="tabs count">{{ iconCount }} icon{{ iconCount === 1 ? "" : "s" }}{{ iconCount > SHOWN ? ` · the first ${SHOWN} shown: type to find the others` : "" }}</p>
      <div ref="body" class="body">
        <template v-if="tab === 'icons'">
          <p v-if="!icons.length" class="hint none-found">No icon called “{{ query }}”.</p>
          <div class="grid">
            <button v-for="n in icons" :key="n" class="ic" :class="{ on: n === now?.icon }" :data-i="n" :title="n" @click="chooseIcon(n)"><Icon :name="n" :size="18" /></button>
          </div>
        </template>
        <template v-else-if="found">
          <p v-if="!found.length" class="hint none-found">None called “{{ query }}”. Type or paste any emoji in “Your own” below.</p>
          <div class="grid">
            <button v-for="f in found" :key="f.e" :class="{ plain: f.plain, on: f.e === now?.emoji }" :data-e="f.e" :title="f.label" @click="chooseEmoji(f.e)">{{ f.e }}</button>
          </div>
        </template>
        <template v-else>
          <section v-for="(s, i) in sections" :key="s.label" :data-s="i">
            <h3>{{ s.label }}</h3>
            <div class="grid">
              <button v-for="[e, label] in s.list" :key="e" :class="{ plain: s.plain, on: e === now?.emoji }" :data-e="e" :title="label" @click="chooseEmoji(e)">{{ e }}</button>
            </div>
          </section>
        </template>
      </div>
      <footer>
        <span class="peek"><template v-if="peek"><Badge :of="{ badge: peek.badge }" :size="20" /> {{ peek.name }}</template></span>
        <form v-if="tab === 'emoji'" class="mine" @submit.prevent="chooseEmoji(mine)">
          <input v-model="mine" type="text" placeholder="Your own" title="Any emoji or sign, typed or pasted (Win .: the computer's own picker)">
          <button class="btn" :disabled="!mine.trim()">Use</button>
        </form>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.veil { position: fixed; inset: 0; background: rgba(31, 36, 51, .35); display: grid; place-items: center; z-index: 60; }
.dialog { width: min(460px, 94vw); height: min(580px, 90vh); background: var(--panel); border-radius: 6px; box-shadow: 0 10px 40px rgba(0,0,0,.25); padding: 12px 14px; display: grid; grid-template-rows: auto auto auto auto minmax(0, 1fr) auto; gap: 8px; color: var(--ink); }
header { display: flex; align-items: center; gap: 10px; font-size: 14px; }
header b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.now { color: var(--ink-2); font-size: 12px; display: inline-flex; align-items: center; gap: 6px; }
.x { border: 0; background: none; cursor: pointer; color: var(--ink-2); display: grid; place-items: center; }
.seg { display: flex; gap: 4px; }
.seg button { display: inline-flex; align-items: center; gap: 5px; border: 1px solid var(--line-2); background: var(--field); color: var(--ink-2); border-radius: 4px; padding: 3px 10px; font: inherit; font-size: 12px; cursor: pointer; }
.seg button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); border-color: transparent; }
.seg .none { margin-left: auto; }
.search { width: 100%; box-sizing: border-box; padding: 6px 8px; border: 1px solid var(--line-2); border-radius: 4px; background: var(--field); color: var(--ink); font-size: 13px; }
.tabs { display: flex; gap: 2px; flex-wrap: wrap; border-bottom: 1px solid var(--line); padding-bottom: 6px; margin: 0; }
.tabs button { border: 0; background: none; border-radius: 4px; width: 30px; height: 28px; font: 17px/28px var(--emoji); cursor: pointer; padding: 0; color: var(--ink-2); display: grid; place-items: center; }
.tabs button:hover { background: var(--panel-2); }
.count { font-size: 11px; color: var(--ink-2); min-height: 28px; align-items: center; }
.grid button.plain { font-family: inherit; color: var(--ink); }
.body { overflow-y: auto; overscroll-behavior: contain; padding-right: 2px; }
h3 { position: sticky; top: 0; margin: 0; padding: 4px 2px; background: var(--panel); font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-2); z-index: 1; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(36px, 1fr)); gap: 2px; margin-bottom: 6px; }
.grid button { border: 0; background: none; border-radius: 4px; height: 36px; font: 23px/36px var(--emoji); cursor: pointer; padding: 0; }
.grid button.ic { color: var(--ink); display: grid; place-items: center; }
.grid button:hover { background: var(--panel-3); }
.grid button.on { background: var(--pick); box-shadow: inset 0 0 0 1px var(--accent); }
.none-found { margin: 8px 2px; }
footer { display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line); padding-top: 8px; min-height: 30px; }
.peek { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-2); display: flex; align-items: center; gap: 6px; }
.mine { display: flex; gap: 4px; }
.mine input { width: 90px; padding: 3px 6px; border: 1px solid var(--line-2); border-radius: 4px; background: var(--field); color: var(--ink); }
</style>
