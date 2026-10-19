<script setup>
// The scene's things, as a tree: what it stands on (ground, or rooms and walls), what's placed (the layout, by room),
// its own scenery and people, and the named places. Click one to pick it.
import { computed, ref } from "vue";
import { state, select } from "../store.js";
import { LIBRARY_BY_ID } from "@engine/index.js";

const filter = ref("");
const s = computed(() => state.scene || {});
const items = computed(() => (s.value.layout || []).map((it, i) => ({ it, i, a: LIBRARY_BY_ID[it.asset] }))
  .filter(({ it }) => !filter.value || `${it.name} ${it.asset} ${it.room}`.toLowerCase().includes(filter.value.toLowerCase())));
// by room (a scene with rooms), else all together
const byRoom = computed(() => {
  const rooms = s.value.rooms || {}, out = [];
  const groups = {};
  for (const x of items.value) (groups[x.it.room || ""] ||= []).push(x);
  for (const id of [...Object.keys(rooms), ""]) if (groups[id]) out.push({ id, label: id ? rooms[id].label || id : (Object.keys(rooms).length ? "Elsewhere" : ""), list: groups[id] });
  return out;
});
const places = computed(() => {
  const out = Object.keys(s.value.places || {}).map((name) => ({ name, on: null }));
  for (const it of s.value.layout || []) for (const name of Object.keys(it.places || {})) out.push({ name, on: it.name });
  return out.filter((p) => !filter.value || p.name.toLowerCase().includes(filter.value.toLowerCase()));
});
const isSel = (i) => state.sel?.kind === "item" && state.sel.i === i;
const open = ref({ layout: true, places: false });
</script>

<template>
  <aside class="panel outliner">
    <div class="search"><input v-model="filter" type="text" placeholder="Find…" aria-label="Find in the scene"></div>
    <h2>Scene</h2>
    <button class="row" :class="{ on: !state.sel }" @click="select(null)">
      <span class="ic">{{ s.emoji || "🎬" }}</span> {{ s.label || s.id }} <small>settings</small>
    </button>
    <div v-if="s.ground" class="row static"><span class="ic">🟢</span> Ground <small>{{ s.ground.shape || "disc" }}</small></div>
    <div v-if="s.rooms" class="row static"><span class="ic">🟫</span> {{ Object.keys(s.rooms).length }} rooms, {{ (s.walls || []).length }} walls</div>
    <div v-if="s.parts?.length" class="row static"><span class="ic">🧱</span> {{ s.parts.length }} parts of its own <small>(the island workshop)</small></div>
    <div v-if="s.locals?.length" class="row static"><span class="ic">🙂</span> {{ s.locals.length }} locals</div>

    <h2 class="toggle" @click="open.layout = !open.layout">{{ open.layout ? "▾" : "▸" }} Placed things · {{ (s.layout || []).length }}</h2>
    <template v-if="open.layout">
      <template v-for="g in byRoom" :key="g.id">
        <div v-if="g.label" class="room">{{ g.label }}</div>
        <button v-for="{ it, i, a } in g.list" :key="i" class="row" :class="{ on: isSel(i) }" :title="`${it.asset} · x ${it.x}, z ${it.z}`"
          @click="select({ kind: 'item', i })">
          <span class="ic">{{ a?.emoji || "❓" }}</span> {{ it.name || it.asset }}
          <small v-if="it.spots" title="people use it">🪑</small>
        </button>
      </template>
      <p v-if="!(s.layout || []).length" class="hint pad">Nothing placed yet: pick something in the library below, then click where it goes.</p>
    </template>

    <h2 class="toggle" @click="open.places = !open.places">{{ open.places ? "▾" : "▸" }} Places · {{ places.length }}</h2>
    <template v-if="open.places">
      <button v-for="p in places" :key="`${p.on}/${p.name}`" class="row" :class="{ on: state.sel?.kind === 'place' && state.sel.name === p.name }"
        @click="select({ kind: 'place', name: p.name })">
        <span class="ic">📍</span> {{ p.name }} <small v-if="p.on">on {{ p.on }}</small>
      </button>
    </template>
  </aside>
</template>

<style scoped>
.outliner { border-right: 1px solid var(--line); padding-bottom: 20px; }
.search { padding: 10px 10px 0; }
.row { display: flex; gap: 6px; align-items: center; width: 100%; text-align: left; border: 0; background: none; padding: 4px 12px; cursor: pointer; border-radius: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row:hover { background: var(--panel-2); }
.row.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.row.static { cursor: default; color: var(--ink-2); }
.row.static:hover { background: none; }
.row small { color: var(--ink-2); font-weight: 400; margin-left: auto; }
.ic { width: 18px; text-align: center; flex: none; }
.room { font-size: 11px; font-weight: 700; color: var(--ink-2); padding: 6px 12px 2px; }
.toggle { cursor: pointer; user-select: none; }
.pad { padding: 4px 12px; margin: 0; }
</style>
