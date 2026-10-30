<script setup>
// 😀 The emoji picker (store.js pickEmoji): every emoji the engine's font draws (Google's Noto Color Emoji, engine/fonts/;
// the list: editor/src/emojis.json, fonts/update.mjs makes it), by group, found by name ("lamp", "cat", "tree").
// At the top: the ones picked last (kept in the browser) and the project's own (its scenes, assets, materials,
// characters, animations); at the end, plain signs like the editor's own (＋ • ★). Or type any text in "Your own".
// Enter: the first one found; Esc: closed, nothing picked.
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from "vue";
import { state } from "../store.js";
import { LIBRARY, MATERIAL_LIST, CHARACTER_LIST, MOVE_LIST } from "@engine/index.js";
import GROUPS from "../emojis.json";

const pick = state.emojiPick;
const SIGNS = [["＋", "plus"], ["•", "dot"], ["★", "star"], ["☆", "star outline"], ["✦", "sparkle"], ["✓", "tick"], ["✕", "cross"],
  ["◆", "diamond"], ["◇", "diamond outline"], ["●", "circle"], ["○", "circle outline"], ["■", "square"], ["□", "square outline"],
  ["▲", "triangle"], ["▼", "triangle down"], ["▶", "play"], ["♥", "heart"], ["♡", "heart outline"], ["♪", "note music"],
  ["♫", "notes music"], ["☀", "sun"], ["☁", "cloud"], ["☂", "umbrella"], ["☃", "snowman"], ["✿", "flower"], ["❀", "flower outline"],
  ["⌂", "house home"], ["⚑", "flag"], ["✎", "pencil edit"], ["✂", "scissors cut"], ["⚙", "gear settings"], ["☰", "menu"],
  ["⋯", "more dots"], ["⤓", "download export"], ["↺", "undo back"], ["⟳", "again redo"], ["→", "arrow right"], ["←", "arrow left"]];
const NAME = new Map(GROUPS.flatMap((g) => g.list.map(([e, label]) => [e, label])));

// ── the picked last (this browser) and the project's own ──
const RECENT_KEY = "editor-emoji-recent";
const recent = (() => { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; } })();
const own = (() => {
  const seen = new Map();
  const add = (emoji, what) => { if (emoji && !seen.has(emoji)) seen.set(emoji, [emoji, what]); };
  for (const s of state.scenes) add(s.emoji, `${s.label || s.id} (a scene)`);
  for (const a of LIBRARY) add(a.emoji, `${a.label || a.id} (an asset)`);
  for (const m of MATERIAL_LIST) add(m.emoji, `${m.label || m.id} (a material)`);
  for (const c of CHARACTER_LIST) add(c.emoji, `${c.label || c.id} (a character)`);
  for (const m of MOVE_LIST) add(m.emoji, `${m.label || m.id} (an animation)`);
  return [...seen.values()];
})();
const sections = [
  ...(recent.length ? [{ label: "Picked last", icon: "🕘", list: recent.map((e) => [e, NAME.get(e) || e]) }] : []),
  ...(own.length ? [{ label: "In this project", icon: "📁", list: own }] : []),
  ...GROUPS,
  { label: "Signs", icon: "✦", list: SIGNS, plain: true },
];

// ── finding one by name ──
const query = ref("");
const found = computed(() => {
  const words = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const out = [], seen = new Set();
  for (const s of sections) for (const [e, label, more] of s.list) {
    const hay = `${label} ${more || ""}`.toLowerCase();
    if (seen.has(e) || !words.every((w) => hay.includes(w))) continue;
    seen.add(e);
    out.push({ e, label, plain: s.plain, first: label.toLowerCase().startsWith(words[0]) });
  }
  return out.sort((a, b) => b.first - a.first);
});

const peek = ref(null);   // the one under the mouse: [emoji, its name]
const mine = ref("");
const search = ref(null), body = ref(null);
function choose(e) {
  e = String(e || "").trim();
  if (!e) return;
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([e, ...recent.filter((r) => r !== e)].slice(0, 24))); } catch {}
  pick.done(e);
}
const close = () => pick.done(null);
const enter = () => { if (found.value?.length) choose(found.value[0].e); };
const jump = (i) => { query.value = ""; nextTick(() => body.value?.querySelector(`[data-s="${i}"]`)?.scrollIntoView({ block: "start" })); };
const over = (e) => { const b = e.target.closest?.("[data-e]"); if (b) peek.value = [b.dataset.e, b.title]; };

const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
onMounted(() => { search.value?.focus(); addEventListener("keydown", esc, true); });
onBeforeUnmount(() => removeEventListener("keydown", esc, true));
</script>

<template>
  <div class="veil" @click.self="close">
    <div class="dialog" @mouseover="over">
      <header>
        <b>{{ pick.title }}</b>
        <span v-if="pick.value" class="now">now <span class="em">{{ pick.value }}</span></span>
        <button class="x" title="Close (Esc)" @click="close">✕</button>
      </header>
      <input ref="search" v-model="query" class="search" type="search" placeholder="Find one: lamp, cat, tree, party…" @keydown.enter="enter">
      <nav class="tabs">
        <button v-for="(s, i) in sections" :key="s.label" :title="s.label" :class="{ plain: s.plain }" @click="jump(i)">{{ s.icon }}</button>
      </nav>
      <div ref="body" class="body">
        <template v-if="found">
          <p v-if="!found.length" class="hint none">None called “{{ query }}”. Type or paste any emoji in “Your own” below.</p>
          <div class="grid">
            <button v-for="f in found" :key="f.e" :class="{ plain: f.plain, on: f.e === pick.value }" :data-e="f.e" :title="f.label" @click="choose(f.e)">{{ f.e }}</button>
          </div>
        </template>
        <template v-else>
          <section v-for="(s, i) in sections" :key="s.label" :data-s="i">
            <h3>{{ s.label }}</h3>
            <div class="grid">
              <button v-for="[e, label] in s.list" :key="e" :class="{ plain: s.plain, on: e === pick.value }" :data-e="e" :title="label" @click="choose(e)">{{ e }}</button>
            </div>
          </section>
        </template>
      </div>
      <footer>
        <span class="peek"><template v-if="peek"><span class="em big">{{ peek[0] }}</span> {{ peek[1] }}</template></span>
        <form class="mine" @submit.prevent="choose(mine)">
          <input v-model="mine" type="text" placeholder="Your own" title="Any emoji or sign, typed or pasted (Win .: the computer's own picker)">
          <button class="btn" :disabled="!mine.trim()">Use</button>
        </form>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.veil { position: fixed; inset: 0; background: rgba(31, 36, 51, .35); display: grid; place-items: center; z-index: 60; }
.dialog { width: min(460px, 94vw); height: min(560px, 90vh); background: var(--panel); border-radius: 6px; box-shadow: 0 10px 40px rgba(0,0,0,.25); padding: 12px 14px; display: grid; grid-template-rows: auto auto auto minmax(0, 1fr) auto; gap: 8px; }
header { display: flex; align-items: center; gap: 10px; font-size: 14px; }
header b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.now { color: var(--ink-2); font-size: 12px; }
.x { border: 0; background: none; font-size: 16px; cursor: pointer; color: var(--ink-2); }
.em { font-family: var(--emoji); }
.search { width: 100%; box-sizing: border-box; padding: 6px 8px; border: 1px solid var(--line-2); border-radius: 4px; background: var(--field); font-size: 13px; }
.tabs { display: flex; gap: 2px; flex-wrap: wrap; border-bottom: 1px solid var(--line); padding-bottom: 6px; }
.tabs button { border: 0; background: none; border-radius: 4px; width: 30px; height: 28px; font: 17px/28px var(--emoji); cursor: pointer; padding: 0; }
.tabs button:hover { background: var(--panel-2); }
.tabs button.plain, .grid button.plain { font-family: inherit; color: var(--ink); }
.body { overflow-y: auto; overscroll-behavior: contain; padding-right: 2px; }
h3 { position: sticky; top: 0; margin: 0; padding: 4px 2px; background: var(--panel); font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-2); z-index: 1; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(36px, 1fr)); gap: 2px; margin-bottom: 6px; }
.grid button { border: 0; background: none; border-radius: 4px; height: 36px; font: 23px/36px var(--emoji); cursor: pointer; padding: 0; }
.grid button:hover { background: var(--panel-3); }
.grid button.on { background: var(--pick); box-shadow: inset 0 0 0 1px var(--accent); }
.none { margin: 8px 2px; }
footer { display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line); padding-top: 8px; min-height: 30px; }
.peek { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-2); display: flex; align-items: center; gap: 6px; }
.big { font-size: 22px; line-height: 1; }
.mine { display: flex; gap: 4px; }
.mine input { width: 90px; padding: 3px 6px; border: 1px solid var(--line-2); border-radius: 4px; background: var(--field); }
</style>
