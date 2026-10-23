<script setup>
// The settings of a wall (its kind, its ends, its doors and windows) or a room (its id, name, where and how big,
// its floor: a colour, or a material it tints). The walls' material (all of them). Part of the properties panel, in
// walls mode.
import { computed } from "vue";
import { state, select } from "../store.js";
import * as A from "../actions.js";
import { MATERIALS } from "@engine/index.js";
import MaterialPick from "./MaterialPick.vue";

const sel = computed(() => state.sel);
const wall = computed(() => (sel.value?.kind === "wall" ? state.scene?.walls?.[sel.value.i] : null));
const room = computed(() => (sel.value?.kind === "room" ? state.scene?.rooms?.[sel.value.id] : null));
const len = computed(() => (wall.value ? A.wallLength(wall.value) : 0));
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) ? Math.round(v * 100) / 100 : undefined; };
const setEnd = (end, k, e) => {
  const v = num(e);
  if (v === undefined) return;
  const p = [...wall.value[end]];
  p[k] = v;
  A.moveWallEnd(sel.value.i, end, p);
};
// a new length: b moves along the wall
const setLength = (e) => {
  const L = num(e), w = wall.value;
  if (!L || L < 0.1) return;
  const ux = (w.b[0] - w.a[0]) / len.value, uz = (w.b[1] - w.a[1]) / len.value;
  A.moveWallEnd(sel.value.i, "b", [w.a[0] + ux * L, w.a[1] + uz * L]);
};
const pickOpening = (j) => select({ kind: "wall", i: sel.value.i, opening: j });
const setRect = (k, e) => {
  const v = num(e);
  if (v === undefined || (k >= 2 && v < 0.2)) return;
  const r = [...room.value.rect];
  r[k] = v;
  A.setRoom(sel.value.id, { rect: r });
};
// a floor's material: it starts in the material's colour (then a tint); the walls': in theirs
const setFloorMaterial = (v) => A.setRoom(sel.value.id, { material: v || undefined, ...(v ? { floor: MATERIALS[v.slice(1)]?.color, tiles: undefined } : {}) }, `${sel.value.id}: its floor`);
const setWallMaterial = (v) => {
  const ws = { ...state.scene.wallStyle, material: v || undefined };
  if (v) delete ws.color;
  A.setSceneProp("wallStyle", Object.values(ws).some((x) => x !== undefined) ? ws : undefined);
};
const bad = (o) => o.to <= o.from || o.from < 0 || o.to > len.value + 0.01;
</script>

<template>
  <!-- a wall -->
  <template v-if="wall">
    <h2>🧱 Wall {{ sel.i + 1 }} <small class="kind">{{ wall.kind === "ext" ? "outside" : "inside" }} · {{ len.toFixed(2) }} m</small></h2>
    <div class="grid">
      <label>Kind</label>
      <select :value="wall.kind" @change="A.setWall(sel.i, { kind: $event.target.value }, 'changed a wall\'s kind')">
        <option value="ext">Outside: full height (folds down facing you)</option>
        <option value="int">Inside: cut low</option>
      </select>
      <label>Length</label><input type="number" step="0.05" min="0.1" :value="len.toFixed(2)" @change="setLength">
      <label title="all the walls (their tops stay dark, like a cut)">All walls</label>
      <MaterialPick :value="state.scene.wallStyle?.material || ''" none="— plain" @pick="setWallMaterial" />
    </div>
    <h2>Ends</h2>
    <div class="grid ends">
      <span /><b>x</b><b>z</b>
      <label class="a">● a</label>
      <input type="number" step="0.05" :value="wall.a[0]" @change="setEnd('a', 0, $event)">
      <input type="number" step="0.05" :value="wall.a[1]" @change="setEnd('a', 1, $event)">
      <label class="b">● b</label>
      <input type="number" step="0.05" :value="wall.b[0]" @change="setEnd('b', 0, $event)">
      <input type="number" step="0.05" :value="wall.b[1]" @change="setEnd('b', 1, $event)">
    </div>
    <p class="hint pad">Drag an end (a green, b red) to move it: the walls that meet it there move too. Outside walls go round
      clockwise (the outside on the left of a → b): <button class="link" @click="A.flipWall(sel.i)">⇄ flip it</button> if it folds the wrong way.</p>
    <h2>Doors and windows</h2>
    <div v-for="(o, j) in wall.openings || []" :key="j" class="opening" :class="{ on: sel.opening === j, bad: bad(o) }" @click="pickOpening(j)">
      <div class="line">
        <select :value="o.type" @change="A.setOpening(sel.i, j, { type: $event.target.value, sill: $event.target.value === 'window' ? 0.9 : undefined })">
          <option value="door">🚪 Door</option>
          <option value="window">🪟 Window</option>
        </select>
        <small>{{ (o.to - o.from).toFixed(2) }} m wide</small>
        <button class="x" title="Take it out" @click.stop="A.removeOpening(sel.i, j)">✕</button>
      </div>
      <div class="line nums">
        <label>from</label><input type="number" step="0.05" :value="o.from" @change="A.setOpening(sel.i, j, { from: num($event) })">
        <label>to</label><input type="number" step="0.05" :value="o.to" @change="A.setOpening(sel.i, j, { to: num($event) })">
        <template v-if="o.type === 'window'"><label>sill</label><input type="number" step="0.05" :value="o.sill ?? 0.9" @change="A.setOpening(sel.i, j, { sill: num($event) })"></template>
      </div>
    </div>
    <p class="hint pad">Metres along the wall from a. {{ (wall.openings || []).some(bad) ? "⚠ One goes past the wall's ends." : "" }}</p>
    <div class="actions">
      <button class="btn" @click="A.addOpening(sel.i, 'door')">＋ 🚪 Door</button>
      <button class="btn" @click="A.addOpening(sel.i, 'window')">＋ 🪟 Window</button>
      <button class="btn danger" title="Del" @click="A.removeWall(sel.i)">🗑</button>
    </div>
  </template>

  <!-- a room -->
  <template v-else-if="room">
    <h2>🟫 {{ room.label || sel.id }} <small class="kind">a room</small></h2>
    <div class="grid">
      <label>Id</label><input type="text" :value="sel.id" title="the app finds the room by it (to-dos, shopping lists…)" @change="A.renameRoom(sel.id, $event.target.value.trim())">
      <label>Name</label><input type="text" :value="room.label" @change="A.setRoom(sel.id, { label: $event.target.value })">
      <label>Floor</label><MaterialPick :value="room.material || ''" none="— a colour (planks)" :tint="room.floor || ''" @pick="setFloorMaterial" />
      <label>{{ room.material ? "Tint" : "Colour" }}</label><input type="color" :value="room.floor || '#D8B48A'" @change="A.setRoom(sel.id, { floor: $event.target.value.toUpperCase() })">
      <template v-if="!room.material"><label>Tiles</label><input type="checkbox" class="check" :checked="!!room.tiles" @change="A.setRoom(sel.id, { tiles: $event.target.checked })"></template>
    </div>
    <h2>Where · how big</h2>
    <div class="grid xyz">
      <label>x</label><input type="number" step="0.05" :value="room.rect[0]" @change="setRect(0, $event)">
      <label>z</label><input type="number" step="0.05" :value="room.rect[1]" @change="setRect(1, $event)">
      <label>wide</label><input type="number" step="0.05" min="0.2" :value="room.rect[2]" @change="setRect(2, $event)">
      <label>deep</label><input type="number" step="0.05" min="0.2" :value="room.rect[3]" @change="setRect(3, $event)">
    </div>
    <p class="hint pad">x, z: its corner nearest the plan's 0, 0 (wide along x, deep along z). Drag the arrows to move it. Its walls are
      their own: draw them with ＋ Wall.</p>
    <div class="actions">
      <button class="btn danger" title="Del" @click="A.removeRoom(sel.id)">🗑 Delete the room</button>
    </div>
  </template>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 6px 8px; align-items: center; padding: 0 12px; }
.grid.xyz { grid-template-columns: 34px 1fr 38px 1fr; }
.grid.ends { grid-template-columns: 40px 1fr 1fr; }
.grid.ends b { font-size: 11px; color: var(--ink-2); text-align: center; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.a { color: var(--good) !important; }
.b { color: var(--red) !important; }
.check { justify-self: start; }
.pad { padding: 0 12px; margin: 6px 0; }
.link { border: 0; background: none; color: var(--accent); font-weight: 700; padding: 0; cursor: pointer; }
.opening { margin: 4px 12px; padding: 6px; border-radius: 8px; border: 1px solid var(--line); cursor: pointer; display: grid; gap: 5px; }
.opening .line { display: flex; gap: 6px; align-items: center; }
.opening .line select { width: auto; }
.opening .line small { color: var(--ink-2); margin-left: auto; }
.opening .nums input { min-width: 0; flex: 1; }
.opening.on { border-color: var(--accent); background: var(--accent-soft); }
.opening.bad { border-color: var(--red); }
.opening label { font-size: 11px; color: var(--ink-2); }
.opening .x { border: 0; background: none; color: var(--ink-2); cursor: pointer; }
.actions { display: flex; gap: 8px; padding: 14px 12px 0; flex-wrap: wrap; }
</style>
