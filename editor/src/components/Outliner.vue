<script setup>
// The scene's things, as a tree: what it stands on (ground, or rooms and walls), what's placed (the layout, by room),
// its own parts (its scenery, by group) and its locals, then where people go (spots) and the app's named places.
// Click one to pick it.
import { computed, ref } from "vue";
import { state, select } from "../store.js";
import { LIBRARY_BY_ID } from "@engine/index.js";
import { wallLength, addGroup, addRoute, CAST_ROUTES, CHAR_POSES } from "../actions.js";
import { M } from "../moves.js";

const filter = ref("");
const has = (text) => !filter.value || String(text).toLowerCase().includes(filter.value.toLowerCase());
const s = computed(() => state.scene || {});
const items = computed(() => (s.value.layout || []).map((it, i) => ({ it, i, a: LIBRARY_BY_ID[it.asset] })).filter(({ it }) => has(`${it.name} ${it.asset} ${it.room}`)));
// by room (a scene with rooms), else all together
const byRoom = computed(() => {
  const rooms = s.value.rooms || {}, out = [], groups = {};
  for (const x of items.value) (groups[x.it.room || ""] ||= []).push(x);
  for (const id of [...Object.keys(rooms), ""]) if (groups[id]) out.push({ id, label: id ? rooms[id].label || id : (Object.keys(rooms).length ? "Elsewhere" : ""), list: groups[id] });
  return out;
});
const SHAPE_ICON = { box: "🟫", cylinder: "🛢️", ball: "⚪", dome: "◓", ring: "⭕", wedge: "📐", cone: "🔺", mesh: "🔷", text: "🔤", picture: "🖼️", light: "💡", character: "🙂" };
// the parts as a tree: the loose ones, then each group (its parts, the groups in it), indented
// (a group's parts move together: a wheel, a flame; click a group to move it all)
const tree = computed(() => {
  const groups = s.value.groups || {}, kids = {}, parts = {};
  for (const [g, d] of Object.entries(groups)) (kids[groups[d.in] ? d.in : ""] ||= []).push(g);
  (s.value.parts || []).forEach((p, i) => (parts[groups[p.in] ? p.in : ""] ||= []).push({ p, i }));
  const out = [], seen = new Set();
  const walk = (g, depth) => {
    for (const { p, i } of parts[g] || []) if (has(`${p.name || ""} ${p.shape} ${p.text || ""} ${g}`)) out.push({ part: p, i, depth });
    for (const k of (kids[g] || []).sort()) {
      if (seen.has(k)) continue;   // (a group in itself: shown once)
      seen.add(k);
      out.push({ group: k, depth, count: (parts[k] || []).length });
      walk(k, depth + 1);
    }
  };
  walk("", 0);
  return out;
});
const partName = (p, i) => p.name || (p.shape === "text" ? `“${p.text}”` : `${p.shape} ${i + 1}`);
const locals = computed(() => (s.value.locals || []).map((l, i) => ({ l, i })).filter(({ l, i }) => has(`${l.name || ""} local ${i + 1} ${l.act || ""}`)));
const spots = computed(() => {
  const out = Object.keys(s.value.paths?.spots || {}).map((name) => ({ name, on: null }));
  for (const it of s.value.layout || []) for (const name of Object.keys(it.spots || {})) out.push({ name, on: it.name });
  return out.filter((p) => has(p.name));
});
// (each by who has it: a name can be on several things; one made of points: its first point)
const places = computed(() => {
  const pick = (name, v, owner) => (v?.points?.length ? { kind: "place", name, owner, k: 0 } : { kind: "place", name });
  const out = Object.entries(s.value.places || {}).map(([name, v]) => ({ name, on: null, owner: null, n: v?.points?.length || 0, sel: pick(name, v, null) }));
  (s.value.layout || []).forEach((it, i) => { for (const [name, v] of Object.entries(it.places || {})) out.push({ name, on: it.name, owner: i, n: v?.points?.length || 0, sel: pick(name, v, i) }); });
  return out.filter((p) => has(p.name));
});
const placeOn = (p) => state.sel?.kind === "place" && state.sel.name === p.name && (state.sel.owner === undefined || state.sel.owner === p.owner);
// the walking network's points (the scene's, and those on things)
const nodes = computed(() => {
  const own = Object.keys(s.value.paths?.nodes || {}).map((name) => ({ name, on: null }));
  for (const it of s.value.layout || []) for (const name of Object.keys(it.nodes || {})) own.push({ name, on: it.name });
  const edges = s.value.paths?.edges || [];
  return own.map((n) => ({ ...n, links: edges.filter((e) => e.includes(n.name)).length })).filter((n) => has(`${n.name} ${n.on || ""}`));
});
// (an asset: its parts are all there is, open)
const partsOpen = computed(() => (state.doc === "asset" ? open.value.parts !== "closed" : open.value.parts === true));
const toggleParts = () => { open.value.parts = partsOpen.value ? (state.doc === "asset" ? "closed" : false) : true; };
const newNode = () => { select(null); state.placing = "@node"; };
// routes: the cast's (a scene they're shown in: not an interior, where the app walks them) and the locals'
const routes = computed(() => {
  const out = [], cast = state.config?.cast || [];
  if (!s.value.rooms) for (const key of Object.keys(CAST_ROUTES)) {
    const c = key === "steps2" ? cast[1] : cast[0], n = s.value[key]?.length || 0;
    const label = `${c?.label || "the cast"}${key === "solo" ? ", alone" : ""}`;
    const none = key === "steps2" ? "the first one's, from halfway" : key === "solo" ? "the same as with two" : "stands in the middle";
    out.push({ key, emoji: c?.emoji || "🙂", label, n, none });
  }
  (s.value.locals || []).forEach((l, i) => { if (l.steps?.length) out.push({ key: `local:${i}`, emoji: "🙂", label: l.name || `local ${i + 1}`, n: l.steps.length }); });
  return out.filter((r) => has(`${r.label} ${r.key} route`));
});
const isSel = (kind, key) => state.sel?.kind === kind && (state.sel.i === key || state.sel.name === key);
const open = ref({ plan: false, layout: true, parts: false, locals: true, routes: false, nodes: false, spots: false, places: false });
// a wall or a room: picked in walls mode
const pickPlan = (sel) => { state.mode = "walls"; setTimeout(() => select(sel)); };
</script>

<template>
  <aside class="panel outliner">
    <div class="search"><input v-model="filter" type="text" placeholder="Find…" aria-label="Find in the scene"></div>
    <h2>{{ { asset: "Asset", character: "Character", move: "Animation" }[state.doc] || "Scene" }}</h2>
    <button class="row" :class="{ on: !state.sel }" @click="select(null)">
      <span class="ic">{{ s.emoji || "🎬" }}</span> {{ s.label || s.id }} <small>settings</small>
    </button>
    <div v-if="s.ground" class="row static"><span class="ic">🟢</span> Ground <small>{{ s.ground.shape || "disc" }}</small></div>
    <template v-if="s.rooms || s.walls">
      <h2 class="toggle" @click="open.plan = !open.plan">{{ open.plan ? "▾" : "▸" }} The plan · {{ Object.keys(s.rooms || {}).length }} rooms, {{ (s.walls || []).length }} walls</h2>
      <template v-if="open.plan">
        <button v-for="(r, id) in s.rooms || {}" :key="id" class="row" :class="{ on: state.sel?.kind === 'room' && state.sel.id === id }" @click="pickPlan({ kind: 'room', id })">
          <span class="ic swatchic" :style="{ background: r.floor || '#D8B48A' }" /> {{ r.label || id }} <small>{{ r.rect[2] }} × {{ r.rect[3] }} m</small>
        </button>
        <button v-for="(w, i) in s.walls || []" :key="`w${i}`" class="row" :class="{ on: state.sel?.kind === 'wall' && state.sel.i === i }" @click="pickPlan({ kind: 'wall', i })">
          <span class="ic">{{ w.kind === "ext" ? "🧱" : "▫️" }}</span> wall {{ i + 1 }}
          <small>{{ wallLength(w).toFixed(1) }} m{{ (w.openings || []).length ? ` · ${w.openings.map((o) => (o.type === "door" ? "🚪" : "🪟")).join("")}` : "" }}</small>
        </button>
      </template>
    </template>

    <template v-if="state.doc === 'scene'">
    <h2 class="toggle" @click="open.layout = !open.layout">{{ open.layout ? "▾" : "▸" }} Placed things · {{ (s.layout || []).length }}</h2>
    <template v-if="open.layout">
      <template v-for="g in byRoom" :key="g.id">
        <div v-if="g.label" class="room">{{ g.label }}</div>
        <button v-for="{ it, i, a } in g.list" :key="i" class="row" :class="{ on: isSel('item', i) }" :title="`${it.asset} · x ${it.x}, z ${it.z}`"
          @click="select({ kind: 'item', i })">
          <span class="ic">{{ a?.emoji || "❓" }}</span> {{ it.name || it.asset }}
          <small v-if="it.spots" title="people use it">🪑</small>
        </button>
      </template>
      <p v-if="!(s.layout || []).length" class="hint pad">Nothing placed yet: pick something in the library below, then click where it goes.</p>
    </template>
    </template>

    <!-- a character: how they're shown while you dress them -->
    <template v-if="state.doc === 'character'">
      <h2>Shown</h2>
      <button v-for="(p, id) in CHAR_POSES" :key="id" class="row" :class="{ on: state.charPose === id }" @click="state.charPose = id">{{ p.label }}</button>
    </template>

    <!-- an animation: its keys -->
    <template v-if="state.doc === 'move'">
      <h2>Keys · {{ (s.keys || []).length }}</h2>
      <button v-for="(k, i) in s.keys || []" :key="i" class="row" :class="{ on: M.key === i }" @click="M.playing = false; M.key = i">
        <span class="ic">◆</span> key {{ i + 1 }} <small>{{ k.at }} s · {{ Object.keys(k).filter((n) => n !== "at").length }} joints</small>
      </button>
    </template>

    <template v-if="state.doc === 'scene' || state.doc === 'asset'">
    <h2 class="toggle" @click="toggleParts">{{ partsOpen ? "▾" : "▸" }} {{ state.doc === "asset" ? "Parts" : "Its own parts" }} · {{ (s.parts || []).length }}{{ Object.keys(s.groups || {}).length ? `, ${Object.keys(s.groups).length} groups` : "" }}</h2>
    <template v-if="partsOpen">
      <template v-for="row in tree" :key="row.group ? `g/${row.group}` : row.i">
        <button v-if="row.group" class="row grp" :class="{ on: state.sel?.kind === 'group' && state.sel.name === row.group }" :style="{ paddingLeft: `${12 + row.depth * 14}px` }"
          title="A group: what's in it moves together" @click="select({ kind: 'group', name: row.group })">
          <span class="ic">▣</span> {{ row.group }} <small>{{ row.count }} part{{ row.count === 1 ? "" : "s" }}</small>
        </button>
        <button v-else class="row" :class="{ on: isSel('part', row.i) }" :style="{ paddingLeft: `${12 + row.depth * 14}px` }" @click="select({ kind: 'part', i: row.i })">
          <span class="ic">{{ SHAPE_ICON[row.part.shape] || "▫️" }}</span> {{ partName(row.part, row.i) }}
          <small v-if="row.part.color && row.part.color.startsWith('#')" class="swatch" :style="{ background: row.part.color }" />
        </button>
      </template>
      <p v-if="!(s.parts || []).length" class="hint pad">Its own scenery, made of shapes: pick one under 🧩 Shapes in the library, then click where it goes.</p>
      <div class="pad"><button class="btn small" title="An empty group: pick it, then pick a shape to put in it" @click="addGroup()">＋ Group</button></div>
    </template>
    </template>

    <template v-if="state.doc === 'scene'">
    <template v-if="(s.locals || []).length || s.ground">
      <h2 class="toggle" @click="open.locals = !open.locals">{{ open.locals ? "▾" : "▸" }} Locals · {{ (s.locals || []).length }}</h2>
      <template v-if="open.locals">
        <button v-for="{ l, i } in locals" :key="i" class="row" :class="{ on: isSel('local', i) }" @click="select({ kind: 'local', i })">
          <span class="ic">🙂</span> {{ l.name || `local ${i + 1}` }} <small>{{ l.steps ? "walks" : l.act || "" }}</small>
        </button>
      </template>
    </template>

    <template v-if="routes.length">
      <h2 class="toggle" @click="open.routes = !open.routes">{{ open.routes ? "▾" : "▸" }} Routes · {{ routes.filter((r) => r.n).length }}</h2>
      <template v-if="open.routes">
        <template v-for="r in routes" :key="r.key">
          <button v-if="r.n" class="row" :class="{ on: state.sel?.kind === 'route' && state.sel.key === r.key }" @click="select({ kind: 'route', key: r.key, j: 0 })">
            <span class="ic">{{ r.emoji }}</span> {{ r.label }} <small>{{ r.n }} steps</small>
          </button>
          <button v-else class="row ghost" :title="`None yet: ${r.none}. Click to give them their own.`" @click="addRoute(r.key)">
            <span class="ic">{{ r.emoji }}</span> {{ r.label }} <small>＋ own steps</small>
          </button>
        </template>
      </template>
    </template>

    <h2 class="toggle" @click="open.nodes = !open.nodes">{{ open.nodes ? "▾" : "▸" }} Walking points · {{ nodes.length }}</h2>
    <template v-if="open.nodes">
      <button v-for="n in nodes" :key="n.name" class="row" :class="{ on: isSel('node', n.name) }" @click="select({ kind: 'node', name: n.name })">
        <span class="ic">•</span> {{ n.name }} <small>{{ n.on ? `on ${n.on} · ` : "" }}{{ n.links ? `${n.links} link${n.links > 1 ? "s" : ""}` : "⚠ no links" }}</small>
      </button>
      <div class="pad"><button class="btn small" title="Click where it goes" @click="newNode">＋ Walking point</button></div>
    </template>

    <template v-if="spots.length">
      <h2 class="toggle" @click="open.spots = !open.spots">{{ open.spots ? "▾" : "▸" }} Spots · {{ spots.length }}</h2>
      <template v-if="open.spots">
        <button v-for="p in spots" :key="`${p.on}/${p.name}`" class="row" :class="{ on: isSel('spot', p.name) }" @click="select({ kind: 'spot', name: p.name })">
          <span class="ic">🪑</span> {{ p.name }} <small v-if="p.on">on {{ p.on }}</small>
        </button>
      </template>
    </template>

    <template v-if="places.length">
      <h2 class="toggle" @click="open.places = !open.places">{{ open.places ? "▾" : "▸" }} Places · {{ places.length }}</h2>
      <template v-if="open.places">
        <button v-for="p in places" :key="`${p.on}/${p.name}`" class="row" :class="{ on: placeOn(p) }" @click="select(p.sel)">
          <span class="ic">📍</span> {{ p.name }} <small>{{ p.n ? `${p.n} point${p.n > 1 ? "s" : ""}` : "" }}{{ p.n && p.on ? " · " : "" }}{{ p.on ? `on ${p.on}` : "" }}</small>
        </button>
      </template>
    </template>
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
.swatchic { height: 12px; border-radius: 3px; border: 1px solid rgba(0,0,0,.15); width: 14px !important; margin: 0 2px; }
.swatch { width: 12px; height: 12px; border-radius: 3px; border: 1px solid rgba(0,0,0,.15); flex: none; }
.ic { width: 18px; text-align: center; flex: none; }
.room { font-size: 11px; font-weight: 700; color: var(--ink-2); padding: 6px 12px 2px; }
.toggle { cursor: pointer; user-select: none; }
.grp { font-weight: 600; }
.row.ghost { color: var(--ink-2); font-style: italic; }
.btn.small { padding: 2px 9px; font-size: 12px; margin-top: 4px; }
.pad { padding: 4px 12px; margin: 0; }
</style>
