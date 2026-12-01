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
import ArchScope from "./ArchScope.vue";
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
// ── the controls' choices (Seg, Swatches: shared components) ──
const floorOpts = computed(() => floors.value.map((f) => ({ id: f.id, label: f.label, icon: f.ground ? "layers" : "layers-2" })));
const WALL_KINDS = [{ id: "ext", icon: "brick-wall", label: "Outside", tip: "Outside: thick (auto: lowers when it's in the way)" }, { id: "int", icon: "panel-left", label: "Inside", tip: "Inside: thinner (auto: cut low)" }];
const SHOW_OPTS = [{ id: "auto", icon: "wand-sparkles", tip: "Auto: outside walls lower, inside ones are cut" }, { id: "full", icon: "arrow-up-to-line", tip: "Full: always full height" }, { id: "cutaway", icon: "square-dashed", tip: "Cutaway: lowers when it's in the way" }, { id: "cut", icon: "scissors", tip: "Cut: always cut, like a plan" }];
const heightOpts = (x, what) => [{ id: "auto", icon: "wand-sparkles", label: "Auto", tip: `Auto: ${floorAboveLabel(x)}` }, ...above(x).map((f) => ({ id: f.id, icon: "arrow-up-to-line", label: f.label, tip: `Up to ${f.label}` })), { id: "own", icon: "ruler", label: "Own", tip: `${what} own height` }];
const OPEN_TYPES = [{ id: "door", icon: "door-open", label: "Door" }, { id: "window", icon: "app-window", label: "Window" }, { id: "arch", icon: "frame", label: "Arch" }];
const DOOR_STYLES = [{ id: "", icon: "square-dashed", tip: "Just a gap (a door of your own goes in it)" }, { id: "single", icon: "door-closed", tip: "Single" }, { id: "double", icon: "columns-2", tip: "Double" }, { id: "sliding", icon: "move-horizontal", tip: "Sliding" }, { id: "garage", icon: "warehouse", tip: "Garage" }];
const WINDOW_STYLES = [{ id: "plain", icon: "app-window", label: "Plain" }, { id: "french", icon: "door-open", label: "French", tip: "French: to the floor" }, { id: "round", icon: "circle", label: "Round" }];
const ROOF_STYLES = [{ id: "gable", icon: "triangle", label: "Gable", tip: "Gable: two slopes" }, { id: "hip", icon: "pyramid", label: "Hip", tip: "Hip: slopes all round" }, { id: "shed", icon: "triangle-right", label: "Shed", tip: "Shed: one slope" }, { id: "flat", icon: "minus", label: "Flat" }];
const RIDGES = [{ id: "", label: "Long side", tip: "Along the longer side" }, { id: "x", label: "Along x" }, { id: "z", label: "Along z" }];
const STAIR_SHAPES = [{ id: "straight", icon: "move-up", label: "Straight" }, { id: "L", icon: "corner-up-right", label: "L", tip: "L: a landing and a turn" }, { id: "U", icon: "undo-2", label: "U", tip: "U: a landing and back beside it" }, { id: "spiral", icon: "rotate-cw", label: "Spiral", tip: "Spiral: round a pole (x, z: its middle)" }];
const SIDES = [{ id: "left", icon: "corner-up-left", label: "Left" }, { id: "right", icon: "corner-up-right", label: "Right" }];
const RAILINGS = [{ id: "both", label: "Both" }, { id: "outside", label: "Outside" }, { id: "none", label: "None" }];
const FENCE_OPTS = Object.entries(FENCE_KINDS).map(([id, k]) => ({ id, icon: k.icon, label: k.label }));
const ROAD_OPTS = Object.entries(ROAD_KINDS).map(([id, k]) => ({ id, icon: k.icon, label: k.label }));
const PATTERN_OPTS = [{ id: "planks", icon: "rows-3", tip: "Planks" }, { id: "herringbone", icon: "chevrons-right", tip: "Herringbone" }, { id: "tiles", icon: "grid-3x3", tip: "Small tiles" }, { id: "bigTiles", icon: "grid-2x2", tip: "Big tiles" }, { id: "carpet", icon: "square", tip: "Carpet" }];
const DRIVE = [{ id: "right", icon: "arrow-right", label: "Right" }, { id: "left", icon: "arrow-left", label: "Left" }];
const P = {
  paint: ["#F3EEE6", "#FFFFFF", "#E9DCC6", "#D7E3E8", "#E8D5D5", "#C9D6C3", "#B9B4AA"],
  roof: ["#A9483B", "#7A3B2E", "#5A5E66", "#3E4148", "#8B6B4A", "#B7A78C"],
  wood: ["#D8B48A", "#C08A5B", "#8C5E3C", "#E6CFA8", "#A9A39A", "#F0EAE0"],
  stone: ["#D2C6B6", "#B8B1A6", "#9A948A", "#E3DCD0", "#C9A27A"],
  door: ["#B98A5E", "#8C5E3C", "#F2EFE8", "#3E4148", "#5B7A99", "#A9483B"],
  frame: ["#FFFFFF", "#F2EFE8", "#3E4148", "#8C5E3C", "#5B7A99"],
  shutter: ["#4F7A5A", "#5B7A99", "#A9483B", "#F2EFE8", "#3E4148"],
  fence: ["#5C5F66", "#2E3136", "#F2EFE8", "#4E7D3E", "#C9B79C", "#8A6A4A"],
  white: ["#F7F5F0", "#FFFFFF", "#F4F1EA", "#E9E4DA", "#D9D2C5"],
};
// an opening's sides along the wall, as a range (from → to, metres from a)
const setOpeningRange = (j, [from, to]) => A.setOpening(sel.value.i, j, { from, to });
</script>

<template>
  <!-- ── a wall ── -->
  <template v-if="wall">
    <h2><Icon name="brick-wall" /> Wall {{ sel.i + 1 }} <small class="kind">{{ wall.kind === "ext" ? "outside" : "inside" }} · {{ len.toFixed(2) }} m</small></h2>
    <ArchScope :sel="sel" />
    <div class="ctl">
      <div class="r"><span class="l" title="Off: it isn't drawn, but its shadows stay (the sun's and the lamps'), and clicks go through it">Seen</span><Toggle :value="wall.invisible !== true" :label="wall.invisible ? 'Hidden, its shadow stays' : 'Drawn'" tip="Off: not drawn, its shadow stays (the sun's and the lamps'); pick it again in the outliner" @change="(v) => A.setWall(sel.i, { invisible: v ? undefined : true }, v ? 'a wall: seen again' : 'a wall: hidden, its shadow kept')" /></div>
      <div v-if="floors.length > 1" class="r"><span class="l">Floor</span><Seg :value="floorOf(wall)" :options="floorOpts" label="Floor" @change="(id) => A.moveToFloor(sel, id)" /></div>
      <div class="r"><span class="l">Kind</span><Seg :value="wall.kind" :options="WALL_KINDS" label="Kind" @change="(k) => A.setWall(sel.i, { kind: k }, 'changed a wall\'s kind')" /></div>
      <div class="r"><span class="l" title="How long (b moves along it)">Length</span><Fader :value="Number(len.toFixed(2))" :min="0.3" :max="Math.max(12, Math.ceil(len * 1.5))" :step="0.05" unit="m" label="Length" @change="(v) => setLength({ target: { value: v } })" /></div>
      <div class="r"><span class="l" title="How thick (usual: 20 cm outside, 12 inside)">Thick</span><Fader look="slot" :value="wall.t ?? wallThickness({ kind: wall.kind })" :min="0.05" :max="0.5" :step="0.01" unit="m" label="Thickness" @change="(v) => A.setWall(sel.i, { t: v }, 'a wall: how thick')" /><button v-if="wall.t" class="mini" title="The usual thickness" @click="A.setWall(sel.i, { t: undefined }, 'a wall: the usual thickness')"><Icon name="rotate-ccw" :size="12" /></button></div>
      <div class="r col"><span class="l">Height</span><Seg :value="wallHow(wall)" :options="heightOpts(wall, 'Its')" label="Height" @change="(v) => A.setWallHeight(sel.i, v, wallHeight(state.scene, wall))" /></div>
      <div v-if="wallHow(wall) === 'own'" class="r"><span class="l" /><Fader :value="r2(wallHeight(state.scene, wall))" :min="0.3" :max="8" :step="0.05" unit="m" label="Height" @change="(v) => A.setWallHeight(sel.i, 'own', v)" /></div>
      <div class="r"><span class="l" title="How it's shown: auto, full, lowered when it's in the way, always cut">Show</span><Seg compact :value="wall.show || 'auto'" :options="SHOW_OPTS" label="Show" @change="(v) => A.setWallShow(sel.i, { show: v })" /></div>
      <div class="r"><span class="l" title="Where it's cut when it's lowered (m from its floor)">Cut at</span><Fader :value="wall.cutH ?? usualCut(wall)" :min="0" :max="3" :step="0.05" unit="m" label="Cut at" @change="(v) => A.setWallShow(sel.i, { cutH: v })" /><button v-if="wall.cutH !== undefined" class="mini" title="The usual" @click="A.setWallShow(sel.i, { cutH: undefined })"><Icon name="rotate-ccw" :size="12" /></button></div>
      <div class="r"><span class="l">Same for</span><span class="keys">
        <button class="mini" title="The inside walls on this floor: shown and cut like this one" @click="A.setWallShow('int', { show: wall.show || 'auto', cutH: wall.cutH })">Inside</button>
        <button class="mini" title="The outside walls on this floor" @click="A.setWallShow('ext', { show: wall.show || 'auto', cutH: wall.cutH })">Outside</button>
        <button class="mini" title="Every wall on this floor" @click="A.setWallShow('all', { show: wall.show || 'auto', cutH: wall.cutH })">All</button></span></div>
      <div class="r"><span class="l" title="All the walls (their tops stay dark, like a cut)">All walls</span><MaterialPick :value="state.scene.wallStyle?.material || ''" none="— plain" @pick="setWallMaterial" /></div>
    </div>
    <h2>Ends <small class="kind">a: green · b: red</small></h2>
    <div class="grid ends">
      <span /><b>x</b><b>z</b>
      <label class="a">a</label>
      <input type="number" step="0.05" :value="wall.a[0]" @change="setEnd('a', 0, $event)">
      <input type="number" step="0.05" :value="wall.a[1]" @change="setEnd('a', 1, $event)">
      <label class="b">b</label>
      <input type="number" step="0.05" :value="wall.b[0]" @change="setEnd('b', 0, $event)">
      <input type="number" step="0.05" :value="wall.b[1]" @change="setEnd('b', 1, $event)">
    </div>
    <div class="keys pad"><button class="mini" title="Outside walls go round clockwise: flip it if it folds the wrong way" @click="A.flipWall(sel.i)"><Icon name="arrow-right-left" :size="12" /> Flip a, b</button><button class="mini" title="Two walls, meeting in its middle (to move that corner)" @click="A.splitWall(sel.i)"><Icon name="scissors" :size="12" /> Split</button></div>

    <h2>Doors and windows <small class="kind">{{ (wall.openings || []).length }}</small></h2>
    <div v-for="(o, j) in wall.openings || []" :key="j" class="card" :class="{ on: sel.opening === j, bad: bad(o) }" @click="pickOpening(j)">
      <div class="r"><Seg :value="o.type" :options="OPEN_TYPES" label="What it is" @change="(t) => A.setOpening(sel.i, j, { type: t, sill: t === 'window' ? 0.9 : undefined })" /><button class="x" title="Take it out" aria-label="Take it out" @click.stop="A.removeOpening(sel.i, j)"><Icon name="x" :size="13" /></button></div>
      <Range :from="o.from" :to="o.to" :min="0" :max="Number(len.toFixed(2))" :step="0.05" unit="m" :color="{ door: '#FFD23F', window: '#5ED4E8', arch: '#B98CFF' }[o.type]" :label="`${(o.to - o.from).toFixed(2)} m wide`" :names="['its start', 'its end']" @change="(v) => setOpeningRange(j, v)" />
      <div v-if="o.type === 'window' && o.style !== 'french'" class="r"><span class="l">Sill</span><Fader :value="o.sill ?? 0.9" :min="0" :max="2" :step="0.05" unit="m" label="Sill" @change="(v) => A.setOpening(sel.i, j, { sill: v })" /></div>
      <div v-if="o.type === 'arch'" class="r"><span class="l" title="How high its round top is, at its middle">Top</span><Fader :value="o.top ?? 2.25" :min="1" :max="4" :step="0.05" unit="m" label="Top" @change="(v) => A.setOpening(sel.i, j, { top: v })" /></div>
      <template v-if="sel.opening === j">
        <!-- a door: its style, which way it opens, how far, by itself, its colour -->
        <template v-if="o.type === 'door'">
          <div class="r" @click.stop><span class="l">Style</span><Seg compact :value="o.style || ''" :options="DOOR_STYLES" label="Door style" @change="(v) => A.setOpening(sel.i, j, { style: v || undefined })" /></div>
          <div v-if="o.style" class="r door" @click.stop>
            <RingKnob :size="58" :value="o.open ?? 0" :min="0" :max="1" :step="0.05" color="#FFD23F" label="open" @change="(v) => A.setOpening(sel.i, j, { open: v || undefined })" />
            <div class="stack">
              <span class="keys"><button class="mini" :class="{ on: o.hinge === 'b' }" :aria-pressed="o.hinge === 'b'" title="Hinged at the other end (sliding: slides the other way)" @click="A.setOpening(sel.i, j, { hinge: o.hinge === 'b' ? undefined : 'b' })"><Icon name="arrow-right-left" :size="12" /> Hinge</button>
                <button class="mini" :class="{ on: o.swing === 'right' }" :aria-pressed="o.swing === 'right'" title="Opens to the other side of the wall" @click="A.setOpening(sel.i, j, { swing: o.swing === 'right' ? undefined : 'right' })"><Icon name="move-vertical" :size="12" /> Side</button></span>
              <Toggle :value="!!o.auto" label="Opens by itself" tip="It opens while someone's by it (world.door(name) opens it too)" @change="(v) => A.setOpening(sel.i, j, { auto: v || undefined })" />
              <Swatches :value="o.color || '#B98A5E'" :palette="P.door" label="Door colour" @change="(c) => A.setOpening(sel.i, j, { color: c })" />
            </div>
          </div>
        </template>
        <!-- a window: its style, its frame, shutters -->
        <template v-if="o.type === 'window'">
          <div class="r" @click.stop><span class="l">Style</span><Seg :value="o.style || 'plain'" :options="WINDOW_STYLES" label="Window style" @change="(v) => A.setOpening(sel.i, j, { style: v === 'plain' ? undefined : v, sill: v === 'french' ? undefined : o.sill })" /></div>
          <div class="r" @click.stop><span class="l">Frame</span><Swatches :value="o.frame || '#FFFFFF'" :palette="P.frame" label="Frame colour" @change="(c) => A.setOpening(sel.i, j, { frame: c })" /></div>
          <div class="r" @click.stop><span class="l">Shutters</span><Toggle :value="!!o.shutters" tip="Shutters outside, that open and close" @change="(v) => A.setOpening(sel.i, j, { shutters: v || undefined })" /></div>
          <div v-if="o.shutters" class="r door" @click.stop>
            <RingKnob :size="58" :value="o.open ?? 1" :min="0" :max="1" :step="0.05" color="#4F7A5A" label="open" @change="(v) => A.setOpening(sel.i, j, { open: v === 1 ? undefined : v })" />
            <Swatches :value="typeof o.shutters === 'string' ? o.shutters : '#4F7A5A'" :palette="P.shutter" label="Shutters' colour" @change="(c) => A.setOpening(sel.i, j, { shutters: c })" />
          </div>
        </template>
        <div v-if="o.style || o.shutters" class="r" @click.stop><span class="l" title="To open it from a script or the app: world.door(name)">Name</span><input type="text" :value="o.name || ''" :placeholder="`wall${sel.i}.${j}`" @change="A.setOpening(sel.i, j, { name: $event.target.value.trim().replace(/[^\w-]/g, '') || undefined })"></div>
      </template>
    </div>
    <p v-if="(wall.openings || []).some(bad)" class="hint pad"><Icon name="warning" /> One goes past the wall's ends.</p>
    <div class="keys pad">
      <button class="btn small" title="In the middle of the wall (or: ＋ at the top, then click on a wall)" @click="A.addOpening(sel.i, 'door')"><Icon name="plus" /> <Icon name="door-open" /> Door</button>
      <button class="btn small" title="In the middle of the wall" @click="A.addOpening(sel.i, 'window')"><Icon name="plus" /> <Icon name="app-window" /> Window</button>
      <button class="btn small" title="An opening with a round top, no door" @click="A.addOpening(sel.i, 'arch')"><Icon name="plus" /> <Icon name="frame" /> Arch</button>
      <span class="sp" /><button class="btn small danger" title="Delete the wall (Del)" aria-label="Delete the wall" @click="A.removeWall(sel.i)"><Icon name="trash" /></button>
    </div>
  </template>

  <!-- ── a roof ── -->
  <template v-else-if="roof">
    <h2><Icon name="house" /> Roof {{ sel.i + 1 }} <small class="kind">{{ roof.auto ? "over the top floor" : roof.points ? `${roof.points.length} corners` : `${roof.rect[2]} × ${roof.rect[3]} m` }}</small></h2>
    <ArchScope :sel="sel" />
    <div class="ctl">
      <div class="r"><span class="l" title="Off: it isn't drawn, but its shadows stay (the sun's and the lamps'), and clicks go through it">Seen</span><Toggle :value="roof.invisible !== true" :label="roof.invisible ? 'Hidden, its shadow stays' : 'Drawn'" tip="Off: not drawn, its shadow stays (the sun's and the lamps'); pick it again in the outliner" @change="(v) => A.setRoof(sel.i, { invisible: v ? undefined : true }, v ? 'a roof: seen again' : 'a roof: hidden, its shadow kept')" /></div>
      <div v-if="floors.length > 1 && !roof.auto" class="r"><span class="l">Floor</span><Seg :value="floorOf(roof)" :options="floorOpts" label="Floor" @change="(id) => A.moveToFloor(sel, id)" /></div>
      <div class="r col"><span class="l">Style</span><Seg :value="roof.style || (roof.auto ? 'hip' : 'gable')" :options="ROOF_STYLES" label="Roof style" @change="(v) => A.setRoof(sel.i, { style: v }, 'the roof style')" /></div>
      <div v-if="roof.rect && !roof.points && !roof.auto && roof.style !== 'flat' && roof.style !== 'shed'" class="r"><span class="l">Ridge</span><Seg :value="roof.ridge || ''" :options="RIDGES" label="Ridge" @change="(v) => A.setRoof(sel.i, { ridge: v || undefined }, 'the roof ridge')" /></div>
      <div class="knobs">
        <RingKnob v-if="roof.style !== 'flat' && !(roof.rect && !roof.points && !roof.auto && roof.style !== 'shed')" :value="roof.pitch ?? 30" :min="1" :max="79" :step="1" color="#FF7A45" label="pitch °" @change="(v) => A.setRoof(sel.i, { pitch: v }, 'the roof: how steep')" />
        <div v-if="roof.style === 'shed'" class="kn"><Knob :value="roof.dir ?? 0" :step="15" label="up to" @change="(v) => A.setRoof(sel.i, { dir: v }, 'the roof: the way it goes up')" /><span class="sub">goes up to</span></div>
      </div>
      <div v-if="roof.rect && !roof.points && !roof.auto && roof.style !== 'flat' && roof.style !== 'shed'" class="r"><span class="l" title="How high its ridge is above the walls">Height</span><Fader :value="roof.h ?? Math.round(Math.min(roof.rect[2], roof.rect[3]) * 33) / 100" :min="0.1" :max="6" :step="0.05" unit="m" label="Height" @change="(v) => A.setRoof(sel.i, { h: v }, 'the roof: how high')" /></div>
      <div class="r"><span class="l" title="How far past the walls">Overhang</span><Fader look="slot" :value="roof.over ?? 0.3" :min="0" :max="1.5" :step="0.05" unit="m" color="#FF7A45" label="Overhang" @change="(v) => A.setRoof(sel.i, { over: v }, 'the roof: its overhang')" /></div>
      <div class="r"><span class="l">Made of</span><MaterialPick :value="roof.material || ''" none="— a colour" :tint="roof.color || ''" @pick="setRoofMaterial" /></div>
      <div class="r"><span class="l">{{ roof.material ? "Tint" : "Colour" }}</span><Swatches :value="roof.color || '#A9483B'" :palette="P.roof" label="Roof colour" @change="(c) => A.setRoof(sel.i, { color: c })" /></div>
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
    <div v-for="[kind, icon] in ON_ROOF" :key="kind">
      <div v-for="(o, j) in roof[kind] || []" :key="kind + j" class="card">
        <div class="r nums">
          <Icon :name="icon" :size="14" />
          <label>x</label><input type="number" step="0.1" :value="o.at[0]" @change="A.setOnRoof(sel.i, kind, j, { at: [num($event), o.at[1]] })">
          <label>z</label><input type="number" step="0.1" :value="o.at[1]" @change="A.setOnRoof(sel.i, kind, j, { at: [o.at[0], num($event)] })">
          <button class="x" title="Take it away" aria-label="Take it away" @click="A.removeOnRoof(sel.i, kind, j)"><Icon name="x" :size="13" /></button>
        </div>
      </div>
    </div>
    <div class="keys pad">
      <button v-for="[kind, icon, label] in ON_ROOF" :key="kind" class="btn small" :title="`${label}, in the middle of the roof`" @click="A.addOnRoof(sel.i, kind, roofMiddle)"><Icon name="plus" /> <Icon :name="icon" /> {{ label }}</button>
      <span class="sp" /><button class="btn small danger" title="Delete the roof (Del)" aria-label="Delete the roof" @click="A.removeRoof(sel.i)"><Icon name="trash" /></button>
    </div>
  </template>

  <!-- ── stairs ── -->
  <template v-else-if="stairs">
    <h2><Icon name="stairs" /> Stairs {{ sel.i + 1 }} <small class="kind">{{ stairsSteps(state.scene, stairs) }} steps · {{ r2(stairsRise(state.scene, stairs)) }} m up</small></h2>
    <ArchScope :sel="sel" />
    <div class="ctl">
      <div v-if="floors.length > 1" class="r"><span class="l">Floor</span><Seg :value="floorOf(stairs)" :options="floorOpts" label="Floor" @change="(id) => A.moveToFloor(sel, id)" /></div>
      <div class="r col"><span class="l">Shape</span><Seg :value="stairs.shape || 'straight'" :options="STAIR_SHAPES" label="Shape" @change="(v) => A.setStairs(sel.i, { shape: v === 'straight' ? undefined : v }, 'the stairs: their shape')" /></div>
      <div v-if="stairs.shape && stairs.shape !== 'straight'" class="r"><span class="l">Turning</span><Seg :value="stairs.side || 'right'" :options="SIDES" label="Turning" @change="(v) => A.setStairs(sel.i, { side: v === 'right' ? undefined : 'left' })" /></div>
      <div class="knobs">
        <div class="kn"><Encoder :value="stairsSteps(state.scene, stairs)" :min="2" :max="60" color="#FF7A45" label="steps" @change="(v) => A.setStairs(sel.i, { steps: v }, 'the stairs: how many steps')" /><button v-if="stairs.steps" class="mini" title="As many as make about 18 cm a step" @click="A.setStairs(sel.i, { steps: undefined })">auto</button></div>
        <div class="kn"><Knob :value="Math.round((stairs.turn || 0) * D)" :step="15" label="turn" @change="(v) => A.setStairs(sel.i, { turn: v / D || undefined }, 'the stairs: which way')" /></div>
        <RingKnob v-if="stairs.shape === 'spiral'" :value="stairs.angle ?? 300" :min="90" :max="720" :step="15" color="#FF7A45" label="round °" @change="(v) => A.setStairs(sel.i, { angle: v })" />
      </div>
      <div class="r"><span class="l">Wide</span><Fader :value="stairs.width || 0.9" :min="0.5" :max="3" :step="0.05" unit="m" label="Wide" @change="(v) => A.setStairs(sel.i, { width: v })" /></div>
      <div v-if="stairs.shape !== 'spiral'" class="r"><span class="l">Long</span><Fader :value="stairs.length || 3" :min="0.5" :max="8" :step="0.05" unit="m" label="Long" @change="(v) => A.setStairs(sel.i, { length: v })" /></div>
      <div v-if="stairs.shape === 'L' || stairs.shape === 'U'" class="r"><span class="l" title="The run after the landing">Then</span><Fader :value="stairs.length2 ?? stairs.length ?? 2" :min="0.5" :max="8" :step="0.05" unit="m" label="Then" @change="(v) => A.setStairs(sel.i, { length2: v })" /></div>
      <div v-if="stairs.shape === 'U'" class="r"><span class="l" title="Between the two runs">Gap</span><Fader look="slot" :value="stairs.gap ?? 0.1" :min="0" :max="1" :step="0.05" unit="m" label="Gap" @change="(v) => A.setStairs(sel.i, { gap: v })" /></div>
      <div class="r col"><span class="l" title="Up to a floor: they follow it if it moves">Up to</span><Seg :value="stairsHow(stairs)" :options="heightOpts(stairs, 'Their')" label="Up to" @change="(v) => A.setStairs(sel.i, v === 'own' ? { rise: r2(stairsRise(state.scene, stairs)), to: undefined } : v === 'auto' ? { rise: undefined, to: undefined } : { to: v, rise: undefined })" /></div>
      <div v-if="stairsHow(stairs) === 'own'" class="r"><span class="l" /><Fader :value="r2(stairsRise(state.scene, stairs))" :min="0.2" :max="8" :step="0.05" unit="m" label="How high" @change="(v) => A.setStairs(sel.i, { rise: v })" /></div>
      <div class="r"><span class="l">Railings</span><Seg :value="stairs.railing || 'both'" :options="RAILINGS" label="Railings" @change="(v) => A.setStairs(sel.i, { railing: v === 'both' ? undefined : v })" /></div>
      <div class="r"><span class="l" /><Toggle :value="stairs.walk !== false" label="People walk up them" tip="Walking points up their middle, joined to the floors at the foot and the top" @change="(v) => A.setStairs(sel.i, { walk: v ? undefined : false })" /></div>
      <div class="r"><span class="l">Made of</span><MaterialPick :value="stairs.material || ''" none="— a colour" :tint="stairs.color || ''" @pick="setStairsMaterial" /></div>
      <div class="r"><span class="l">{{ stairs.material ? "Tint" : "Colour" }}</span><Swatches :value="stairs.color || '#C9A27A'" :palette="P.wood" label="Stairs colour" @change="(c) => A.setStairs(sel.i, { color: c })" /></div>
    </div>
    <h2>Their foot</h2>
    <div class="grid xyz">
      <label>x</label><input type="number" step="0.05" :value="stairs.at[0]" @change="A.setStairs(sel.i, { at: [num($event) ?? stairs.at[0], stairs.at[1]] })">
      <label>z</label><input type="number" step="0.05" :value="stairs.at[1]" @change="A.setStairs(sel.i, { at: [stairs.at[0], num($event) ?? stairs.at[1]] })">
    </div>
    <div class="keys pad"><span class="sp" /><button class="btn small danger" title="Delete the stairs (Del)" aria-label="Delete the stairs" @click="A.removeStairs(sel.i)"><Icon name="trash" /></button></div>
  </template>

  <!-- ── a fence ── -->
  <template v-else-if="fence">
    <h2><Icon :name="FENCE_KINDS[fence.kind || 'railing'].icon" /> {{ FENCE_KINDS[fence.kind || 'railing'].label }} {{ sel.i + 1 }} <small class="kind">{{ fenceLength.toFixed(1) }} m · {{ fence.points.length }} points</small></h2>
    <ArchScope :sel="sel" />
    <div class="ctl">
      <div v-if="floors.length > 1" class="r"><span class="l">Floor</span><Seg :value="floorOf(fence)" :options="floorOpts" label="Floor" @change="(id) => A.moveToFloor(sel, id)" /></div>
      <div class="r col"><span class="l">Kind</span><Seg :value="fence.kind || 'railing'" :options="FENCE_OPTS" label="Kind" @change="(v) => A.setFence(sel.i, { kind: v })" /></div>
      <div class="r"><span class="l">High</span><Fader :value="fence.height ?? FENCE_KINDS[fence.kind || 'railing'].height" :min="0.2" :max="3" :step="0.05" unit="m" label="High" @change="(v) => A.setFence(sel.i, { height: v })" /></div>
      <div class="r"><span class="l">Colour</span><Swatches :value="fence.color || FENCE_KINDS[fence.kind || 'railing'].color" :palette="P.fence" label="Fence colour" @change="(c) => A.setFence(sel.i, { color: c })" /></div>
    </div>
    <h2>Gates <small class="kind">they open like doors: world.door(name)</small></h2>
    <div v-for="(g, j) in fence.gates || []" :key="j" class="card">
      <div class="r"><span class="l">Where</span><Fader :value="g.at" :min="0" :max="Number(fenceLength.toFixed(1))" :step="0.1" unit="m" label="Where along it" @change="(v) => A.setGate(sel.i, j, { at: v })" /><button class="x" title="Take it out" aria-label="Take it out" @click="A.removeGate(sel.i, j)"><Icon name="x" :size="13" /></button></div>
      <div class="r"><span class="l">Wide</span><Fader look="slot" :value="g.width ?? 1" :min="0.3" :max="4" :step="0.1" unit="m" color="#FFD23F" label="Wide" @change="(v) => A.setGate(sel.i, j, { width: v })" /></div>
      <div class="r"><Toggle :value="!!g.auto" label="By itself" @change="(v) => A.setGate(sel.i, j, { auto: v })" /><button class="mini" :class="{ on: g.swing === 'right' }" :aria-pressed="g.swing === 'right'" title="Opens the other way" @click="A.setGate(sel.i, j, { swing: g.swing === 'right' ? undefined : 'right' })"><Icon name="move-vertical" :size="12" /> Side</button><input type="text" :value="g.name || ''" :placeholder="`fence${sel.i}.${j}`" title="Its name (world.door(name))" @change="A.setGate(sel.i, j, { name: $event.target.value.trim().replace(/[^\w-]/g, '') || undefined })"></div>
    </div>
    <div class="keys pad">
      <button class="btn small" :title="sel.k !== undefined ? 'At the point picked' : 'In the middle of it'" @click="A.addGate(sel.i, sel.k !== undefined ? fenceAlong(sel.k) : fenceLength / 2)"><Icon name="plus" /> Gate</button>
      <button class="btn small" @click="A.addFencePoint(sel.i)"><Icon name="plus" /> Point at the end</button>
      <button v-if="sel.k !== undefined" class="btn small danger" @click="A.removeFencePoint(sel.i, sel.k)"><Icon name="x" /> This point</button>
      <span class="sp" /><button class="btn small danger" title="Delete it (Del)" aria-label="Delete it" @click="A.removeFence(sel.i)"><Icon name="trash" /></button>
    </div>
  </template>

  <!-- ── a road ── -->
  <template v-else-if="road">
    <h2><Icon :name="roadKind(road).icon" /> Road {{ sel.i + 1 }} <small class="kind">{{ roadKind(road).label.toLowerCase() }} · {{ roadLength.toFixed(1) }} m · {{ road.points.length }} points</small></h2>
    <ArchScope :sel="sel" />
    <div class="ctl">
      <div v-if="floors.length > 1" class="r"><span class="l">Floor</span><Seg :value="floorOf(road)" :options="floorOpts" label="Floor" @change="(id) => A.moveToFloor(sel, id)" /></div>
      <div class="r col"><span class="l">Kind</span><Seg :value="road.kind || 'walkway'" :options="ROAD_OPTS" label="Kind" @change="(v) => A.setRoad(sel.i, { kind: v }, 'a road: what it is')" /></div>
      <div class="r"><span class="l" title="How wide it is everywhere (its points' own widths go)">Wide</span><Fader :value="roadWidthAt(road, 0)" :min="0.3" :max="12" :step="0.1" unit="m" label="Wide" @change="(v) => A.setRoadWidth(sel.i, null, v)" /></div>
      <template v-if="sel.k !== undefined">
        <div class="r"><span class="l" :title="`How wide it is at point ${sel.k + 1}`">Here wide</span><Fader :value="roadWidthAt(road, sel.k)" :min="0.3" :max="12" :step="0.1" unit="m" color="#FFD23F" label="Wide here" @change="(v) => A.setRoadWidth(sel.i, sel.k, v)" /></div>
        <div class="r"><span class="l" title="How high the road is at this point: it slopes from one point to the next">Here up</span><Fader :value="road.points[sel.k][2] ?? 0" :min="-5" :max="10" :step="0.05" unit="m" color="#B98CFF" label="Height here" @change="(v) => A.moveRoadPoint(sel.i, sel.k, { x: road.points[sel.k][0], z: road.points[sel.k][1], y: v })" /><button v-if="road.points[sel.k][2] != null" class="mini" title="On the ground again" @click="A.moveRoadPoint(sel.i, sel.k, { x: road.points[sel.k][0], z: road.points[sel.k][1], y: null })"><Icon name="rotate-ccw" :size="12" /></button></div>
      </template>
      <div class="r"><span class="l" title="The whole scene: which side cars keep to">Cars keep</span><Seg :value="state.scene.driveOn || 'right'" :options="DRIVE" label="Cars keep" @change="(v) => A.setDriveOn(v)" /></div>
    </div>
    <h2>Lanes <small class="kind">{{ road.lanes ? "its own" : `the usual for a ${roadKind(road).label.toLowerCase()}` }}</small></h2>
    <div v-for="(l, j) in lanesNow" :key="j" class="card">
      <div class="r"><span class="l" title="Where across it: its left edge … the middle … its right edge (going the way its points go)">Across</span><Fader :value="l.at ?? 0" :min="-1" :max="1" :step="0.05" label="Across" @change="(v) => setLane(j, { at: v })" /><button class="x" title="Take it away" aria-label="Take it away" :disabled="lanesNow.length < 2" @click="dropLane(j)"><Icon name="x" :size="13" /></button></div>
      <div class="r">
        <span class="keys"><button v-for="u in LANE_USES" :key="u" class="mini" :class="{ on: (l.use || ['walk', 'run', 'cycle']).includes(u) }" :aria-pressed="(l.use || ['walk', 'run', 'cycle']).includes(u)" :title="u" @click="toggleUse(j, u)"><Icon :name="USE_ICON[u]" :size="13" /></button></span>
        <Seg compact :value="l.way || ''" :options="[{ id: '', icon: 'arrow-left-right', tip: 'Both ways' }, { id: 'on', icon: 'arrow-right', tip: 'One way: on' }, { id: 'back', icon: 'arrow-left', tip: 'One way: back' }]" label="Which way" @change="(v) => setLane(j, { way: v || undefined })" />
        <Toggle :value="!!l.kerb" label="Kerb" tip="On the kerb: a sidewalk, just past its edge" @change="(v) => setLane(j, { kerb: v })" />
      </div>
    </div>
    <div class="keys pad"><button class="btn small" @click="addLane"><Icon name="plus" /> Lane</button><button v-if="road.lanes" class="btn small" @click="A.setRoadLanes(sel.i, null)"><Icon name="rotate-ccw" /> The usual lanes</button></div>
    <h2>Crossings <small class="kind">{{ road.crossings ? "its own" : crossingsNow.length ? "one at each end" : "none" }}</small></h2>
    <div class="ctl">
      <div v-for="(d, j) in crossingsNow" :key="j" class="r"><span class="l"><Icon name="footprints" /> {{ d }} m</span><button class="mini" title="No crossing here" @click="A.setRoadCrossings(sel.i, crossingsNow.filter((_, q) => q !== j))"><Icon name="x" :size="12" /> Take it away</button></div>
      <div class="r"><span class="l"><Icon name="plus" /> One at</span><input type="number" step="0.5" min="0" :placeholder="`m along it (0 … ${lengthOf(road).toFixed(1)})`" @change="addCrossing"></div>
    </div>
    <div class="keys pad">
      <button v-if="road.crossings" class="btn small" @click="A.setRoadCrossings(sel.i, null)"><Icon name="rotate-ccw" /> One at each end</button>
      <button class="btn small" @click="A.addRoadPoint(sel.i)"><Icon name="plus" /> Point at the end</button>
      <button v-if="sel.k !== undefined && sel.k < road.points.length - 1" class="btn small" @click="A.addRoadPoint(sel.i, sel.k)"><Icon name="plus" /> One after this</button>
      <button v-if="sel.k !== undefined" class="btn small danger" @click="A.removeRoadPoint(sel.i, sel.k)"><Icon name="x" /> This point</button>
      <span class="sp" /><button class="btn small danger" title="Delete the road (Del)" aria-label="Delete the road" @click="A.removeRoad(sel.i)"><Icon name="trash" /></button>
    </div>
    <p v-if="roadSlope" class="hint pad">Steepest: {{ roadSlope }} %.</p>
  </template>

  <!-- ── a floor with no room ── -->
  <template v-else-if="slab">
    <h2><Icon name="square-dashed" /> Floor {{ sel.i + 1 }} <small class="kind">no room: a landing, a terrace</small></h2>
    <ArchScope :sel="sel" />
    <div class="ctl">
      <div class="r"><span class="l" title="Off: it isn't drawn, but its shadows stay (the sun's and the lamps'), and clicks go through it">Seen</span><Toggle :value="slab.invisible !== true" :label="slab.invisible ? 'Hidden, its shadow stays' : 'Drawn'" tip="Off: not drawn, its shadow stays (the sun's and the lamps'); pick it again in the outliner" @change="(v) => A.setSlab(sel.i, { invisible: v ? undefined : true }, v ? 'a floor: seen again' : 'a floor: hidden, its shadow kept')" /></div>
      <div v-if="floors.length > 1" class="r"><span class="l">Floor</span><Seg :value="floorOf(slab)" :options="floorOpts" label="Floor" @change="(id) => A.moveToFloor(sel, id)" /></div>
      <div class="r"><span class="l">Wide</span><Fader :value="slab.rect[2]" :min="0.2" :max="20" :step="0.05" unit="m" label="Wide" @change="(v) => setSlabRect(2, { target: { value: v } })" /></div>
      <div class="r"><span class="l">Deep</span><Fader :value="slab.rect[3]" :min="0.2" :max="20" :step="0.05" unit="m" label="Deep" @change="(v) => setSlabRect(3, { target: { value: v } })" /></div>
      <div class="r"><span class="l">Colour</span><Swatches :value="slab.color || state.scene.wallStyle?.slab || '#D2C6B6'" :palette="P.stone" label="Floor colour" @change="(c) => A.setSlab(sel.i, { color: c })" /></div>
    </div>
    <h2>Its corner <small class="kind">nearest the plan's 0, 0</small></h2>
    <div class="grid xyz">
      <label>x</label><input type="number" step="0.05" :value="slab.rect[0]" @change="setSlabRect(0, $event)">
      <label>z</label><input type="number" step="0.05" :value="slab.rect[1]" @change="setSlabRect(1, $event)">
    </div>
    <div class="keys pad"><span class="sp" /><button class="btn small danger" title="Delete this floor (Del)" aria-label="Delete this floor" @click="A.removeSlab(sel.i)"><Icon name="trash" /></button></div>
  </template>

  <!-- ── a room ── -->
  <template v-else-if="room">
    <h2><Icon name="box" /> {{ room.label || sel.id }} <small class="kind">a room</small></h2>
    <ArchScope :sel="sel" />
    <div class="ctl">
      <div v-if="floors.length > 1" class="r"><span class="l">Floor</span><Seg :value="floorOf(room)" :options="floorOpts" label="Floor" @change="(id) => A.moveToFloor(sel, id)" /></div>
      <div class="r"><span class="l">Name</span><input type="text" :value="room.label" @change="A.setRoom(sel.id, { label: $event.target.value })"></div>
      <div class="r"><span class="l" title="The app finds the room by it (to-dos, shopping lists…)">Id</span><input type="text" :value="sel.id" @change="A.renameRoom(sel.id, $event.target.value.trim())"></div>
    </div>
    <h2><Icon name="grid-3x3" /> Its floor</h2>
    <div class="ctl">
      <div class="r"><span class="l">Made of</span><MaterialPick :value="room.material || ''" none="— a colour (planks)" :tint="room.floor || ''" @pick="setFloorMaterial" /></div>
      <div v-if="!room.material" class="r"><span class="l">Pattern</span><Seg compact :value="patternOf(room)" :options="PATTERN_OPTS" label="Pattern" @change="(v) => A.setRoom(sel.id, { pattern: v === 'planks' ? undefined : v, tiles: undefined }, `${sel.id}: its floor's pattern`)" /></div>
      <div class="r"><span class="l">{{ room.material ? "Tint" : "Colour" }}</span><Swatches :value="room.floor || '#D8B48A'" :palette="P.wood" label="Floor colour" @change="(c) => A.setRoom(sel.id, { floor: c })" /></div>
    </div>
    <h2><Icon name="paint-roller" /> Its walls <small class="kind">the sides that look into it</small></h2>
    <div class="ctl">
      <div class="r"><span class="l">Made of</span><MaterialPick :value="room.wall?.material || ''" none="— paint" :tint="room.wall?.color || ''" @pick="setRoomWallMaterial" /></div>
      <div class="r"><span class="l">{{ room.wall?.material ? "Tint" : "Paint" }}</span><Swatches :value="room.wall?.color || state.scene.wallStyle?.color || '#F3EEE6'" :palette="P.paint" label="Wall colour" @change="(c) => setRoomWall({ color: c })" /><button v-if="room.wall" class="mini" title="As the other rooms" @click="A.setRoom(sel.id, { wall: undefined })"><Icon name="rotate-ccw" :size="12" /></button></div>
      <div class="r"><span class="l" /><Toggle :value="!!room.skirting" label="Skirting" tip="A strip along the bottom of its walls (not across a door)" @change="(v) => A.setRoom(sel.id, { skirting: v })" /></div>
      <div v-if="room.skirting" class="r"><span class="l" /><Swatches :value="typeof room.skirting === 'string' ? room.skirting : '#F4F1EA'" :palette="P.white" label="Skirting colour" @change="(c) => A.setRoom(sel.id, { skirting: c })" /></div>
      <div class="r"><span class="l" /><Toggle :value="!!room.ceiling" label="Ceiling" tip="Over it, at the top of its walls: seen with the walls up" @change="(v) => A.setRoom(sel.id, { ceiling: v })" /></div>
      <div v-if="room.ceiling" class="r"><span class="l" /><Swatches :value="typeof room.ceiling === 'string' ? room.ceiling : '#F7F5F0'" :palette="P.white" label="Ceiling colour" @change="(c) => A.setRoom(sel.id, { ceiling: c })" /></div>
    </div>
    <template v-if="!room.points">
      <h2>Where · how big</h2>
      <div class="ctl">
        <div class="r"><span class="l">Wide</span><Fader :value="room.rect[2]" :min="0.5" :max="20" :step="0.05" unit="m" label="Wide" @change="(v) => setRect(2, { target: { value: v } })" /></div>
        <div class="r"><span class="l">Deep</span><Fader :value="room.rect[3]" :min="0.5" :max="20" :step="0.05" unit="m" label="Deep" @change="(v) => setRect(3, { target: { value: v } })" /></div>
      </div>
      <div class="grid xyz">
        <label>x</label><input type="number" step="0.05" :value="room.rect[0]" @change="setRect(0, $event)">
        <label>z</label><input type="number" step="0.05" :value="room.rect[1]" @change="setRect(1, $event)">
      </div>
    </template>
    <p v-else class="hint pad">{{ room.points.length }} corners: click a corner's dot in the view to move it.</p>
    <div class="keys pad">
      <button class="btn small" title="Inside walls along its sides, where there are none" @click="A.wallsRoundRoom(sel.id)"><Icon name="brick-wall" /> Walls round it</button>
      <span class="sp" /><button class="btn small danger" title="Delete the room (Del)" aria-label="Delete the room" @click="A.removeRoom(sel.id)"><Icon name="trash" /></button>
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
.pad { padding: 0 12px; margin: 6px 0; }
/* the controls: a row each, a label on the left */
.ctl { display: grid; gap: 8px; padding: 2px 12px 8px; }
.r { display: flex; align-items: center; gap: 8px; min-width: 0; }
.r > :not(.l):not(.x):not(.mini):not(svg) { flex: 1; min-width: 0; }
.r.col { align-items: flex-start; }
.r.col .l { padding-top: 7px; }
.l { flex: none; width: 62px; font-size: 11px; font-weight: 600; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.keys { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
.keys.pad { margin: 8px 0 4px; }
.sp { flex: 1; }
.mini { display: inline-flex; align-items: center; gap: 4px; flex: none; height: 24px; padding: 0 8px; border: 0; border-radius: 7px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.mini.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.knobs { display: flex; justify-content: space-around; align-items: flex-start; gap: 8px; padding: 2px 0; }
.kn { display: grid; justify-items: center; gap: 4px; }
.sub { font-size: 10.5px; font-weight: 600; color: var(--ink-2); }
.door { align-items: flex-start; }
.door .stack { display: grid; gap: 8px; }
/* a door, a window, a gate, a lane: a card each */
.card { display: grid; gap: 8px; margin: 4px 12px; padding: 8px; border-radius: 10px; background: var(--panel-2); box-shadow: inset 0 0 0 1px var(--line); cursor: pointer; }
.card.on { box-shadow: inset 0 0 0 1.5px var(--active); }
.card.bad { box-shadow: inset 0 0 0 1.5px var(--red); }
.card .nums label { flex: none; font-size: 11px; color: var(--ink-2); }
.card .nums input { flex: 1; min-width: 0; }
.x { flex: none; display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 6px; background: none; color: var(--ink-2); cursor: pointer; }
.x:hover { color: var(--red); }
.btn.small { padding: 3px 9px; font-size: 10.5px; }
</style>
