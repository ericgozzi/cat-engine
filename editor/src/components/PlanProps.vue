<script setup>
// The settings of a wall (its kind, its ends, its doors and windows; split it in two), a room (its id, name, where
// and how big, its floor: a colour, or a material it tints), a roof (its style, how high, how far over the walls, its
// colour or material) or stairs (where their foot is, which way, how many steps, how high). The walls' material (all
// of them). Part of the properties panel, in walls mode.
import { computed } from "vue";
import { state, select } from "../store.js";
import * as A from "../actions.js";
import { MATERIALS } from "@engine/index.js";
import { wallHeight, stairsRise, stairsSteps, levelY, ROAD_KINDS, roadKind, roadLanes, roadCrossings, roadLength as lengthOf, LANE_USES, polygonArea, wallThickness } from "@engine/scene/data.js";
import MaterialPick from "./MaterialPick.vue";
import { FENCE_KINDS } from "@engine/scene/fences.js";
import { roofOutline } from "@engine/scene/roofs.js";

const sel = computed(() => state.sel);
// :building: which floor it's on (only when the scene has more than one): moved to another, it stays where it is on the plan
const floors = computed(() => (state.version, A.floorsOf(state.scene)));
const floorOf = (x) => x?.level ?? floors.value.find((f) => f.ground)?.id;
// :building: how high a wall (or stairs) goes: as its floor (up to the floor above), up to a floor, or its own height
const r2 = (v) => Math.round(v * 100) / 100;
const above = (x) => floors.value.filter((f) => f.y > levelY(state.scene, x.level) + 0.01);
const wallHow = (w) => (w.h > 0 ? "own" : w.to ?? "auto");
const stairsHow = (st) => (st.rise > 0 ? "own" : st.to ?? "auto");
const floorAboveLabel = (x) => { const a = above(x)[0]; return a ? `up to the floor above (${a.label})` : "as high as its floor"; };
// :brick-wall: how the wall is shown, and where it's cut (empty: the usual: an outside wall down to its rim, an inside one at 1.15 m)
const SHOWS = [
  { id: "auto", label: "Auto: outside walls lower, inside ones are cut" },
  { id: "full", label: ":arrow-up: Full: always full height" },
  { id: "cutaway", label: ":square-dashed: Cutaway: lowers when it's in the way" },
  { id: "cut", label: ":scissors: Cut: always cut, like a plan" },
];
const usualCut = (w) => { const S = state.scene.wallStyle || {}; return S.cutH ?? ((!w.show || w.show === "auto") && w.kind === "ext" ? S.rimH ?? 0.28 : S.intH ?? 1.15); };
const setCut = (which, e) => { const v = e.target.value === "" ? undefined : num(e); if (v === undefined && e.target.value !== "") return; A.setWallShow(which, { cutH: v === undefined ? undefined : Math.max(0, v) }); };
const wall = computed(() => (sel.value?.kind === "wall" ? state.scene?.walls?.[sel.value.i] : null));
const room = computed(() => (sel.value?.kind === "room" ? state.scene?.rooms?.[sel.value.id] : null));
const roof = computed(() => (sel.value?.kind === "roof" ? state.scene?.roofs?.[sel.value.i] : null));
const stairs = computed(() => (sel.value?.kind === "stairs" ? state.scene?.stairs?.[sel.value.i] : null));
// :road: a road: its kind, how wide (everywhere, or at the point picked), its points
const road = computed(() => (sel.value?.kind === "road" ? state.scene?.roads?.[sel.value.i] : null));
const roadWidthAt = (r, k) => r.widths?.[k] ?? r.width ?? roadKind(r).width;
// the steepest stretch between two points (%)
const roadSlope = computed(() => {
  const P = road.value?.points || [];
  let best = 0;
  for (let k = 1; k < P.length; k++) { const run = Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); if (run > 0.05 && P[k][2] != null && P[k - 1][2] != null) best = Math.max(best, Math.abs(P[k][2] - P[k - 1][2]) / run); }
  return best ? Math.round(best * 100) : 0;
});
const roadLength = computed(() => { const P = road.value?.points || []; let n = 0; for (let k = 1; k < P.length; k++) n += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); return n; });
// :road: its lanes (its own, or its kind's usual ones) and where people cross it
const USE_ICON = { walk: "footprints", run: "rabbit", cycle: "bike", drive: "car" };
const lanesNow = computed(() => (road.value ? roadLanes(road.value, state.scene.driveOn) : []));
const crossingsNow = computed(() => (road.value ? roadCrossings(road.value, state.scene.driveOn) : []));
const setLane = (j, patch) => {
  const lanes = lanesNow.value.map((l) => ({ ...l, use: [...(l.use || ["walk", "run", "cycle"])] }));
  Object.assign(lanes[j], patch);
  for (const l of lanes) { if (!l.way) delete l.way; if (!l.kerb) delete l.kerb; }
  A.setRoadLanes(sel.value.i, lanes);
};
const toggleUse = (j, u) => { const now = lanesNow.value[j].use || ["walk", "run", "cycle"], next = now.includes(u) ? now.filter((x) => x !== u) : [...now, u]; if (next.length) setLane(j, { use: LANE_USES.filter((x) => next.includes(x)) }); };
const addLane = () => A.setRoadLanes(sel.value.i, [...lanesNow.value.map((l) => ({ ...l })), { at: 0, use: ["walk", "run", "cycle"] }]);
const dropLane = (j) => { const lanes = lanesNow.value.filter((_, q) => q !== j).map((l) => ({ ...l })); if (lanes.length) A.setRoadLanes(sel.value.i, lanes); };
const addCrossing = (e) => { const v = num(e); e.target.value = ""; if (v === undefined) return; A.setRoadCrossings(sel.value.i, [...crossingsNow.value, Math.min(Math.max(0, v), lengthOf(road.value))]); };
// :house: what's on a roof, and where its middle is (a new one goes there)
const ON_ROOF = [["windows", "app-window", "Roof window"], ["dormers", "house-plus", "Dormer"], ["chimneys", "brick-wall", "Chimney"]];
const roofMiddle = computed(() => { const pts = (roof.value && roofOutline(state.scene, roof.value)) || [[0, 0]], xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]; });
// :construction: a fence: its kind, height, colour, points; its gates
const fence = computed(() => (sel.value?.kind === "fence" ? state.scene?.fences?.[sel.value.i] : null));
const fenceLength = computed(() => { const P = fence.value?.points || []; let n = 0; for (let k = 1; k < P.length; k++) n += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); return n; });
const fenceAlong = (k) => { const P = fence.value.points; let n = 0; for (let q = 1; q <= k; q++) n += Math.hypot(P[q][0] - P[q - 1][0], P[q][1] - P[q - 1][1]); return n; };
// :square-dashed: a floor with no room (a landing, a terrace): where, how big, its colour
const slab = computed(() => (sel.value?.kind === "slab" ? state.scene?.slabs?.[sel.value.i] : null));
const setSlabRect = (k, e) => {
  const v = num(e);
  if (v === undefined || (k >= 2 && v < 0.2)) return;
  const r = [...slab.value.rect];
  r[k] = v;
  A.setSlab(sel.value.i, { rect: r });
};
const setRoofRect = (k, e) => {
  const v = num(e);
  if (v === undefined || (k >= 2 && v < 0.3)) return;
  const r = [...roof.value.rect];
  r[k] = v;
  A.setRoof(sel.value.i, { rect: r });
};
const setRoofMaterial = (v) => A.setRoof(sel.value.i, { material: v || undefined, ...(v ? { color: MATERIALS[v.slice(1)]?.color } : {}) }, "the roof: what it's made of");
const setStairsMaterial = (v) => A.setStairs(sel.value.i, { material: v || undefined, ...(v ? { color: MATERIALS[v.slice(1)]?.color } : {}) }, "the stairs: what they're made of");
const D = 180 / Math.PI;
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
// a room's walls (the sides looking into it): a material, a colour; its floor's pattern
const PATTERNS = [["planks", "Planks"], ["herringbone", "Herringbone"], ["tiles", "Small tiles"], ["bigTiles", "Big tiles"], ["carpet", "Carpet"]];
const patternOf = (r) => r.pattern || (r.tiles ? "tiles" : "planks");
const setRoomWall = (patch) => {
  const w = { ...(room.value.wall || {}), ...patch };
  for (const k of Object.keys(w)) if (w[k] === undefined || w[k] === "") delete w[k];
  A.setRoom(sel.value.id, { wall: Object.keys(w).length ? w : undefined }, `${sel.value.id}: its walls`);
};
const setRoomWallMaterial = (v) => setRoomWall({ material: v || undefined, ...(v ? { color: MATERIALS[v.slice(1)]?.color } : {}) });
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
    <h2><Icon name="brick-wall" /> Wall {{ sel.i + 1 }} <small class="kind">{{ wall.kind === "ext" ? "outside" : "inside" }} · {{ len.toFixed(2) }} m</small></h2>
    <div class="grid">
      <template v-if="floors.length > 1"><label>Floor</label><select :value="floorOf(wall)" @change="A.moveToFloor(sel, $event.target.value)"><option v-for="f in floors" :key="f.id" :value="f.id">{{ f.label }}</option></select></template>
      <label>Kind</label>
      <select :value="wall.kind" @change="A.setWall(sel.i, { kind: $event.target.value }, 'changed a wall\'s kind')">
        <option value="ext">Outside: thick (auto: lowers when it's in the way)</option>
        <option value="int">Inside: thinner (auto: cut low)</option>
      </select>
      <label>Length</label><input type="number" step="0.05" min="0.1" :value="len.toFixed(2)" @change="setLength">
      <label title="How thick it is (m): empty is the usual, 20 cm outside, 12 inside">Thick</label>
      <input type="number" step="0.01" min="0.03" :value="wall.t ?? ''" :placeholder="`usual: ${wallThickness({ kind: wall.kind })} m`" @change="A.setWall(sel.i, { t: $event.target.value === '' ? undefined : Math.max(0.03, num($event) || 0.12) }, 'a wall: how thick')">
      <label title="How high it goes: as its floor (up to the floor above), up to a floor of your choice, or its own height">Height</label>
      <select :value="wallHow(wall)" @change="A.setWallHeight(sel.i, $event.target.value, wallHeight(state.scene, wall))">
        <option value="auto">Auto: {{ floorAboveLabel(wall) }}</option>
        <option v-for="f in above(wall)" :key="f.id" :value="f.id">Up to {{ f.label }}</option>
        <option value="own">Its own height</option>
      </select>
      <label />
      <input type="number" step="0.05" min="0.3" :value="r2(wallHeight(state.scene, wall))" :disabled="wallHow(wall) !== 'own'" title="m, from its floor" @change="A.setWallHeight(sel.i, 'own', num($event) || 2.6)">
      <label title="How it's shown: full height, lowered when it's between the camera and what you look at, or always cut">Show</label>
      <select :value="wall.show || 'auto'" @change="A.setWallShow(sel.i, { show: $event.target.value })"><option v-for="x in SHOWS" :key="x.id" :value="x.id">{{ x.label }}</option></select>
      <label title="Where it's cut when it's lowered (m from its floor): empty is the usual">Cut at</label>
      <input type="number" step="0.05" min="0" :value="wall.cutH ?? ''" :placeholder="`usual: ${usualCut(wall)} m`" @change="setCut(sel.i, $event)">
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
    <p class="hint pad">The same for:
      <button class="link" @click="A.setWallShow('int', { show: wall.show || 'auto', cutH: wall.cutH })">the inside walls</button> ·
      <button class="link" @click="A.setWallShow('ext', { show: wall.show || 'auto', cutH: wall.cutH })">the outside walls</button> ·
      <button class="link" @click="A.setWallShow('all', { show: wall.show || 'auto', cutH: wall.cutH })">every wall</button> (on this floor)</p>
    <p class="hint pad">Drag an end (a green, b red) to move it: the walls that meet it there move too. Outside walls go round
      clockwise (the outside on the left of a → b): <button class="link" @click="A.flipWall(sel.i)"><Icon name="arrow-right-left" /> flip it</button> if it folds the wrong way.</p>
    <h2>Doors and windows</h2>
    <div v-for="(o, j) in wall.openings || []" :key="j" class="opening" :class="{ on: sel.opening === j, bad: bad(o) }" @click="pickOpening(j)">
      <div class="line">
        <select :value="o.type" @change="A.setOpening(sel.i, j, { type: $event.target.value, sill: $event.target.value === 'window' ? 0.9 : undefined })">
          <option value="door">Door</option>
          <option value="window">Window</option>
          <option value="arch">Arch</option>
        </select>
        <small>{{ (o.to - o.from).toFixed(2) }} m wide</small>
        <button class="x" title="Take it out" @click.stop="A.removeOpening(sel.i, j)"><Icon name="x" /></button>
      </div>
      <div class="line nums">
        <label>from</label><input type="number" step="0.05" :value="o.from" @change="A.setOpening(sel.i, j, { from: num($event) })">
        <label>to</label><input type="number" step="0.05" :value="o.to" @change="A.setOpening(sel.i, j, { to: num($event) })">
        <template v-if="o.type === 'window'"><label>sill</label><input type="number" step="0.05" :value="o.sill ?? 0.9" @change="A.setOpening(sel.i, j, { sill: num($event) })"></template>
        <template v-if="o.type === 'arch'"><label title="How high its round top is, at its middle">top</label><input type="number" step="0.05" :value="o.top ?? 2.25" @change="A.setOpening(sel.i, j, { top: num($event) })"></template>
      </div>
      <!-- :door-open: a door: its style, hinge, swing, how far open, by itself; :app-window: a window: its style, frame, shutters -->
      <div v-if="o.type === 'door' && sel.opening === j" class="line more" @click.stop>
        <select :value="o.style || ''" title="What it is (none: just a gap, a door of your own goes in it)" @change="A.setOpening(sel.i, j, { style: $event.target.value || undefined })">
          <option value="">— just a gap</option><option value="single">Single</option><option value="double">Double</option><option value="sliding">Sliding</option><option value="garage">Garage</option>
        </select>
        <template v-if="o.style">
          <button class="mini" title="Hinged at the other end (sliding: slides the other way)" @click="A.setOpening(sel.i, j, { hinge: o.hinge === 'b' ? undefined : 'b' })"><Icon name="arrow-right-left" /> hinge</button>
          <button class="mini" title="Opens to the other side of the wall" @click="A.setOpening(sel.i, j, { swing: o.swing === 'right' ? undefined : 'right' })"><Icon name="move-vertical" /> side</button>
        </template>
      </div>
      <div v-if="o.type === 'door' && o.style && sel.opening === j" class="line more" @click.stop>
        <label title="How far open it is when the scene starts">open</label><input type="range" min="0" max="1" step="0.05" :value="o.open ?? 0" @change="A.setOpening(sel.i, j, { open: Number($event.target.value) || undefined })">
        <label class="chk" title="It opens by itself while someone's by it (world.door(name) opens it too)"><input type="checkbox" :checked="!!o.auto" @change="A.setOpening(sel.i, j, { auto: $event.target.checked || undefined })">by itself</label>
        <input type="color" :value="o.color || '#B98A5E'" title="Its colour" @change="A.setOpening(sel.i, j, { color: $event.target.value.toUpperCase() })">
      </div>
      <div v-if="o.type === 'window' && sel.opening === j" class="line more" @click.stop>
        <select :value="o.style || 'plain'" @change="A.setOpening(sel.i, j, { style: $event.target.value === 'plain' ? undefined : $event.target.value, sill: $event.target.value === 'french' ? undefined : o.sill })">
          <option value="plain">Plain</option><option value="french">French (to the floor)</option><option value="round">Round</option>
        </select>
        <input type="color" :value="o.frame || '#FFFFFF'" title="Its frame" @change="A.setOpening(sel.i, j, { frame: $event.target.value.toUpperCase() })">
        <label class="chk" title="Shutters outside, that open and close"><input type="checkbox" :checked="!!o.shutters" @change="A.setOpening(sel.i, j, { shutters: $event.target.checked || undefined })">shutters</label>
        <input v-if="o.shutters" type="color" :value="typeof o.shutters === 'string' ? o.shutters : '#4F7A5A'" title="Their colour" @change="A.setOpening(sel.i, j, { shutters: $event.target.value.toUpperCase() })">
      </div>
      <div v-if="o.type === 'window' && o.shutters && sel.opening === j" class="line more" @click.stop>
        <label title="The shutters: 0 shut … 1 open">open</label><input type="range" min="0" max="1" step="0.05" :value="o.open ?? 1" @change="A.setOpening(sel.i, j, { open: Number($event.target.value) === 1 ? undefined : Number($event.target.value) })">
      </div>
      <div v-if="(o.style || o.shutters) && sel.opening === j" class="line more" @click.stop>
        <label title="To open it from a script or the app: world.door(name)">name</label><input type="text" :value="o.name || ''" :placeholder="`wall${sel.i}.${j}`" @change="A.setOpening(sel.i, j, { name: $event.target.value.trim().replace(/[^\w-]/g, '') || undefined })">
      </div>
    </div>
    <p class="hint pad">Metres along the wall from a. <Label :text="(wall.openings || []).some(bad) ? `:warning: One goes past the wall's ends.` : ''" /></p>
    <div class="actions">
      <button class="btn" title="In the middle of the wall (or: ＋ at the top, then click on a wall)" @click="A.addOpening(sel.i, 'door')"><Icon name="plus" /> <Icon name="door-open" /> Door</button>
      <button class="btn" title="In the middle of the wall (or: ＋ at the top, then click on a wall)" @click="A.addOpening(sel.i, 'window')"><Icon name="plus" /> <Icon name="app-window" /> Window</button>
      <button class="btn" title="An opening with a round top, no door (or: at the top, then click on a wall)" @click="A.addOpening(sel.i, 'arch')"><Icon name="plus" /> <Icon name="frame" /> Arch</button>
      <button class="btn" title="Two walls, meeting in its middle (to move that corner)" @click="A.splitWall(sel.i)"><Icon name="scissors" /> Split</button>
      <button class="btn danger" title="Del" @click="A.removeWall(sel.i)"><Icon name="trash" /></button>
    </div>
  </template>

  <!-- a roof -->
  <template v-else-if="roof">
    <h2><Icon name="house" /> Roof {{ sel.i + 1 }} <small class="kind">{{ roof.auto ? "over the top floor" : roof.points ? `${roof.points.length} corners` : `${roof.rect[2]} × ${roof.rect[3]} m` }}</small></h2>
    <div class="grid">
      <template v-if="floors.length > 1 && !roof.auto"><label>Floor</label><select :value="floorOf(roof)" @change="A.moveToFloor(sel, $event.target.value)"><option v-for="f in floors" :key="f.id" :value="f.id">{{ f.label }}</option></select></template>
      <label>Style</label>
      <select :value="roof.style || (roof.auto ? 'hip' : 'gable')" @change="A.setRoof(sel.i, { style: $event.target.value }, 'the roof style')">
        <option value="gable">Gable: two slopes</option>
        <option value="hip">Hip: slopes all round</option>
        <option value="shed">Shed: one slope</option>
        <option value="flat">Flat</option>
      </select>
      <template v-if="roof.rect && !roof.points && !roof.auto && roof.style !== 'flat' && roof.style !== 'shed'">
        <label>Ridge</label>
        <select :value="roof.ridge || ''" @change="A.setRoof(sel.i, { ridge: $event.target.value || undefined }, 'the roof ridge')">
          <option value="">along the longer side</option>
          <option value="x">along x</option>
          <option value="z">along z</option>
        </select>
        <label>Height</label><input type="number" step="0.05" min="0.1" :value="roof.h ?? Math.round(Math.min(roof.rect[2], roof.rect[3]) * 33) / 100" title="how high its ridge is above the walls" @change="A.setRoof(sel.i, { h: num($event) })">
      </template>
      <template v-else-if="roof.style !== 'flat'">
        <label title="How steep its slopes are">Pitch °</label><input type="number" step="1" min="1" max="79" :value="roof.pitch ?? 30" @change="A.setRoof(sel.i, { pitch: num($event) })">
      </template>
      <template v-if="roof.style === 'shed'">
        <label title="The way it goes up: 0 towards +z, 90 towards +x">Up to °</label><input type="number" step="15" :value="roof.dir ?? 0" @change="A.setRoof(sel.i, { dir: num($event) })">
      </template>
      <label>Overhang</label><input type="number" step="0.05" min="0" :value="roof.over ?? 0.3" title="how far past the walls" @change="A.setRoof(sel.i, { over: num($event) })">
      <label>Made of</label><MaterialPick :value="roof.material || ''" none="— a colour" :tint="roof.color || ''" @pick="setRoofMaterial" />
      <label>{{ roof.material ? "Tint" : "Colour" }}</label><input type="color" :value="roof.color || '#A9483B'" @change="A.setRoof(sel.i, { color: $event.target.value.toUpperCase() })">
    </div>
    <template v-if="roof.rect && !roof.points && !roof.auto">
      <h2>Where · how big</h2>
      <div class="grid xyz">
        <label>x</label><input type="number" step="0.05" :value="roof.rect[0]" @change="setRoofRect(0, $event)">
        <label>z</label><input type="number" step="0.05" :value="roof.rect[1]" @change="setRoofRect(1, $event)">
        <label>wide</label><input type="number" step="0.05" min="0.3" :value="roof.rect[2]" @change="setRoofRect(2, $event)">
        <label>deep</label><input type="number" step="0.05" min="0.3" :value="roof.rect[3]" @change="setRoofRect(3, $event)">
      </div>
    </template>
    <h2>On it</h2>
    <div v-for="[kind, icon, label] in ON_ROOF" :key="kind">
      <div v-for="(o, j) in roof[kind] || []" :key="kind + j" class="opening">
        <div class="line nums">
          <span><Icon :name="icon" /></span>
          <label>x</label><input type="number" step="0.1" :value="o.at[0]" @change="A.setOnRoof(sel.i, kind, j, { at: [num($event), o.at[1]] })">
          <label>z</label><input type="number" step="0.1" :value="o.at[1]" @change="A.setOnRoof(sel.i, kind, j, { at: [o.at[0], num($event)] })">
          <button class="x" title="Take it away" @click="A.removeOnRoof(sel.i, kind, j)"><Icon name="x" /></button>
        </div>
      </div>
    </div>
    <div class="actions">
      <button v-for="[kind, icon, label] in ON_ROOF" :key="kind" class="btn" :title="`In the middle of the roof: move it with its numbers`" @click="A.addOnRoof(sel.i, kind, roofMiddle)"><Icon name="plus" /> {{ icon }} {{ label }}</button>
    </div>
    <p class="hint pad">{{ roof.auto ? "It follows the top floor's outside walls (hip and gable: where they meet at right angles; else flat)." : "It sits on the outside walls' tops." }} Untick <b>Roofs</b> at the top to look in from above.</p>
    <div class="actions"><button class="btn danger" title="Del" @click="A.removeRoof(sel.i)"><Icon name="trash" /> Delete the roof</button></div>
  </template>

  <!-- stairs -->
  <template v-else-if="stairs">
    <h2><Icon name="stairs" /> Stairs {{ sel.i + 1 }} <small class="kind">{{ stairsSteps(state.scene, stairs) }} steps · {{ r2(stairsRise(state.scene, stairs)) }} m up</small></h2>
    <div class="grid xyz">
      <label>x</label><input type="number" step="0.05" :value="stairs.at[0]" @change="A.setStairs(sel.i, { at: [num($event) ?? stairs.at[0], stairs.at[1]] })">
      <label>z</label><input type="number" step="0.05" :value="stairs.at[1]" @change="A.setStairs(sel.i, { at: [stairs.at[0], num($event) ?? stairs.at[1]] })">
      <label>turn °</label><input type="number" step="15" :value="Math.round((stairs.turn || 0) * D)" @change="A.setStairs(sel.i, { turn: (num($event) || 0) / D || undefined })">
      <label>steps</label><input type="number" step="1" min="1" :value="stairsSteps(state.scene, stairs)" :placeholder="`auto: ${stairsSteps(state.scene, { ...stairs, steps: undefined })}`" title="empty: about 18 cm a step" @change="A.setStairs(sel.i, { steps: $event.target.value === '' ? undefined : Math.max(1, Math.round(num($event) || 1)) })">
      <label>wide</label><input type="number" step="0.05" min="0.3" :value="stairs.width || 0.9" @change="A.setStairs(sel.i, { width: num($event) })">
      <label>long</label><input type="number" step="0.05" min="0.3" :value="stairs.length || 3" @change="A.setStairs(sel.i, { length: num($event) })">
      <label>up</label><input type="number" step="0.05" min="0.1" :value="r2(stairsRise(state.scene, stairs))" :disabled="stairsHow(stairs) !== 'own'" title="how high they go (m)" @change="A.setStairs(sel.i, { rise: num($event) })">
    </div>
    <div class="grid">
      <label title="Straight; L: a landing and a turn; U: a landing and back beside it; spiral: round a pole (x, z: its middle)">Shape</label>
      <select :value="stairs.shape || 'straight'" @change="A.setStairs(sel.i, { shape: $event.target.value === 'straight' ? undefined : $event.target.value }, 'the stairs: their shape')">
        <option value="straight">▮ Straight</option><option value="L">⌐ L, with a landing</option><option value="U">∩ U, with a landing</option><option value="spiral">Spiral</option>
      </select>
      <template v-if="stairs.shape && stairs.shape !== 'straight'">
        <label>Turning</label><select :value="stairs.side || 'right'" @change="A.setStairs(sel.i, { side: $event.target.value === 'right' ? undefined : 'left' })"><option value="right">to the right</option><option value="left">to the left</option></select>
      </template>
      <template v-if="stairs.shape === 'L' || stairs.shape === 'U'">
        <label title="The run after the landing">Then</label><input type="number" step="0.05" min="0.3" :value="stairs.length2 ?? stairs.length ?? 2" @change="A.setStairs(sel.i, { length2: num($event) })">
      </template>
      <template v-if="stairs.shape === 'U'">
        <label title="Between the two runs">Gap</label><input type="number" step="0.05" min="0" :value="stairs.gap ?? 0.1" @change="A.setStairs(sel.i, { gap: num($event) })">
      </template>
      <template v-if="stairs.shape === 'spiral'">
        <label title="How far round it goes (degrees)">Round</label><input type="number" step="15" min="90" :value="stairs.angle ?? 300" @change="A.setStairs(sel.i, { angle: num($event) })">
      </template>
      <label>Railings</label><select :value="stairs.railing || 'both'" @change="A.setStairs(sel.i, { railing: $event.target.value === 'both' ? undefined : $event.target.value })"><option value="both">both sides</option><option value="outside">the outside</option><option value="none">none</option></select>
      <label title="Walking points up their middle, joined to the floors at the foot and the top (off: the paths you drew)">Walking</label>
      <input type="checkbox" class="check" :checked="stairs.walk !== false" @change="A.setStairs(sel.i, { walk: $event.target.checked ? undefined : false })">
    </div>
    <div class="grid">
      <label title="Up to a floor: they follow it if it moves">Up to</label>
      <select :value="stairsHow(stairs)" @change="A.setStairs(sel.i, $event.target.value === 'own' ? { rise: r2(stairsRise(state.scene, stairs)), to: undefined } : $event.target.value === 'auto' ? { rise: undefined, to: undefined } : { to: $event.target.value, rise: undefined })">
        <option value="auto">Auto: {{ floorAboveLabel(stairs) }}</option>
        <option v-for="f in above(stairs)" :key="f.id" :value="f.id">{{ f.label }}</option>
        <option value="own">Their own height</option>
      </select>
    </div>
    <div class="grid">
      <template v-if="floors.length > 1"><label>Floor</label><select :value="floorOf(stairs)" @change="A.moveToFloor(sel, $event.target.value)"><option v-for="f in floors" :key="f.id" :value="f.id">{{ f.label }}</option></select></template>
      <label>Made of</label><MaterialPick :value="stairs.material || ''" none="— a colour" :tint="stairs.color || ''" @pick="setStairsMaterial" />
      <label>{{ stairs.material ? "Tint" : "Colour" }}</label><input type="color" :value="stairs.color || '#C9A27A'" @change="A.setStairs(sel.i, { color: $event.target.value.toUpperCase() })">
    </div>
    <p class="hint pad">x, z: the foot of the first step; they go up away from it. Drag the arrows to move them, <kbd>R</kbd> to turn them.
      Each step {{ Math.round((stairsRise(state.scene, stairs) / stairsSteps(state.scene, stairs)) * 100) }} cm high, {{ Math.round(((stairs.length || 3) / stairsSteps(state.scene, stairs)) * 100) }} cm deep.</p>
    <div class="actions"><button class="btn danger" title="Del" @click="A.removeStairs(sel.i)"><Icon name="trash" /> Delete the stairs</button></div>
  </template>

  <!-- a room -->
  <template v-else-if="fence">
    <h2><Icon :name="FENCE_KINDS[fence.kind || 'railing'].icon" /> {{ FENCE_KINDS[fence.kind || 'railing'].label }} {{ sel.i + 1 }} <small class="kind">{{ fenceLength.toFixed(1) }} m · {{ fence.points.length }} points</small></h2>
    <div class="grid">
      <template v-if="floors.length > 1"><label>Floor</label><select :value="floorOf(fence)" @change="A.moveToFloor(sel, $event.target.value)"><option v-for="f in floors" :key="f.id" :value="f.id">{{ f.label }}</option></select></template>
      <label>Kind</label><select :value="fence.kind || 'railing'" @change="A.setFence(sel.i, { kind: $event.target.value })"><option v-for="(k, id) in FENCE_KINDS" :key="id" :value="id">{{ k.emoji }} {{ k.label }}</option></select>
      <label>High</label><input type="number" step="0.05" min="0.2" :value="fence.height ?? FENCE_KINDS[fence.kind || 'railing'].height" @change="A.setFence(sel.i, { height: num($event) })">
      <label>Colour</label><input type="color" :value="fence.color || FENCE_KINDS[fence.kind || 'railing'].color" @change="A.setFence(sel.i, { color: $event.target.value.toUpperCase() })">
    </div>
    <h2>Gates <small class="kind">they open like doors: world.door(name)</small></h2>
    <div v-for="(g, j) in fence.gates || []" :key="j" class="opening">
      <div class="line nums">
        <label>at</label><input type="number" step="0.1" min="0" :value="g.at" @change="A.setGate(sel.i, j, { at: num($event) })">
        <label>wide</label><input type="number" step="0.1" min="0.3" :value="g.width ?? 1" @change="A.setGate(sel.i, j, { width: num($event) })">
        <button class="x" title="Take it out" @click="A.removeGate(sel.i, j)"><Icon name="x" /></button>
      </div>
      <div class="line more">
        <input type="text" :value="g.name || ''" :placeholder="`fence${sel.i}.${j}`" title="Its name (world.door(name))" @change="A.setGate(sel.i, j, { name: $event.target.value.trim().replace(/[^\w-]/g, '') || undefined })">
        <label class="chk"><input type="checkbox" :checked="!!g.auto" @change="A.setGate(sel.i, j, { auto: $event.target.checked })">by itself</label>
        <button class="mini" title="Opens the other way" @click="A.setGate(sel.i, j, { swing: g.swing === 'right' ? undefined : 'right' })"><Icon name="move-vertical" /> side</button>
      </div>
    </div>
    <div class="actions">
      <button class="btn" :title="sel.k !== undefined ? 'At the point picked' : 'In the middle of it'" @click="A.addGate(sel.i, sel.k !== undefined ? fenceAlong(sel.k) : fenceLength / 2)"><Icon name="plus" /> A gate</button>
      <button class="btn" @click="A.addFencePoint(sel.i)"><Icon name="plus" /> A point at the end</button>
      <button v-if="sel.k !== undefined" class="btn danger" @click="A.removeFencePoint(sel.i, sel.k)"><Icon name="x" /> This point</button>
      <button class="btn danger" title="Del" @click="A.removeFence(sel.i)"><Icon name="trash" /> Delete it</button>
    </div>
  </template>
  <template v-else-if="road">
    <h2><Icon :name="roadKind(road).icon" /> Road {{ sel.i + 1 }} <small class="kind">{{ roadKind(road).label.toLowerCase() }} · {{ roadLength.toFixed(1) }} m · {{ road.points.length }} points</small></h2>
    <div class="grid">
      <template v-if="floors.length > 1"><label>Floor</label><select :value="floorOf(road)" @change="A.moveToFloor(sel, $event.target.value)"><option v-for="f in floors" :key="f.id" :value="f.id">{{ f.label }}</option></select></template>
      <label>Kind</label>
      <select :value="road.kind || 'walkway'" @change="A.setRoad(sel.i, { kind: $event.target.value }, 'a road: what it is')"><option v-for="(k, id) in ROAD_KINDS" :key="id" :value="id">{{ k.emoji }} {{ k.label }}</option></select>
      <label title="How wide it is everywhere (its points' own widths go)">Wide</label>
      <input type="number" step="0.1" min="0.3" :value="road.widths ? '' : roadWidthAt(road, 0)" :placeholder="road.widths ? 'its points say' : ''" @change="A.setRoadWidth(sel.i, null, num($event))">
      <template v-if="sel.k !== undefined">
        <label :title="`How wide it is at point ${sel.k + 1}: it goes from one width to the next bit by bit`">At point {{ sel.k + 1 }}</label>
        <input type="number" step="0.1" min="0.3" :value="roadWidthAt(road, sel.k)" @change="A.setRoadWidth(sel.i, sel.k, num($event))">
        <label title="How high the road is at this point (m): it slopes from one point to the next. Empty: on the ground (an island's hills) or its floor">Height</label>
        <input type="number" step="0.05" :value="road.points[sel.k][2] ?? ''" placeholder="on the ground" @change="A.moveRoadPoint(sel.i, sel.k, { x: road.points[sel.k][0], z: road.points[sel.k][1], y: $event.target.value === '' ? null : num($event) })">
      </template>
    </div>
    <h2>Lanes <small class="kind">{{ road.lanes ? "its own" : `the usual for a ${roadKind(road).label.toLowerCase()}` }}</small></h2>
    <div v-for="(l, j) in lanesNow" :key="j" class="lane">
      <input type="number" step="0.1" min="-1" max="1" :value="l.at ?? 0" title="Where across it: -1 its left edge, 0 the middle, 1 its right edge (going the way its points go)" @change="setLane(j, { at: Math.max(-1, Math.min(1, num($event) ?? 0)) })">
      <label class="kerb" title="On the kerb: a sidewalk, just past its edge"><input type="checkbox" :checked="!!l.kerb" @change="setLane(j, { kerb: $event.target.checked })">kerb</label>
      <button v-for="u in LANE_USES" :key="u" class="use" :class="{ on: (l.use || ['walk', 'run', 'cycle']).includes(u) }" :title="u" @click="toggleUse(j, u)">{{ USE_ICON[u] }}</button>
      <select :value="l.way || ''" title="Which way: both, or one way (a car's lane)" @change="setLane(j, { way: $event.target.value || undefined })"><option value="">both</option><option value="on">on</option><option value="back">back</option></select>
      <button class="x" title="Take it away" :disabled="lanesNow.length < 2" @click="dropLane(j)"><Icon name="x" /></button>
    </div>
    <div class="actions"><button class="btn" @click="addLane"><Icon name="plus" /> A lane</button><button v-if="road.lanes" class="btn" @click="A.setRoadLanes(sel.i, null)"><Icon name="rotate-ccw" /> The usual lanes</button></div>
    <h2>Crossings <small class="kind">{{ road.crossings ? "its own" : crossingsNow.length ? "one at each end" : "none: no sidewalks either side" }}</small></h2>
    <div class="grid">
      <template v-for="(d, j) in crossingsNow" :key="j">
        <label><Icon name="footprints" /> at {{ d }} m</label>
        <button class="x" title="No crossing here" @click="A.setRoadCrossings(sel.i, crossingsNow.filter((_, q) => q !== j))"><Icon name="x" /> Take it away</button>
      </template>
      <label><Icon name="plus" /> One at</label><input type="number" step="0.5" min="0" :placeholder="`m along it (0 … ${lengthOf(road).toFixed(1)})`" @change="addCrossing">
    </div>
    <div v-if="road.crossings" class="actions"><button class="btn" @click="A.setRoadCrossings(sel.i, null)"><Icon name="rotate-ccw" /> One at each end</button></div>
    <div class="grid">
      <label title="The whole scene: which side cars keep to (a world says its own)">Cars keep</label>
      <select :value="state.scene.driveOn || 'right'" @change="A.setDriveOn($event.target.value)"><option value="right">to the right</option><option value="left">to the left</option></select>
    </div>
    <p class="hint pad">Drag the arrows to move it all; click a point's dot (green: where it starts) to move that one (up and down too:
      a road climbs and goes down, sloping from point to point), or to make it wider there: a walkway can widen into a small road.
      Its ends join the walking points near them.<span v-if="roadSlope"> Steepest: {{ roadSlope }} %.</span></p>
    <div class="actions">
      <button class="btn" @click="A.addRoadPoint(sel.i)"><Icon name="plus" /> A point at the end</button>
      <button v-if="sel.k !== undefined && sel.k < road.points.length - 1" class="btn" @click="A.addRoadPoint(sel.i, sel.k)"><Icon name="plus" /> One after this</button>
      <button v-if="sel.k !== undefined" class="btn danger" @click="A.removeRoadPoint(sel.i, sel.k)"><Icon name="x" /> This point</button>
      <button class="btn danger" title="Del" @click="A.removeRoad(sel.i)"><Icon name="trash" /> Delete the road</button>
    </div>
  </template>
  <template v-else-if="slab">
    <h2><Icon name="square-dashed" /> Floor {{ sel.i + 1 }} <small class="kind">no room: a landing, a terrace</small></h2>
    <div class="grid">
      <template v-if="floors.length > 1"><label>Floor</label><select :value="floorOf(slab)" @change="A.moveToFloor(sel, $event.target.value)"><option v-for="f in floors" :key="f.id" :value="f.id">{{ f.label }}</option></select></template>
      <label>Colour</label><input type="color" :value="slab.color || state.scene.wallStyle?.slab || '#D2C6B6'" @change="A.setSlab(sel.i, { color: $event.target.value.toUpperCase() })">
    </div>
    <h2>Where · how big</h2>
    <div class="grid xyz">
      <label>x</label><input type="number" step="0.05" :value="slab.rect[0]" @change="setSlabRect(0, $event)">
      <label>z</label><input type="number" step="0.05" :value="slab.rect[1]" @change="setSlabRect(1, $event)">
      <label>wide</label><input type="number" step="0.05" min="0.2" :value="slab.rect[2]" @change="setSlabRect(2, $event)">
      <label>deep</label><input type="number" step="0.05" min="0.2" :value="slab.rect[3]" @change="setSlabRect(3, $event)">
    </div>
    <p class="hint pad">x, z: its corner nearest the plan's 0, 0 (wide along x, deep along z). Drag the arrows to move it.</p>
    <div class="actions"><button class="btn danger" title="Del" @click="A.removeSlab(sel.i)"><Icon name="trash" /> Delete this floor</button></div>
  </template>
  <template v-else-if="room">
    <h2><Icon name="box" /> {{ room.label || sel.id }} <small class="kind">a room</small></h2>
    <div class="grid">
      <template v-if="floors.length > 1"><label>Floor</label><select :value="floorOf(room)" @change="A.moveToFloor(sel, $event.target.value)"><option v-for="f in floors" :key="f.id" :value="f.id">{{ f.label }}</option></select></template>
      <label>Id</label><input type="text" :value="sel.id" title="the app finds the room by it (to-dos, shopping lists…)" @change="A.renameRoom(sel.id, $event.target.value.trim())">
      <label>Name</label><input type="text" :value="room.label" @change="A.setRoom(sel.id, { label: $event.target.value })">
      <label>Floor</label><MaterialPick :value="room.material || ''" none="— a colour (planks)" :tint="room.floor || ''" @pick="setFloorMaterial" />
      <label>{{ room.material ? "Tint" : "Colour" }}</label><input type="color" :value="room.floor || '#D8B48A'" @change="A.setRoom(sel.id, { floor: $event.target.value.toUpperCase() })">
      <template v-if="!room.material"><label>Pattern</label><select :value="patternOf(room)" @change="A.setRoom(sel.id, { pattern: $event.target.value === 'planks' ? undefined : $event.target.value, tiles: undefined }, `${sel.id}: its floor's pattern`)"><option v-for="[id, label] in PATTERNS" :key="id" :value="id">{{ label }}</option></select></template>
    </div>
    <h2>Its walls <small class="kind">the sides that look into it</small></h2>
    <div class="grid">
      <label>Made of</label><MaterialPick :value="room.wall?.material || ''" none="— paint" :tint="room.wall?.color || ''" @pick="setRoomWallMaterial" />
      <label>{{ room.wall?.material ? "Tint" : "Colour" }}</label>
      <span class="row2"><input type="color" :value="room.wall?.color || state.scene.wallStyle?.color || '#F3EEE6'" @change="setRoomWall({ color: $event.target.value.toUpperCase() })"><button v-if="room.wall" class="link" @click="A.setRoom(sel.id, { wall: undefined })"><Icon name="rotate-ccw" /> as the others</button></span>
      <label title="A strip along the bottom of its walls (not across a door)">Skirting</label>
      <span class="row2"><input type="checkbox" class="check" :checked="!!room.skirting" @change="A.setRoom(sel.id, { skirting: $event.target.checked })"><input v-if="room.skirting" type="color" :value="typeof room.skirting === 'string' ? room.skirting : '#F4F1EA'" @change="A.setRoom(sel.id, { skirting: $event.target.value.toUpperCase() })"></span>
      <label title="Over it, at the top of its walls: seen with the walls up (the view's header)">Ceiling</label>
      <span class="row2"><input type="checkbox" class="check" :checked="!!room.ceiling" @change="A.setRoom(sel.id, { ceiling: $event.target.checked })"><input v-if="room.ceiling" type="color" :value="typeof room.ceiling === 'string' ? room.ceiling : '#F7F5F0'" @change="A.setRoom(sel.id, { ceiling: $event.target.value.toUpperCase() })"></span>
    </div>
    <template v-if="room.points">
      <h2>Its outline <small class="kind">{{ room.points.length }} corners · {{ polygonArea(room.points).toFixed(1) }} m²</small></h2>
      <p class="hint pad">Drag the arrows to move it; click a corner's dot to move that corner (it lines up with the other rooms').</p>
    </template>
    <template v-else>
    <h2>Where · how big</h2>
    <div class="grid xyz">
      <label>x</label><input type="number" step="0.05" :value="room.rect[0]" @change="setRect(0, $event)">
      <label>z</label><input type="number" step="0.05" :value="room.rect[1]" @change="setRect(1, $event)">
      <label>wide</label><input type="number" step="0.05" min="0.2" :value="room.rect[2]" @change="setRect(2, $event)">
      <label>deep</label><input type="number" step="0.05" min="0.2" :value="room.rect[3]" @change="setRect(3, $event)">
    </div>
    <p class="hint pad">x, z: its corner nearest the plan's 0, 0 (wide along x, deep along z). Drag the arrows to move it, a handle on an
      edge to stretch it (it lines up with the other rooms').</p>
    </template>
    <div class="actions">
      <button class="btn" title="Inside walls along its sides, where there are none" @click="A.wallsRoundRoom(sel.id)"><Icon name="brick-wall" /> Walls round it</button>
      <button class="btn danger" title="Del" @click="A.removeRoom(sel.id)"><Icon name="trash" /> Delete the room</button>
    </div>
  </template>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 4px 8px; align-items: center; padding: 0 12px; }
.grid.xyz { grid-template-columns: 34px 1fr 38px 1fr; }
.grid.ends { grid-template-columns: 40px 1fr 1fr; }
.grid.ends b { font-size: 11px; color: var(--ink-2); text-align: center; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.a { color: var(--good) !important; }
.b { color: var(--red) !important; }
.check { justify-self: start; }
.pad { padding: 0 12px; margin: 6px 0; }
.link { border: 0; background: none; color: var(--accent); font-weight: 700; padding: 0; cursor: pointer; }
.opening { margin: 4px 12px; padding: 6px; border-radius: 4px; border: 1px solid var(--line); cursor: pointer; display: grid; gap: 5px; }
.opening .line { display: flex; gap: 6px; align-items: center; }
.opening .line select { width: auto; }
.opening .line small { color: var(--ink-2); margin-left: auto; }
.opening .nums input { min-width: 0; flex: 1; }
.opening.on { border-color: var(--accent); background: var(--accent-soft); }
.opening.bad { border-color: var(--red); }
.opening label { font-size: 11px; color: var(--ink-2); }
.opening .x { border: 0; background: none; color: var(--ink-2); cursor: pointer; }
.actions { display: flex; gap: 8px; padding: 14px 12px 0; flex-wrap: wrap; }
.row2 { display: flex; align-items: center; gap: 6px; }
.opening .more { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding-top: 2px; }
.opening .more .mini { font-size: 11px; padding: 1px 6px; }
.opening .more .chk { display: flex; align-items: center; gap: 3px; font-size: 12px; }
.opening .more input[type=range] { flex: 1; min-width: 60px; }
.opening .more input[type=text] { flex: 1; }
/* :road: a road's lanes: where across, on the kerb, who uses it, which way */
.lane { display: flex; align-items: center; gap: 2px; padding: 2px 4px 2px 8px; font-size: 12px; }
.lane input[type=number] { flex: none; width: 46px; padding: 2px 3px; }
.lane .kerb { display: flex; align-items: center; gap: 1px; font-size: 10px; flex: none; }
.lane .use { flex: none; padding: 0 1px; border: 1px solid transparent; border-radius: 4px; background: none; opacity: 0.3; cursor: pointer; font-size: 13px; }
.lane .use.on { opacity: 1; border-color: var(--line-2); background: var(--panel-2); }
.lane select { flex: none; width: 52px; padding: 1px; font-size: 11px; }
.lane .x { flex: none; padding: 0 4px; }
</style>
