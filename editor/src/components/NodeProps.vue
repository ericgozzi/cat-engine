<script setup>
// A walking point: its name, where it is, and its links (people walk along them, from one point to the next; a spot
// says which point they come from). Part of the properties panel.
import { computed } from "vue";
import { state, select } from "../store.js";
import * as A from "../actions.js";
import { resolveScene } from "@engine/index.js";

const name = computed(() => state.sel.name);
const data = computed(() => resolveScene(state.scene));
const at = computed(() => data.value.nodes[name.value] || [0, 0, 0]);   // [x, z, y]
const owner = computed(() => A.nodeOwner(name.value));
// which way each link goes: both, only from here, only to here (a click: the next one)
const wayOf = (n) => A.linkWay(state.scene.paths?.edges, name.value, n);
const WAY_ICON = { both: "arrow-left-right", out: "arrow-right", in: "arrow-left" }, NEXT_WAY = { both: "out", out: "in", in: "both" };
const WAY_TIP = { both: "Both ways (click: only from here)", out: "One way: only from here to there (click: only from there)", in: "One way: only from there to here (click: both ways)" };
const links = computed(() => (state.scene.paths?.edges || []).filter((e) => e.includes(name.value)).map(([a, b]) => (a === name.value ? b : a)));
// (a place can be a point of the network too)
const others = computed(() => [...new Set([...Object.keys(data.value.nodes), ...Object.entries(data.value.places).filter(([, p]) => !p.points.length).map(([k]) => k)])]
  .filter((n) => n !== name.value && !links.value.includes(n)).sort());
const isPlace = (n) => !!data.value.places[n] && !state.scene.paths?.nodes?.[n];
// the spots people reach from here
const spots = computed(() => Object.entries(data.value.spots).filter(([, s]) => s.node === name.value).map(([k]) => k));
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : undefined; };
const setAt = (k, e) => {
  const v = num(e);
  if (v === undefined) return;
  const p = [at.value[0], at.value[1], at.value[2] ?? 0];
  p[k] = v;
  A.moveNode(name.value, { x: p[0], y: p[2], z: p[1] });
};
// :building: onto the floor being worked on (its height)
const floorY = computed(() => (state.version, A.floorView().y));
const ontoFloor = () => A.moveNode(name.value, { x: at.value[0], y: floorY.value, z: at.value[1] });
const setOn = (e) => { const v = e.target.value; A.setMarkOwner("node", name.value, v === "" ? null : Number(v)); e.target.value = owner.value ?? ""; };
const linkTo = (e) => { const to = e.target.value; e.target.value = ""; if (to) A.linkNodes(name.value, to); };
const startLink = () => { state.linking = name.value; };
const newFromHere = () => { const from = name.value; select(null); state.placing = "@node"; state.placeInto = from; };
const spotFromHere = () => { const from = name.value; select(null); state.placing = "@spot"; state.placeInto = from; };
</script>

<template>
  <h2><Icon name="dot" /> {{ name }} <small class="kind">a walking point{{ owner === null ? "" : ` on ${state.scene.layout[owner]?.name}` }}</small></h2>
  <div class="grid">
    <label>Name</label><input type="text" :value="name" title="spots find it by it" @change="A.renameNode(name, $event.target.value.trim())">
    <label>On</label>
    <select :value="owner ?? ''" title="On a placed thing it moves and turns with it (Ctrl P / Alt P); it stays where it is" @change="setOn">
      <option value="">(the scene's own)</option>
      <option v-for="(it, j) in state.scene.layout || []" :key="j" :value="j">{{ it.name || it.asset }}</option>
    </select>
  </div>
  <div class="grid xz">
    <label>x</label><input type="number" step="0.05" :value="at[0]" @change="setAt(0, $event)">
    <label>z</label><input type="number" step="0.05" :value="at[1]" @change="setAt(1, $event)">
    <label title="How high it is: its floor, or up a stair">y</label><input type="number" step="0.05" :value="at[2] ?? 0" :disabled="owner !== null" @change="setAt(2, $event)">
  </div>
  <p v-if="owner === null && Math.abs((at[2] ?? 0) - floorY) > 0.005" class="hint pad"><button class="link" @click="ontoFloor"><Icon name="download" /> Onto this floor ({{ floorY }} m)</button></p>
  <p class="hint pad">{{ owner === null ? "Drag the red dot to move it, up and down too." : "On a thing: it moves with it (drag it here, its numbers stay the thing's own)." }}</p>
  <h2>Linked to · {{ links.length }}</h2>
  <div v-for="n in links" :key="n" class="link-row">
    <button class="name" @click="select({ kind: isPlace(n) ? 'place' : 'node', name: n })"><Icon :name="isPlace(n) ? 'map-pin' : 'dot'" /> {{ n }}</button>
    <button class="way" :class="wayOf(n)" :title="WAY_TIP[wayOf(n)]" @click="A.setLinkWay(name, n, NEXT_WAY[wayOf(n)])">{{ WAY_ICON[wayOf(n)] }}</button>
    <button class="x" title="Unlink" @click="A.unlinkNodes(name, n)"><Icon name="x" /></button>
  </div>
  <p v-if="!links.length" class="hint pad"><Icon name="warning" /> Nothing yet: nobody can walk here.</p>
  <div class="pad row2">
    <button class="btn small" :class="{ on: state.linking }" title="Then click another walking point (or a place) in the view" @click="startLink"><Icon name="link" /> Link: click one</button>
    <select @change="linkTo">
      <option value="">or pick it…</option>
      <option v-for="n in others" :key="n" :value="n"><Icon :name="isPlace(n) ? 'map-pin' : 'dot'" /> {{ n }}</option>
    </select>
  </div>
  <template v-if="spots.length">
    <h2>Spots from here</h2>
    <p class="pad small">{{ spots.join(", ") }}</p>
  </template>
  <div class="actions">
    <button class="btn" title="A new walking point linked to this one: click where it goes" @click="newFromHere"><Icon name="plus" /> <Icon name="dot" /> From here</button>
    <button class="btn" title="A new spot people come to from this walking point: click where it goes" @click="spotFromHere"><Icon name="plus" /> <Icon name="armchair" /> Spot</button>
    <button class="btn danger" title="Del (its links go too)" :disabled="owner !== null" @click="A.removeNode(name)"><Icon name="trash" /></button>
  </div>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 4px 8px; align-items: center; padding: 0 12px; }
.grid.xz { grid-template-columns: 22px 1fr 22px 1fr; margin-top: 6px; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.pad { padding: 0 12px; margin: 6px 0; }
.small { font-size: 12px; }
.row2 { display: flex; gap: 6px; align-items: center; }
.row2 select { flex: 1; min-width: 0; }
.btn.small { padding: 2px 8px; font-size: 12px; white-space: nowrap; }
.link-row { display: flex; align-items: center; padding: 0 12px; }
.link-row .name { flex: 1; text-align: left; border: 0; background: none; padding: 3px 0; cursor: pointer; }
.link-row .name:hover { color: var(--accent); }
.link-row .x { border: 0; background: none; color: var(--ink-2); cursor: pointer; }
.link-row .way { border: 1px solid var(--line-2); border-radius: 4px; background: none; padding: 0 6px; margin-right: 4px; cursor: pointer; color: var(--ink-2); }
.link-row .way.out, .link-row .way.in { color: var(--accent); border-color: var(--accent); font-weight: 700; }
.actions { display: flex; gap: 8px; padding: 14px 12px 0; flex-wrap: wrap; }
</style>
