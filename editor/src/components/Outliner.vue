<script setup>
// The scene's things, in sections that open and close (kept for next time), the mode's own first: :house: the rooms and
// what's placed in each (a picked thing shows its own spots and places under it), :puzzle: its own parts (by group),
// :clapperboard: the stage (the camera, the sun and the sky, the lights), :smile: people (locals, routes), :brick-wall: the plan (rooms, walls
// named by the rooms they're along, roofs, stairs), :footprints: paths
// (walking points, spots, places). Click one to pick it (Shift: more), right-click for what to do with it.
// What's on what shows as a tree: a placed thing's spots, places and walking points under it (▸ opens them), a group's
// parts and groups under it. Drag a row onto a placed thing or a group to put it on (in) it, onto the scene's row to
// take it off. Each row: :eye: hide / show in the view, :lock: lock (not picked in the view by mistake).
// :lightbulb: Lights (lights mode first): the sun, the sky, its own lights, the lamps of placed things and its own light parts,
// each with a :lightbulb: to switch it off in the view (Ctrl-click: only it on; not saved).
const ARCH_LIST = [["columns", "column", "landmark", "column"], ["beams", "beam", "minus", "beam"], ["terraces", "terrace", "rectangle", "terrace"], ["pools", "pool", "pool", "pool"], ["beds", "bed", "flower", "garden bed"]];
import { slotEntries } from "../plugins.js";
import { removeDim } from "../actions.js";
import { stairsRise, stairsSteps, roadKind, roomPoints, polygonArea } from "@engine/scene/data.js";
import { computed, ref } from "vue";
import { state, select, pickFrom, picked, isHidden, isLocked, isPicked, isLitOff, toggleLit, open as openFile } from "../store.js";
import { view } from "../viewapi.js";
import { LIBRARY_BY_ID, resolveScene } from "@engine/index.js";
import { floorsOf, addFloor, wallLength, addGroup, addRoute, addCamera, addLight, addLightAt, CAST_ROUTES, CHAR_POSES, isMark, parentPicked, unparentPicked } from "../actions.js";
import { camerasOf, mainCamera, CHANNELS, lightType, LIGHT_DEFAULTS } from "@engine/index.js";
import { M } from "../moves.js";
import Eye from "./Eye.vue";
import { badgeOf } from "@engine/core/badge.js";

const filter = ref("");
const has = (text) => !filter.value || String(text).toLowerCase().includes(filter.value.toLowerCase());
const s = computed(() => state.scene || {});
const items = computed(() => (s.value.layout || []).map((it, i) => ({ it, i, a: LIBRARY_BY_ID[it.asset] })).filter(({ it }) => has(`${it.name} ${it.asset} ${it.room}`)));
// by room (a scene with rooms), else all together
const byRoom = computed(() => {
  const rooms = s.value.rooms || {}, out = [], groups = {};
  for (const x of items.value) (groups[x.it.room || ""] ||= []).push(x);
  for (const id of [...Object.keys(rooms), ""]) if (groups[id]) out.push({ id, label: id ? rooms[id].label || id : (Object.keys(rooms).length ? "Elsewhere" : ""), floor: rooms[id]?.floor, list: groups[id] });
  return out;
});
const SHAPE_ICON = { box: "box", cylinder: "cylinder", ball: "circle", dome: "◓", ring: "circle", wedge: "ruler", cone: "triangle", mesh: "shapes", text: "type", picture: "image", light: "lightbulb", character: "smile" };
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
  const out = Object.keys(s.value.spots || {}).map((name) => ({ name, on: null }));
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
  // (and the places that are points of it)
  for (const name of resolveScene(s.value).placeNodes) own.push({ name, on: null, place: true });
  const edges = s.value.paths?.edges || [];
  return own.map((n) => ({ ...n, links: edges.filter((e) => e.includes(n.name)).length })).filter((n) => has(`${n.name} ${n.on || ""}`));
});
const newNode = () => { select(null); state.placing = "@node"; };
const newSpot = () => { select(null); state.placing = "@spot"; };
const newPlace = () => { select(null); state.placing = "@place"; };
// routes: the cast's (a scene they're shown in: not an interior, where the app walks them) and the locals'
const routes = computed(() => {
  const out = [], cast = state.config?.cast || [];
  if (!s.value.rooms) for (const key of Object.keys(CAST_ROUTES)) {
    const c = key === "steps2" ? cast[1] : cast[0], n = s.value[key]?.length || 0;
    const label = `${c?.label || "the cast"}${key === "solo" ? ", alone" : ""}`;
    const none = key === "steps2" ? "the first one's, from halfway" : key === "solo" ? "the same as with two" : "stands in the middle";
    out.push({ key, badge: badgeOf(c) || { icon: "user" }, label, n, none });
  }
  (s.value.locals || []).forEach((l, i) => { if (l.steps?.length) out.push({ key: `local:${i}`, badge: { icon: "user" }, label: l.name || `local ${i + 1}`, n: l.steps.length }); });
  return out.filter((r) => has(`${r.label} ${r.key} route`));
});
// right-click a row: it's picked (unless it is already), then the menu
const rowMenu = (e, sel) => { if (!isPicked(sel)) select(sel); view.menu?.({ x: e.clientX, y: e.clientY }); };
const isSel = (kind, key) => picked().some((p) => p.kind === kind && (p.i === key || p.name === key));   // (the active one and the others picked with it)
// a wall or a room: picked in walls mode
const pickPlan = (sel) => { state.mode = "walls"; setTimeout(() => select(sel)); };
// (the plugins' outliner sections under the plan: each with the rows its scene has, none: not there)
const planSections = computed(() => (state.version, slotEntries("outliner", (e) => (e.under || "plan") === "plan").map((x) => ({ ...x, rows: (state.scene && x.entry.rows(state.scene)) || [] })).filter((x) => x.rows.length)));

// open or closed: sections, sub-lists and rooms ("room:kitchen"); what wasn't touched follows the mode (its own section open)
const open = ref((() => { try { return JSON.parse(localStorage.getItem("editor-outliner")) || {}; } catch { return {}; } })());
const ORDER = { cameras: ["cameras", "things", "parts", "people", "plan", "paths"], lights: ["lights", "things", "parts", "people", "plan", "paths"], things: ["things", "stage", "parts", "people", "plan", "paths"], walls: ["plan", "things", "parts", "people", "paths", "stage"], paths: ["paths", "people", "things", "parts", "plan", "stage"] };
const isStage = (kind, i) => state.sel?.kind === kind && (i === undefined || state.sel.i === i);
// :building: the floors (a building's): top to bottom; a click works on it (what's drawn goes on it); its three keys: shown,
// ghosted, hidden in the view (as usual: what's above the one worked on hidden, what's below it ghosted)
const floors = computed(() => (state.version, state.doc === "scene" && state.scene ? floorsOf(state.scene) : []));
const showFloors = computed(() => floors.value.length > 1 || state.mode === "walls");
const workId = computed(() => state.level ?? floors.value.find((f) => f.ground)?.id);
const floorIdx = (id) => floors.value.findIndex((f) => f.id === id);
const floorHow = (f) => state.floorShow[f.id] ?? (floorIdx(f.id) > floorIdx(workId.value) ? "off" : floorIdx(f.id) < floorIdx(workId.value) ? "ghost" : "on");
const workOn = (f) => { state.level = f.ground ? null : f.id; if (state.floorShow[f.id] === "off") { const { [f.id]: _, ...rest } = state.floorShow; state.floorShow = rest; } };
const showFloor = (f, how) => { state.floorShow = { ...state.floorShow, [f.id]: how }; };
const allFloors = () => { state.floorShow = Object.fromEntries(floors.value.map((f) => [f.id, "on"])); };
const floorsUsual = () => { state.floorShow = {}; };
const FLOOR_HOW = [["on", "eye", "Shown"], ["ghost", "ghost", "Ghosted: faint, seen through"], ["off", "eye-off", "Hidden"]];
const order = computed(() => (state.doc === "asset" ? ["parts"] : ORDER[state.mode] || ORDER.things));
const SUB_OPEN = { floors: true, locals: true, routes: true, nodes: true, spots: true, places: true, rooms: true, walls: true, extras: true, stage: true };
const isOpen = (k) => !!filter.value || (open.value[k] ?? (!!SUB_OPEN[k] || k === order.value[0]));
// (a room's folder starts closed; the room of the thing that's picked opens)
const pickedRoom = computed(() => (state.sel?.kind === "item" ? s.value.layout?.[state.sel.i]?.room || "" : null));
const roomOpen = (id) => isOpen(`room:${id}`) || pickedRoom.value === id;
function toggle(k) {
  open.value = { ...open.value, [k]: !isOpen(k) };
  try { localStorage.setItem("editor-outliner", JSON.stringify(open.value)); } catch {}
}
const chev = (k) => (isOpen(k) ? "chevron-down" : "chevron-right");
// a wall: named by the rooms it's along (an outside one: "outside")
function wallName(w, i) {
  const names = [];
  // (a room is along it when one of its sides runs where the wall does, any shape)
  const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1, ux = (w.b[0] - w.a[0]) / len, uz = (w.b[1] - w.a[1]) / len;
  const off = (p) => Math.abs((p[0] - w.a[0]) * uz - (p[1] - w.a[1]) * ux), at = (p) => (p[0] - w.a[0]) * ux + (p[1] - w.a[1]) * uz;
  for (const [id, r] of Object.entries(s.value.rooms || {})) {
    if ((r.level ?? null) !== (w.level ?? null)) continue;   // (:building: a room on another floor isn't along it)
    const pts = roomPoints(r);
    const along = pts.some((p, k) => {
      const q = pts[(k + 1) % pts.length];
      if (off(p) > 0.25 || off(q) > 0.25) return false;
      const [t0, t1] = [at(p), at(q)].sort((m, n) => m - n);
      return Math.min(t1, len) - Math.max(t0, 0) > 0.2;
    });
    if (along) names.push(r.label || id);
  }
  if (w.kind === "ext" && names.length < 2) names.push("outside");
  return names.length ? names.join(" · ") : `wall ${i + 1}`;
}
const walls = computed(() => (s.value.walls || []).map((w, i) => ({ w, i, name: wallName(w, i) })).filter(({ name }) => has(`${name} wall`)));
// a placed thing's own spots, places and walking points (shown under it when it's the one picked)
const ownOf = (it, i) => [
  ...Object.keys(it.spots || {}).map((name) => ({ ic: "armchair", name, sel: { kind: "spot", name } })),
  ...Object.entries(it.places || {}).map(([name, v]) => ({ ic: "map-pin", name, sel: v?.points?.length ? { kind: "place", name, owner: i, k: 0 } : { kind: "place", name } })),
  ...Object.keys(it.nodes || {}).map((name) => ({ ic: "dot", name, sel: { kind: "node", name } })),
];
const isActive = (kind, i) => state.sel?.kind === kind && state.sel.i === i;
// a placed thing's own: open (▸, kept for next time by its name), or shown while it's picked
const ownOpen = (it, i) => isOpen(`own:${it.name || i}`) || isActive("item", i) || (!!filter.value && ownOf(it, i).some((o) => has(o.name)));
const isOn = (sel) => picked().some((p) => p.kind === sel.kind && p.name === sel.name && (sel.owner === undefined || p.owner === sel.owner));

// ── :lightbulb: every light, each with its key (state.lit.off) and what a click picks ──
const lampsIn = (it) => ((LIBRARY_BY_ID[it.asset] || s.value.assets?.[it.asset])?.parts || []).filter((p) => p.shape === "light");
const lights = computed(() => {
  const L = s.value.lighting || {};
  const out = [
    { key: "sun", ic: "sun", name: "Sun", note: L.sun ? "its own" : "as usual", color: L.sun?.color || "#FFF1DC", sel: { kind: "sun" } },
    { key: "sky", ic: "cloud-sun", name: "Sky", note: L.sky ? "its own" : "as usual", color: L.sky?.color || "#FFFFFF", sel: { kind: "sun" } },
  ];
  (s.value.lights || []).forEach((l, i) => out.push({ key: `light:${i}`, ic: lightType(l).icon, name: l.name || `light ${i + 1}`, note: `${l.power ?? LIGHT_DEFAULTS[lightType(l).id].power}`, color: l.color || LIGHT_DEFAULTS[lightType(l).id].color || "#FFFFFF", sel: { kind: "light", i }, own: true }));
  (s.value.layout || []).forEach((it, i) => {
    const ls = lampsIn(it);
    if (ls.length) out.push({ key: `item:${i}`, ic: LIBRARY_BY_ID[it.asset] || { icon: "lamp" }, name: it.name || it.asset, note: ls.length > 1 ? `${ls.length} lights` : it.room || "", color: ls[0].color || "#FFD9A0", sel: { kind: "item", i }, lamp: true });
  });
  (s.value.parts || []).forEach((p, i) => { if (p.shape === "light") out.push({ key: `part:${i}`, ic: "lightbulb", name: partName(p, i), note: "its own part", color: p.color || "#FFD9A0", sel: { kind: "part", i }, lamp: true }); });
  return out.filter((l) => has(`${l.name} ${l.key} light`));
});
const lightKeys = computed(() => lights.value.map((l) => l.key));
const isLightOn = (l) => picked().some((p) => p.kind === l.sel.kind && (p.kind === "sun" ? l.key === "sun" : p.i === l.sel.i));
const switchLight = (e, l) => toggleLit(l.key, e.ctrlKey || e.metaKey, lightKeys.value);
const litCount = computed(() => lights.value.filter((l) => !isLitOff(l.key)).length);
const newLight = (type) => addLightAt(type, view.vp?.cursor);

// ── drag a row onto another: onto a placed thing (spots, places, walking points), into a group (parts, groups), onto
// the scene's row (off what it's on) ──
const dragging = ref(null), over = ref(null);
const keyOf = (sel) => (sel ? `${sel.kind}:${sel.i ?? sel.name}` : "scene");
function dragStart(e, sel) {
  dragging.value = sel;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", keyOf(sel));
}
// can what's dragged go onto target (null: the scene)?
function accepts(target) {
  const d = dragging.value;
  if (!d) return false;
  if (!target) return isMark(d) || d.kind === "part" || d.kind === "group";
  if (target.kind === "item") return isMark(d);
  if (target.kind === "group") return d.kind === "part" || (d.kind === "group" && d.name !== target.name);
  return false;
}
const dragOver = (e, target) => { if (accepts(target)) { e.preventDefault(); over.value = keyOf(target); } };
const dragLeave = (target) => { if (over.value === keyOf(target)) over.value = null; };
function drop(target) {
  const d = dragging.value;
  dragging.value = null; over.value = null;
  if (!d || !accepts(target)) return;
  if (target) parentPicked([d], target); else unparentPicked([d]);
}
const dragEnd = () => { dragging.value = null; over.value = null; };
// a room's row: in walls mode it picks the room, else it opens and closes what's in it
const roomRow = (id) => (state.mode === "walls" && id ? select({ kind: "room", id }) : toggle(`room:${id}`));
// a placed thing, double-clicked: its asset in a tab of its own (back here, the scene shows it as it is then)
function openAsset(it) { const a = state.assets.find((x) => x.id === it.asset && x.data); if (a) openFile(a.file); }
</script>

<template>
  <aside class="panel outliner">
    <div class="ptabs"><span class="ptab on"><Icon name="list-tree" /> Outliner</span></div>
    <div class="search"><input v-model="filter" type="text" placeholder="Find…" aria-label="Find in the scene"></div>
    <button class="row" :class="{ on: !state.sel, drop: over === 'scene' }" :title="dragging ? 'Drop here: off what it\'s on (the scene\'s own)' : ''" @click="select(null)"
      @dragover="dragOver($event, null)" @dragleave="dragLeave(null)" @drop.prevent="drop(null)">
      <span class="ic"><Badge :of="s" kind="scene" /></span> {{ s.label || s.id }} <small>settings</small>
    </button>
    <div v-if="s.ground" class="row static"><span class="ic"><Icon name="circle" /></span> Ground <small>{{ s.ground.shape || "disc" }}</small></div>

    <!-- a character: how they're shown while you dress them -->
    <template v-if="state.doc === 'character'">
      <h2>Shown</h2>
      <button v-for="(p, id) in CHAR_POSES" :key="id" class="row" :class="{ on: state.charPose === id }" @click="state.charPose = id"><Label :text="p.label" /></button>
    </template>

    <!-- an animation: its keys -->
    <template v-if="state.doc === 'move'">
      <h2>Keys · {{ (s.keys || []).length }}</h2>
      <button v-for="(k, i) in s.keys || []" :key="i" class="row" :class="{ on: M.key === i }" @click="M.playing = false; M.key = i">
        <span class="ic"><Icon name="diamond" /></span> key {{ i + 1 }} <small>{{ k.at }} s · {{ Object.keys(k).filter((n) => CHANNELS[n]).length }} joints</small>
      </button>
    </template>

    <template v-if="state.doc === 'scene' || state.doc === 'asset'">
      <!-- :building: the floors: which one to work on, which ones are shown -->
      <template v-if="state.doc === 'scene' && showFloors">
        <h2 class="sec" @click="toggle('floors')"><span class="chev"><Icon :name="chev('floors')" :size="12" /></span> <Icon name="building" /> Floors <small>{{ floors.length }}</small></h2>
        <template v-if="isOpen('floors')">
          <button v-for="f in [...floors].reverse()" :key="f.id" class="row floor" :class="{ on: f.id === workId, dim: floorHow(f) !== 'on' }" :aria-pressed="f.id === workId"
            :title="f.id === workId ? 'The floor you work on: what you draw goes on it' : `Work on ${f.label}`" @click="workOn(f)">
            <span class="ic"><Icon :name="f.id === workId ? 'pencil' : 'layers'" :size="13" /></span> {{ f.label }}
            <small>{{ f.y }} m{{ f.count ? ` · ${f.count}` : "" }}</small>
            <span class="fhow" role="group" :aria-label="`How ${f.label} is shown`">
              <span v-for="[how, ic, tip] in FLOOR_HOW" :key="how" class="fk" :class="{ on: floorHow(f) === how }" role="button" tabindex="0" :aria-pressed="floorHow(f) === how"
                :title="`${f.label}: ${tip}`" @click.stop="showFloor(f, how)" @keydown.enter.stop.prevent="showFloor(f, how)"><Icon :name="ic" :size="12" /></span>
            </span>
          </button>
          <div class="floorkeys">
            <button class="btn small" title="Every floor shown, all of it" @click="allFloors"><Icon name="eye" /> All</button>
            <button class="btn small" title="A new floor on top (you work on it)" @click="addFloor('above')"><Icon name="plus" /> Above</button>
            <button class="btn small" title="A new floor under the others (you work on it)" @click="addFloor('below')"><Icon name="plus" /> Below</button>
            <button v-if="Object.keys(state.floorShow).length" class="btn small" title="As usual: above the one you work on hidden, below it faint" @click="floorsUsual"><Icon name="rotate-ccw" /> As usual</button>
          </div>
        </template>
      </template>
      <template v-for="sec in order" :key="sec">
        <!-- :house: the rooms, each with what's placed in it -->
        <template v-if="sec === 'things' && state.doc === 'scene'">
          <h2 class="sec" @click="toggle('things')"><span class="chev"><Icon :name="chev('things')" :size="12" /></span> <Label :text='s.rooms ? ":house: Rooms & things" : ":armchair: Placed things"' /> <small>{{ (s.layout || []).length }}</small></h2>
          <template v-if="isOpen('things')">
            <template v-for="g in byRoom" :key="g.id">
              <button v-if="g.label" class="row folder" :class="{ on: state.sel?.kind === 'room' && state.sel.id === g.id }" :title="state.mode === 'walls' && g.id ? 'Pick the room (▸: open / close)' : 'Open / close'" @click="roomRow(g.id)">
                <span class="chev" @click.stop="toggle(`room:${g.id}`)">{{ roomOpen(g.id) ? "▾" : "▸" }}</span>
                <span class="ic swatchic" :style="{ background: g.floor || 'transparent' }" /> {{ g.label }} <small>{{ g.list.length }}</small>
              </button>
              <template v-if="!g.label || roomOpen(g.id)">
                <template v-for="{ it, i, a } in g.list" :key="i">
                  <button class="row" :class="{ on: isSel('item', i), dim: isHidden({ kind: 'item', i }) || isLocked({ kind: 'item', i }), in: !!g.label, drop: over === `item:${i}` }" :title="`${it.asset} · x ${it.x}, z ${it.z} · double-click: open it in a tab`"
                    @click="pickFrom($event, { kind: 'item', i })" @dblclick="openAsset(it)" @contextmenu.prevent="rowMenu($event, { kind: 'item', i })"
                    @dragover="dragOver($event, { kind: 'item', i })" @dragleave="dragLeave({ kind: 'item', i })" @drop.prevent="drop({ kind: 'item', i })">
                    <span v-if="ownOf(it, i).length" class="chev" title="Its own spots, places, walking points" @click.stop="toggle(`own:${it.name || i}`)">{{ ownOpen(it, i) ? "▾" : "▸" }}</span>
                    <span class="ic"><Badge :of="a || { icon: 'help' }" kind="asset" /></span> {{ it.name || it.asset }}
                    <small v-if="ownOf(it, i).length" :title="`its own: ${ownOf(it, i).map((o) => o.name).join(', ')}`">{{ ownOf(it, i)[0].ic }} {{ ownOf(it, i).length }}</small>
                    <Eye :sel="{ kind: 'item', i }" />
                  </button>
                  <!-- its own spots, places, walking points (they move with it): drag one off, or onto another thing -->
                  <template v-if="ownOpen(it, i)">
                    <button v-for="o in ownOf(it, i)" :key="`${o.ic}${o.name}`" class="row own" :class="{ on: isOn(o.sel), dim: isHidden(o.sel) || isLocked(o.sel), in: !!g.label }"
                      :draggable="isMark(o.sel)" @dragstart="dragStart($event, o.sel)" @dragend="dragEnd"
                      @click="isMark(o.sel) ? pickFrom($event, o.sel) : select(o.sel)" @contextmenu.prevent="rowMenu($event, o.sel)">
                      <span class="ic"><Icon :name="o.ic" /></span> {{ o.name }}
                      <Eye :sel="o.sel" />
                    </button>
                  </template>
                </template>
              </template>
            </template>
            <p v-if="!(s.layout || []).length" class="hint pad">Nothing placed yet: Shift A, or pick something in the library (the inspector's Library key), then click where it goes.</p>
          </template>
        </template>

        <!-- :lightbulb: every light: the sun, the sky, its own, the lamps (each switched on / off in the view) -->
        <template v-if="sec === 'lights' && state.doc === 'scene'">
          <h2 class="sec" @click="toggle('lights')"><span class="chev"><Icon :name="chev('lights')" :size="12" /></span> <Icon name="lightbulb" /> Lights <small>{{ litCount }} of {{ lights.length }} on</small></h2>
          <template v-if="isOpen('lights')">
            <template v-for="(l, k) in lights" :key="l.key">
              <div v-if="l.lamp && !lights[k - 1]?.lamp" class="sub">Lamps <small>in things</small></div>
              <button class="row" :class="{ on: isLightOn(l), dim: isLitOff(l.key), in: l.lamp }" @click="l.sel.kind === 'item' || l.sel.kind === 'part' ? pickFrom($event, l.sel) : select(l.sel)" @contextmenu.prevent="rowMenu($event, l.sel)">
                <span class="ic"><Badge v-if="typeof l.ic === 'object'" :of="l.ic" /><Icon v-else :name="l.ic" /></span> {{ l.name }} <small>{{ l.note }}</small>
                <small class="swatch" :style="{ background: l.color }" />
                <span class="bulb" :class="{ off: isLitOff(l.key) }" :title="isLitOff(l.key) ? 'Off in the view: click to switch it on (Ctrl-click: only it on)' : 'Switch it off in the view (Ctrl-click: only it on; not saved)'" @click.stop="switchLight($event, l)"><Icon :name="isLitOff(l.key) ? 'circle' : 'lightbulb'" /></span>
              </button>
            </template>
            <div class="pad"><button class="btn small" title="A bulb 2 m over the 3D cursor" @click="newLight('point')"><Icon name="plus" /> <Icon name="lightbulb" /> Light</button> <button class="btn small" title="Shining down on the 3D cursor" @click="newLight('spot')"><Icon name="plus" /> <Icon name="spotlight" /> Spot</button> <button class="btn small" title="A soft panel on the ceiling over the 3D cursor (a window, a screen)" @click="newLight('area')"><Icon name="plus" /> <Icon name="rectangle-horizontal" /> Panel</button> <button class="btn small" title="The room's light bouncing round, baked round the 3D cursor" @click="newLight('probe')"><Icon name="plus" /> <Icon name="box" /> Bounce</button></div>
          </template>
        </template>

        <!-- :camera: the cameras: their own list, in cameras mode -->
        <template v-if="sec === 'cameras' && state.doc === 'scene'">
          <h2 class="sec" @click="toggle('cameras')"><span class="chev"><Icon :name="chev('cameras')" :size="12" /></span> <Icon name="camera" /> Cameras <small>{{ camerasOf(s).length }}</small></h2>
          <template v-if="isOpen('cameras')">
            <button v-for="(c, i) in camerasOf(s)" :key="`c${i}`" class="row" :class="{ on: isStage('camera', i) }" @click="select({ kind: 'camera', i })" @contextmenu.prevent="rowMenu($event, { kind: 'camera', i })">
              <span class="ic"><Icon name="camera" /></span> {{ c.name }}<span v-if="c === mainCamera(s)" class="main" title="the main camera"><Icon name="star" /></span>
              <small>{{ c.projection === "iso" ? "iso" : `${c.fov ?? 35}°` }}{{ c.zoom && c.zoom !== 1 ? ` · ×${c.zoom}` : "" }}</small>
            </button>
            <button class="row ghost" title="A camera where the view is now" @click="addCamera(view.vp?.cameraPose())">
              <span class="ic"><Icon name="camera" /></span> {{ camerasOf(s).length ? "Another camera" : "A camera" }} <small><Icon name="plus" /> from the view</small>
            </button>
          </template>
        </template>

        <!-- :clapperboard: the stage: the camera, the sun and the sky, the lights -->
        <template v-if="sec === 'stage' && state.doc === 'scene'">
          <h2 class="sec" @click="toggle('stage')"><span class="chev"><Icon :name="chev('stage')" :size="12" /></span> <Icon name="clapperboard" /> Stage <small>{{ camerasOf(s).length }} camera{{ camerasOf(s).length === 1 ? "" : "s" }} · {{ (s.lights || []).length }} lights</small></h2>
          <template v-if="isOpen('stage')">
            <button v-for="(c, i) in camerasOf(s)" :key="`c${i}`" class="row" :class="{ on: isStage('camera', i) || (i === 0 && state.sel?.kind === 'camera' && state.sel.i === undefined) }" :title="c === mainCamera(s) ? 'The main camera: seen through, unless the cuts say another' : ''"
              @click="select({ kind: 'camera', i })" @contextmenu.prevent="rowMenu($event, { kind: 'camera', i })">
              <span class="ic"><Icon name="camera" /></span> {{ c.name }}<span v-if="c === mainCamera(s)" class="main" title="the main camera"><Icon name="star" /></span>
              <small>{{ c.fov ?? 35 }}°{{ s.timeline?.tracks?.some((tr) => tr.target === c.name) ? " · keyed" : "" }}</small>
            </button>
            <button class="row ghost" title="A camera where the view is now (Shift A · Ctrl Alt 0)" @click="addCamera(view.vp?.cameraPose())">
              <span class="ic"><Icon name="camera" /></span> {{ camerasOf(s).length ? "Another camera" : "A camera" }} <small><Icon name="plus" /> from the view</small>
            </button>
            <button class="row" :class="{ on: isStage('sun') }" @click="select({ kind: 'sun' })">
              <span class="ic"><Icon name="sun" /></span> Sun & sky <small>{{ s.lighting ? "its own" : "as usual" }}</small>
              <span class="bulb" :class="{ off: isLitOff('sun') }" title="The sun on / off in the view (not saved)" @click.stop="toggleLit('sun')"><Icon :name="isLitOff('sun') ? 'circle' : 'lightbulb'" /></span>
            </button>
            <button v-for="(l, i) in s.lights || []" :key="`l${i}`" class="row" :class="{ on: isStage('light', i) }" @click="select({ kind: 'light', i })" @contextmenu.prevent="rowMenu($event, { kind: 'light', i })">
              <span class="ic"><Icon :name="lightType(l).icon" /></span> {{ l.name || `light ${i + 1}` }} <small class="swatch" :style="{ background: l.color || '#FFE2B0' }" />
              <span class="bulb" :class="{ off: isLitOff(`light:${i}`) }" title="On / off in the view (Ctrl-click: only it on; not saved)" @click.stop="toggleLit(`light:${i}`, $event.ctrlKey || $event.metaKey, lightKeys)"><Icon :name="isLitOff(`light:${i}`) ? 'circle' : 'lightbulb'" /></span>
            </button>
            <p v-if="!(s.lights || []).length" class="hint pad">Lights of its own: Shift A, then <Icon name="lightbulb" /> or <Icon name="spotlight" />.</p>
          </template>
        </template>

        <!-- :puzzle: its own parts, by group -->
        <template v-if="sec === 'parts'">
          <h2 class="sec" @click="toggle('parts')"><span class="chev"><Icon :name="chev('parts')" :size="12" /></span> <Icon name="puzzle" /> {{ state.doc === "asset" ? "Parts" : "Own parts" }} <small>{{ (s.parts || []).length }}{{ Object.keys(s.groups || {}).length ? ` · ${Object.keys(s.groups).length} groups` : "" }}</small></h2>
          <template v-if="isOpen('parts')">
            <template v-for="row in tree" :key="row.group ? `g/${row.group}` : row.i">
              <button v-if="row.group" class="row grp" :class="{ on: isSel('group', row.group), dim: isHidden({ kind: 'group', name: row.group }) || isLocked({ kind: 'group', name: row.group }), drop: over === `group:${row.group}` }" :style="{ paddingLeft: `${12 + row.depth * 14}px` }"
                title="A group: what's in it moves together (drop parts or groups on it to put them in)" draggable="true" @dragstart="dragStart($event, { kind: 'group', name: row.group })" @dragend="dragEnd"
                @dragover="dragOver($event, { kind: 'group', name: row.group })" @dragleave="dragLeave({ kind: 'group', name: row.group })" @drop.prevent="drop({ kind: 'group', name: row.group })"
                @click="pickFrom($event, { kind: 'group', name: row.group })" @contextmenu.prevent="rowMenu($event, { kind: 'group', name: row.group })">
                <span class="ic"><Icon name="group" /></span> {{ row.group }} <small>{{ row.count }} part{{ row.count === 1 ? "" : "s" }}</small>
                <Eye :sel="{ kind: 'group', name: row.group }" />
              </button>
              <button v-else class="row" :class="{ on: isSel('part', row.i), dim: isHidden({ kind: 'part', i: row.i }) || isLocked({ kind: 'part', i: row.i }) }" :style="{ paddingLeft: `${12 + row.depth * 14}px` }"
                draggable="true" @dragstart="dragStart($event, { kind: 'part', i: row.i })" @dragend="dragEnd"
                @click="pickFrom($event, { kind: 'part', i: row.i })" @contextmenu.prevent="rowMenu($event, { kind: 'part', i: row.i })">
                <span class="ic"><Icon :name="SHAPE_ICON[row.part.shape] || 'square'" /></span> {{ partName(row.part, row.i) }}
                <small v-if="row.part.color && row.part.color.startsWith('#')" class="swatch" :style="{ background: row.part.color }" />
                <Eye :sel="{ kind: 'part', i: row.i }" />
              </button>
            </template>
            <p v-if="!(s.parts || []).length" class="hint pad">Its own scenery, made of shapes: Shift A, or pick one under <Icon name="puzzle" /> Shapes in the library, then click where it goes.</p>
            <div class="pad"><button class="btn small" title="An empty group: pick it, then pick a shape to put in it" @click="addGroup()"><Icon name="plus" /> Group</button></div>
          </template>
        </template>

        <!-- :smile: people: the locals, the routes -->
        <template v-if="sec === 'people' && state.doc === 'scene' && ((s.locals || []).length || s.ground || routes.length)">
          <h2 class="sec" @click="toggle('people')"><span class="chev"><Icon :name="chev('people')" :size="12" /></span> <Icon name="smile" /> People <small>{{ (s.locals || []).length }} locals · {{ routes.filter((r) => r.n).length }} routes</small></h2>
          <template v-if="isOpen('people')">
            <template v-if="(s.locals || []).length || s.ground">
              <div class="sub" @click="toggle('locals')"><span class="chev"><Icon :name="chev('locals')" :size="12" /></span> Locals <small>{{ locals.length }}</small></div>
              <template v-if="isOpen('locals')">
                <button v-for="{ l, i } in locals" :key="i" class="row in" :class="{ on: isSel('local', i), dim: isHidden({ kind: 'local', i }) || isLocked({ kind: 'local', i }) }" @click="pickFrom($event, { kind: 'local', i })" @contextmenu.prevent="rowMenu($event, { kind: 'local', i })">
                  <span class="ic"><Icon name="smile" /></span> {{ l.name || `local ${i + 1}` }} <small>{{ l.steps ? "walks" : l.act || "" }}</small>
                  <Eye :sel="{ kind: 'local', i }" />
                </button>
              </template>
            </template>
            <template v-if="routes.length">
              <div class="sub" @click="toggle('routes')"><span class="chev"><Icon :name="chev('routes')" :size="12" /></span> Routes <small>{{ routes.filter((r) => r.n).length }}</small></div>
              <template v-if="isOpen('routes')">
                <template v-for="r in routes" :key="r.key">
                  <button v-if="r.n" class="row in" :class="{ on: state.sel?.kind === 'route' && state.sel.key === r.key }" @click="select({ kind: 'route', key: r.key, j: 0 })">
                    <span class="ic"><Badge :of="r" /></span> {{ r.label }} <small>{{ r.n }} steps</small>
                  </button>
                  <button v-else class="row in ghost" :title="`None yet: ${r.none}. Click to give them their own.`" @click="addRoute(r.key)">
                    <span class="ic"><Badge :of="r" /></span> {{ r.label }} <small><Icon name="plus" /> own steps</small>
                  </button>
                </template>
              </template>
            </template>
          </template>
        </template>

        <!-- :brick-wall: the plan: rooms (their floors), walls, roofs, stairs -->
        <template v-if="sec === 'plan' && state.doc === 'scene' && (s.rooms || s.walls)">
          <h2 class="sec" @click="toggle('plan')"><span class="chev"><Icon :name="chev('plan')" :size="12" /></span> <Icon name="brick-wall" /> Plan <small>{{ Object.keys(s.rooms || {}).length }} rooms · {{ (s.walls || []).length }} walls</small></h2>
          <template v-if="isOpen('plan')">
            <div class="sub" @click="toggle('rooms')"><span class="chev"><Icon :name="chev('rooms')" :size="12" /></span> Rooms <small>{{ Object.keys(s.rooms || {}).length }}</small></div>
            <template v-if="isOpen('rooms')">
              <button v-for="(r, id) in s.rooms || {}" :key="id" class="row in" :class="{ on: state.sel?.kind === 'room' && state.sel.id === id }" @click="pickPlan({ kind: 'room', id })">
                <span class="ic swatchic" :style="{ background: r.floor || '#D8B48A' }" /> {{ r.label || id }} <small>{{ r.points ? `${polygonArea(r.points).toFixed(1)} m²` : `${r.rect[2]} × ${r.rect[3]} m · ${(r.rect[2] * r.rect[3]).toFixed(1)} m²` }}</small>
              </button>
            </template>
            <div class="sub" @click="toggle('walls')"><span class="chev"><Icon :name="chev('walls')" :size="12" /></span> Walls <small>{{ walls.length }}</small></div>
            <template v-if="isOpen('walls')">
              <button v-for="{ w, i, name } in walls" :key="`w${i}`" class="row in" :class="{ on: state.sel?.kind === 'wall' && state.sel.i === i }" :title="`wall ${i + 1}`" @click="pickPlan({ kind: 'wall', i })">
                <span class="ic"><Icon :name="w.kind === 'ext' ? 'brick-wall' : 'square'" /></span> {{ name }}
                <small><Icon v-for="(o, k) in w.openings || []" :key="k" :name="o.type === 'door' ? 'door-open' : 'app-window'" :size="11" /> {{ wallLength(w).toFixed(1) }} m</small>
              </button>
            </template>
            <template v-if="(s.dims || []).length">
              <div class="sub" @click="toggle('dims')"><span class="chev"><Icon :name="chev('dims')" :size="12" /></span> Measurements <small>{{ s.dims.length }}</small></div>
              <template v-if="isOpen('dims')">
                <div v-for="(d, i) in s.dims" :key="`dm${i}`" class="row in">
                  <span class="ic"><Icon name="ruler" /></span> {{ Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]).toFixed(2) }} m
                  <button class="dimx" title="Take it away" @click.stop="removeDim(i)"><Icon name="x" /></button>
                </div>
              </template>
            </template>
            <template v-if="ARCH_LIST.some(([k]) => (s[k] || []).length)">
              <div class="sub" @click="toggle('arch')"><span class="chev"><Icon :name="chev('arch')" :size="12" /></span> Structure & garden <small>{{ ARCH_LIST.reduce((n, [k]) => n + (s[k] || []).length, 0) }}</small></div>
              <template v-if="isOpen('arch')">
                <template v-for="[k, kind, icon, label] in ARCH_LIST" :key="k">
                  <button v-for="(x, i) in s[k] || []" :key="`${k}${i}`" class="row in" :class="{ on: state.sel?.kind === kind && state.sel.i === i }" @click="pickPlan({ kind, i })">
                    <span class="ic"><Icon :name="icon" /></span> {{ label }} {{ i + 1 }}
                  </button>
                </template>
              </template>
            </template>
            <!-- the plugins' sections in the plan (docs/plugins.md: outliner, under "plan"): fences… -->
            <template v-for="x in planSections" :key="x.entry.id">
              <div class="sub" @click="toggle(x.entry.id)"><span class="chev"><Icon :name="chev(x.entry.id)" :size="12" /></span> {{ x.entry.section }} <small>{{ x.rows.length }}</small></div>
              <template v-if="isOpen(x.entry.id)">
                <button v-for="(r, j) in x.rows" :key="`${x.entry.id}${j}`" class="row in" :class="{ on: state.sel?.kind === r.sel.kind && state.sel.i === r.sel.i }" @click="pickPlan({ ...r.sel })">
                  <span class="ic"><Icon :name="r.icon || x.entry.icon" /></span> {{ r.label }} <small v-if="r.note">{{ r.note }}</small>
                </button>
              </template>
            </template>
            <template v-if="(s.roads || []).length">
              <div class="sub" @click="toggle('roads')"><span class="chev"><Icon :name="chev('roads')" :size="12" /></span> Roads <small>{{ s.roads.length }}</small></div>
              <template v-if="isOpen('roads')">
                <button v-for="(r, i) in s.roads" :key="`rd${i}`" class="row in" :class="{ on: state.sel?.kind === 'road' && state.sel.i === i }" @click="pickPlan({ kind: 'road', i })">
                  <span class="ic"><Icon :name="roadKind(r).icon" /></span> road {{ i + 1 }} <small>{{ roadKind(r).label.toLowerCase() }} · {{ r.points.length }} points</small>
                </button>
              </template>
            </template>
            <template v-if="(s.roofs || []).length || (s.stairs || []).length || (s.slabs || []).length">
              <div class="sub" @click="toggle('extras')"><span class="chev"><Icon :name="chev('extras')" :size="12" /></span> Roofs, stairs & landings <small>{{ (s.roofs || []).length + (s.stairs || []).length + (s.slabs || []).length }}</small></div>
              <template v-if="isOpen('extras')">
                <button v-for="(r, i) in s.roofs || []" :key="`r${i}`" class="row in" :class="{ on: state.sel?.kind === 'roof' && state.sel.i === i }" @click="pickPlan({ kind: 'roof', i })">
                  <span class="ic"><Icon name="house" /></span> roof {{ i + 1 }} <small>{{ r.style || (r.auto ? "hip" : "gable") }} · {{ r.auto ? "over the top floor" : r.points ? `${r.points.length} corners` : `${r.rect[2]} × ${r.rect[3]} m` }}</small>
                </button>
                <button v-for="(st, i) in s.stairs || []" :key="`s${i}`" class="row in" :class="{ on: state.sel?.kind === 'stairs' && state.sel.i === i }" @click="pickPlan({ kind: 'stairs', i })">
                  <span class="ic"><Icon name="stairs" /></span> stairs {{ i + 1 }} <small>{{ stairsSteps(s, st) }} steps · {{ Math.round(stairsRise(s, st) * 100) / 100 }} m up</small>
                </button>
                <button v-for="(sl, i) in s.slabs || []" :key="`f${i}`" class="row in" :class="{ on: state.sel?.kind === 'slab' && state.sel.i === i }" @click="pickPlan({ kind: 'slab', i })">
                  <span class="ic"><Icon name="square-dashed" /></span> floor {{ i + 1 }} <small>no room · {{ sl.rect[2] }} × {{ sl.rect[3] }} m</small>
                </button>
              </template>
            </template>
          </template>
        </template>

        <!-- :footprints: where people walk and stay, and the app's named places -->
        <template v-if="sec === 'paths' && state.doc === 'scene'">
          <h2 class="sec" @click="toggle('paths')"><span class="chev"><Icon :name="chev('paths')" :size="12" /></span> <Icon name="footprints" /> Paths <small>{{ nodes.length }} points · {{ spots.length }} spots · {{ places.length }} places</small></h2>
          <template v-if="isOpen('paths')">
            <div class="sub" @click="toggle('nodes')"><span class="chev"><Icon :name="chev('nodes')" :size="12" /></span> Walking points <small>{{ nodes.length }}</small></div>
            <template v-if="isOpen('nodes')">
              <button v-for="n in nodes" :key="n.name" class="row in" :class="{ on: isSel(n.place ? 'place' : 'node', n.name), dim: isHidden({ kind: n.place ? 'place' : 'node', name: n.name }) || isLocked({ kind: n.place ? 'place' : 'node', name: n.name }) }"
                draggable="true" @dragstart="dragStart($event, { kind: n.place ? 'place' : 'node', name: n.name })" @dragend="dragEnd"
                @click="pickFrom($event, { kind: n.place ? 'place' : 'node', name: n.name })" @contextmenu.prevent="rowMenu($event, { kind: n.place ? 'place' : 'node', name: n.name })">
                <span class="ic"><Icon :name="n.place ? 'map-pin' : 'dot'" /></span> {{ n.name }} <small>{{ n.on ? `on ${n.on} · ` : "" }}<Label :text="n.links ? `${n.links} link${n.links > 1 ? 's' : ''}` : ':warning: no links'" /></small>
                <Eye :sel="{ kind: n.place ? 'place' : 'node', name: n.name }" />
              </button>
              <div class="pad in"><button class="btn small" title="Click where it goes" @click="newNode"><Icon name="plus" /> Walking point</button></div>
            </template>
            <div class="sub" @click="toggle('spots')"><span class="chev"><Icon :name="chev('spots')" :size="12" /></span> Spots <small>{{ spots.length }}</small></div>
            <template v-if="isOpen('spots')">
              <button v-for="p in spots" :key="`${p.on}/${p.name}`" class="row in" :class="{ on: isSel('spot', p.name), dim: isHidden({ kind: 'spot', name: p.name }) || isLocked({ kind: 'spot', name: p.name }) }"
                draggable="true" @dragstart="dragStart($event, { kind: 'spot', name: p.name })" @dragend="dragEnd"
                @click="pickFrom($event, { kind: 'spot', name: p.name })" @contextmenu.prevent="rowMenu($event, { kind: 'spot', name: p.name })">
                <span class="ic"><Icon name="armchair" /></span> {{ p.name }} <small v-if="p.on">on {{ p.on }}</small>
                <Eye :sel="{ kind: 'spot', name: p.name }" />
              </button>
              <div class="pad in"><button class="btn small" title="Where someone stays: click where it goes" @click="newSpot"><Icon name="plus" /> Spot</button></div>
            </template>
            <div class="sub" @click="toggle('places')"><span class="chev"><Icon :name="chev('places')" :size="12" /></span> Places <small>{{ places.length }}</small></div>
            <template v-if="isOpen('places')">
              <button v-for="p in places" :key="`${p.on}/${p.name}`" class="row in" :class="{ on: placeOn(p), dim: isHidden(p.sel) || isLocked(p.sel) }"
                :draggable="isMark(p.sel)" @dragstart="dragStart($event, p.sel)" @dragend="dragEnd"
                @click="isMark(p.sel) ? pickFrom($event, p.sel) : select(p.sel)" @contextmenu.prevent="rowMenu($event, p.sel)">
                <span class="ic"><Icon name="map-pin" /></span> {{ p.name }} <small>{{ p.n ? `${p.n} point${p.n > 1 ? "s" : ""}` : "" }}{{ p.n && p.on ? " · " : "" }}{{ p.on ? `on ${p.on}` : "" }}</small>
                <Eye :sel="p.sel" />
              </button>
              <div class="pad in"><button class="btn small" title="A named point (the app puts things there; it can be a walking point too): click where it goes" @click="newPlace"><Icon name="plus" /> Place</button></div>
            </template>
          </template>
        </template>
      </template>
    </template>
  </aside>
</template>

<style scoped>
.outliner { padding: 0 6px 20px; }
.search { padding: 6px 8px; }
.search input { height: 28px; border-radius: 9px; }
.row { display: flex; gap: 5px; align-items: center; width: 100%; height: 24px; text-align: left; border: 0; background: none; padding: 0 6px 0 10px; cursor: pointer; border-radius: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row:hover { background: var(--panel-2); }
.row.on { background: var(--cap); color: var(--cap-ink); box-shadow: var(--cap-shadow); font-weight: 600; }
.row.static { cursor: default; color: var(--ink-2); }
.row.static:hover { background: none; }
.row small { color: var(--ink-2); font-weight: 400; margin-left: auto; }
.swatchic { height: 12px; border-radius: 3px; border: 1px solid rgba(0,0,0,.15); width: 14px !important; margin: 0 2px; }
.swatch { width: 12px; height: 12px; border-radius: 3px; border: 1px solid rgba(0,0,0,.15); flex: none; }
.ic { width: 18px; text-align: center; flex: none; }
/* sections (h2.sec), their sub-lists (.sub), a room (.folder); what's inside one is indented (.in) */
.sec { cursor: pointer; user-select: none; margin: 4px 0 0; }
.sec small, .sub small { margin-left: auto; font-weight: 500; text-transform: none; letter-spacing: 0; }
.sub { display: flex; gap: 4px; align-items: center; height: 20px; padding: 0 10px; font-size: 11px; font-weight: 700; color: var(--ink-2); cursor: pointer; user-select: none; }
.chev { width: 10px; flex: none; color: var(--ink-2); font-size: 10px; }
.folder { font-weight: 600; }
.folder .chev { cursor: pointer; }
.row.in, .pad.in { padding-left: 26px; }
.row.own { padding-left: 30px; font-size: 11px; color: var(--ink-2); }
.row.own.in { padding-left: 44px; }
.row.drop { box-shadow: inset 0 0 0 1.5px var(--accent); background: var(--accent-soft); }
.row[draggable="true"] { cursor: grab; }
.row.own.on { color: var(--pick-ink); }
.grp { font-weight: 600; }
/* (the eye and the lock: on hover, or always when it's hidden / locked) */
.row :deep(.toggles) { display: flex; flex: none; }
.row :deep(.eye) { flex: none; width: 18px; text-align: center; font-size: 11px; opacity: 0; filter: grayscale(1); }
.row small + :deep(.toggles) { margin-left: 4px; }
.row :not(small) + :deep(.toggles) { margin-left: auto; }
.row:hover :deep(.eye), .row :deep(.eye.off) { opacity: .8; }
.row :deep(.eye.off) { filter: none; color: var(--ink-2); }
.row.dim { color: var(--ink-2); }
.row.dim .ic { opacity: .4; }
.row.ghost { color: var(--ink-2); font-style: italic; }
.main { color: var(--yellow); margin-left: 3px; }
.row.floor .ic { flex: none; width: 16px; display: grid; place-items: center; }
.row.floor.dim { color: var(--ink-3); }
.fhow { flex: none; display: flex; gap: 1px; margin-left: 6px; padding: 2px; border-radius: 6px; background: var(--groove); box-shadow: var(--groove-shadow); }
.fk { display: grid; place-items: center; width: 20px; height: 17px; border-radius: 4px; color: var(--ink-3); }
.fk:hover { color: var(--ink); }
.fk.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.fk:focus-visible { outline: 1.5px solid var(--active); }
.row.floor.on .fk:not(.on) { color: var(--ink-3); }
.floorkeys { display: flex; gap: 5px; flex-wrap: wrap; padding: 4px 10px 6px; }
.bulb { flex: none; width: 18px; text-align: center; font-size: 11px; margin-left: 4px; cursor: pointer; }
.bulb.off { opacity: .7; }
.row.dim .swatch { opacity: .35; }
.btn.small { padding: 2px 9px; font-size: 12px; margin-top: 4px; }
.pad { padding: 4px 10px; margin: 0; }
.dimx { margin-left: auto; border: 0; background: none; color: var(--ink-2); cursor: pointer; }
</style>
