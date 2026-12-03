<script setup>
// A picked road, in the inspector (the roads plugin's part: the engine's docs/plugins.md): its plan (its line as wide as
// it is, its points: click one to pick it) and across it (its lanes: who uses each, which way); its floor, kind, how
// wide (everywhere, or at the point picked), how high the point picked is; which side cars keep to (the whole scene);
// its lanes and crossings; a point more, this point out, delete it. Every change: one undo step (ed.change).
import { computed } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import { roadLanes, roadCrossings, roadLength, LANE_USES } from "../index.js";
import { kindOf, OPTS } from "./state.js";

const ed = useEditor();
const sel = computed(() => ed.picked.find((p) => p.kind === "road") || null);
const road = computed(() => (ed.version, sel.value ? ed.scene?.roads?.[sel.value.i] : null));
const K = computed(() => kindOf(road.value));
const r2 = (x) => Math.round(x * 100) / 100;
const widthAt = (r, k) => r.widths?.[k] ?? r.width ?? kindOf(r).width;
const length = computed(() => (road.value ? roadLength(road.value) : 0));
const driveOn = computed(() => (ed.version, ed.scene?.driveOn || "right"));
// the steepest stretch between two points (%)
const slope = computed(() => {
  const P = road.value?.points || [];
  let best = 0;
  for (let k = 1; k < P.length; k++) { const run = Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); if (run > 0.05 && P[k][2] != null && P[k - 1][2] != null) best = Math.max(best, Math.abs(P[k][2] - P[k - 1][2]) / run); }
  return best ? Math.round(best * 100) : 0;
});

// edits: one undo step each
const edit = (what, fn) => { const i = sel.value.i; ed.change(what, (s) => fn(s.roads[i], s)); };
const set = (patch, what = "changed a road") => edit(what, (r) => { for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete r[k]; else r[k] = v; } });
/** How wide it is at one point (k), or everywhere (k null: one width, the points' own ones gone). */
function setWidth(k, w) {
  if (!(w > 0)) return;
  edit("a road's width", (r) => {
    if (k == null) { r.width = r2(w); delete r.widths; return; }
    const base = r.width ?? kindOf(r).width;
    r.widths = r.points.map((_, j) => (j === k ? r2(w) : r.widths?.[j] ?? base));
  });
}
/** How high the point picked is (null: on the ground again). */
const setHeight = (k, y) => edit("moved a road's point", (r) => { const [x, z] = r.points[k]; r.points[k] = y == null ? [x, z] : [x, z, r2(y)]; });
/** A point more at its end, 2 m on the way it goes (or, k: a point in the middle of k → k + 1). */
const addPoint = (k = null) => edit("a point on a road", (r) => {
  const P = r.points;
  if (k == null) { const a = P.at(-2), b = P.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; P.push([r2(b[0] + ((b[0] - a[0]) / l) * 2), r2(b[1] + ((b[1] - a[1]) / l) * 2), ...b.slice(2)]); if (r.widths) r.widths.push(r.widths.at(-1)); }
  else { const a = P[k], b = P[k + 1]; P.splice(k + 1, 0, [r2((a[0] + b[0]) / 2), r2((a[1] + b[1]) / 2), ...a.slice(2)]); if (r.widths) r.widths.splice(k + 1, 0, (r.widths[k] + r.widths[k + 1]) / 2); }
});
function removePoint() {
  if (road.value.points.length <= 2) return ed.status("A road has two points at least", false);
  const { i, k } = sel.value;
  ed.select({ kind: "road", i });
  ed.change("took a point off a road", (s) => { const r = s.roads[i]; r.points.splice(k, 1); r.widths?.splice(k, 1); });
}
function remove() { const { i } = sel.value; ed.select(null); ed.change("deleted a road", (s) => { s.roads.splice(i, 1); if (!s.roads.length) delete s.roads; }); }
const setDriveOn = (side) => ed.change(`cars keep to the ${side}`, (s) => { if (side === "left") s.driveOn = "left"; else delete s.driveOn; });

// its lanes (its own, or its kind's usual ones) and where people cross it
const USE_ICON = { walk: "footprints", run: "rabbit", cycle: "bike", drive: "car" };
const PEOPLE = ["walk", "run", "cycle"];
const lanes = computed(() => (road.value ? roadLanes(road.value, driveOn.value) : []));
const crossings = computed(() => (road.value ? roadCrossings(road.value, driveOn.value) : []));
const setLanes = (list) => edit(list ? "a road's lanes" : "a road: the usual lanes", (r) => { if (list) r.lanes = list; else delete r.lanes; });
const setLane = (j, patch) => {
  const list = lanes.value.map((l) => ({ ...l, use: [...(l.use || PEOPLE)] }));
  Object.assign(list[j], patch);
  for (const l of list) { if (!l.way) delete l.way; if (!l.kerb) delete l.kerb; }
  setLanes(list);
};
const toggleUse = (j, u) => { const now = lanes.value[j].use || PEOPLE, next = now.includes(u) ? now.filter((x) => x !== u) : [...now, u]; if (next.length) setLane(j, { use: LANE_USES.filter((x) => next.includes(x)) }); };
const addLane = () => setLanes([...lanes.value.map((l) => ({ ...l })), { at: 0, use: [...PEOPLE] }]);
const dropLane = (j) => { const list = lanes.value.filter((_, q) => q !== j).map((l) => ({ ...l })); if (list.length) setLanes(list); };
const setCrossings = (list) => edit(list ? "a road's crossings" : "a road: a crossing at each end", (r) => { if (list) r.crossings = [...list].map(r2).sort((a, b) => a - b); else delete r.crossings; });
function addCrossing(e) {
  const v = Number(e.target.value);
  e.target.value = "";
  if (!Number.isFinite(v)) return;
  setCrossings([...crossings.value, Math.min(Math.max(0, v), length.value)]);
}
const WAYS = [{ id: "", icon: "arrow-left-right", tip: "Both ways" }, { id: "on", icon: "arrow-right", tip: "One way: on" }, { id: "back", icon: "arrow-left", tip: "One way: back" }];
const DRIVE = [{ id: "right", icon: "arrow-right", label: "Right" }, { id: "left", icon: "arrow-left", label: "Left" }];

// its floor (a file with several)
const floors = computed(() => ed.floors);
const ground = computed(() => floors.value.find((f) => f.ground)?.id ?? floors.value[0]?.id);
const floorOpts = computed(() => floors.value.map((f) => ({ id: f.id, label: f.label })));

// its plan: the line fitted in the box, as wide as it is
const W = 260, H = 110, PAD = 16, TOP = 26;
const fit = computed(() => {
  const P = road.value?.points || [];
  const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const s = Math.min((W - 2 * PAD) / Math.max(0.5, x1 - x0), (H - TOP - PAD) / Math.max(0.5, z1 - z0));
  const ox = (W - (x1 - x0) * s) / 2, oz = TOP + (H - TOP - PAD - (z1 - z0) * s) / 2;
  const at = (p) => [ox + (p[0] - x0) * s, oz + (p[1] - z0) * s];
  at.s = s;
  return at;
});
const line = computed(() => (road.value?.points || []).map((p) => fit.value(p).map((v) => v.toFixed(1)).join(",")).join(" "));
// across it: its lanes, from its left edge to its right (going the way its points go)
const AW = 260, AH = 70;
const across = computed(() => {
  const wid = road.value ? widthAt(road.value, 0) : 1, s = (AW - 60) / (wid + 1.2), x0 = (AW - wid * s) / 2;
  return { wid, s, x0, at: (l) => x0 + ((wid / 2) + ((l.at ?? 0) * wid) / 2 + (l.kerb ? Math.sign(l.at || 1) * 0.6 : 0)) * s };
});
</script>

<template>
  <template v-if="road">
    <h2><Icon :name="K.icon" /> Road {{ sel.i + 1 }} <small class="kind">{{ K.label.toLowerCase() }} · {{ length.toFixed(1) }} m · {{ road.points.length }} points</small></h2>
    <svg class="scope" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`The ${K.label.toLowerCase()} from above`">
      <polyline :points="line" fill="none" stroke="#3A3A3E" :stroke-width="Math.max(2, widthAt(road, 0) * fit.s)" stroke-linejoin="round" stroke-linecap="round" />
      <polyline :points="line" fill="none" stroke="#FF7A45" stroke-width="1" stroke-dasharray="4 3" />
      <circle v-for="(p, k) in road.points" :key="`p${k}`" :cx="fit(p)[0]" :cy="fit(p)[1]" :r="sel.k === k ? 5.5 : 4" :class="['pt', { on: sel.k === k, first: k === 0 }]" @click="ed.select({ kind: 'road', i: sel.i, k })"><title>Point {{ k + 1 }}</title></circle>
      <text :x="10" :y="16" class="t">{{ K.label.toUpperCase() }} · {{ length.toFixed(1) }} M · {{ r2(widthAt(road, 0)) }} M WIDE</text>
    </svg>
    <svg class="scope across" :viewBox="`0 0 ${AW} ${AH}`" role="img" aria-label="Its lanes, across it">
      <rect :x="across.x0" :y="AH - 24" :width="across.wid * across.s" height="8" fill="#3A3A3E" stroke="#FF7A45" stroke-width="1.2" />
      <g v-for="(l, j) in lanes" :key="`l${j}`">
        <line :x1="across.at(l)" :y1="AH - 24" :x2="across.at(l)" :y2="22" :stroke="(l.use || []).includes('drive') ? '#FFD23F' : '#2BE38B'" stroke-width="1.6" />
        <path v-if="l.way" :transform="`translate(${across.at(l)} 16) rotate(${l.way === 'on' ? -90 : 90})`" d="M-3 -3 L3 0 L-3 3" fill="none" stroke="#ECECEE" stroke-width="1.2" />
      </g>
      <text :x="AW / 2" :y="AH - 4" class="t mid">ACROSS · {{ lanes.length }} LANE{{ lanes.length === 1 ? "" : "S" }}</text>
    </svg>
    <div class="ctl">
      <div v-if="floors.length > 1" class="r"><span class="l">Floor</span><Seg :value="road.level ?? ground" :options="floorOpts" label="Floor" @change="(id) => ed.moveToFloor(sel, id)" /></div>
      <div class="r col"><span class="l">Kind</span><Seg :value="road.kind || 'walkway'" :options="OPTS" label="Kind" @change="(v) => set({ kind: v }, 'a road: what it is')" /></div>
      <div class="r"><span class="l" title="How wide it is everywhere (its points' own widths go)">Wide</span><Fader :value="widthAt(road, 0)" :min="0.3" :max="12" :step="0.1" unit="m" label="Wide" @change="(v) => setWidth(null, v)" /></div>
      <template v-if="sel.k !== undefined && road.points[sel.k]">
        <div class="r"><span class="l" :title="`How wide it is at point ${sel.k + 1}`">Here wide</span><Fader :value="widthAt(road, sel.k)" :min="0.3" :max="12" :step="0.1" unit="m" color="#FFD23F" label="Wide here" @change="(v) => setWidth(sel.k, v)" /></div>
        <div class="r"><span class="l" title="How high the road is at this point: it slopes from one point to the next">Here up</span><Fader :value="road.points[sel.k][2] ?? 0" :min="-5" :max="10" :step="0.05" unit="m" color="#B98CFF" label="Height here" @change="(v) => setHeight(sel.k, v)" /><button v-if="road.points[sel.k][2] != null" class="mini" title="On the ground again" @click="setHeight(sel.k, null)"><Icon name="rotate-ccw" :size="12" /></button></div>
      </template>
      <div class="r"><span class="l" title="The whole scene: which side cars keep to">Cars keep</span><Seg :value="driveOn" :options="DRIVE" label="Cars keep" @change="setDriveOn" /></div>
    </div>
    <h2>Lanes <small class="kind">{{ road.lanes ? "its own" : `the usual for a ${K.label.toLowerCase()}` }}</small></h2>
    <div v-for="(l, j) in lanes" :key="j" class="card">
      <div class="r"><span class="l" title="Where across it: its left edge … the middle … its right edge (going the way its points go)">Across</span><Fader :value="l.at ?? 0" :min="-1" :max="1" :step="0.05" label="Across" @change="(v) => setLane(j, { at: v })" /><button class="x" title="Take it away" aria-label="Take it away" :disabled="lanes.length < 2" @click="dropLane(j)"><Icon name="x" :size="13" /></button></div>
      <div class="r">
        <span class="keys in"><button v-for="u in LANE_USES" :key="u" class="mini" :class="{ on: (l.use || PEOPLE).includes(u) }" :aria-pressed="(l.use || PEOPLE).includes(u)" :title="u" @click="toggleUse(j, u)"><Icon :name="USE_ICON[u]" :size="13" /></button></span>
        <Seg compact :value="l.way || ''" :options="WAYS" label="Which way" @change="(v) => setLane(j, { way: v || undefined })" />
        <Toggle :value="!!l.kerb" label="Kerb" tip="On the kerb: a sidewalk, just past its edge" @change="(v) => setLane(j, { kerb: v })" />
      </div>
    </div>
    <div class="keys"><button class="btn small" @click="addLane"><Icon name="plus" /> Lane</button><button v-if="road.lanes" class="btn small" @click="setLanes(null)"><Icon name="rotate-ccw" /> The usual lanes</button></div>
    <h2>Crossings <small class="kind">{{ road.crossings ? "its own" : crossings.length ? "one at each end" : "none" }}</small></h2>
    <div class="ctl">
      <div v-for="(d, j) in crossings" :key="j" class="r"><span class="l"><Icon name="footprints" /> {{ d }} m</span><button class="mini" title="No crossing here" @click="setCrossings(crossings.filter((_, q) => q !== j))"><Icon name="x" :size="12" /> Take it away</button></div>
      <div class="r"><span class="l"><Icon name="plus" /> One at</span><input type="number" step="0.5" min="0" :placeholder="`m along it (0 … ${length.toFixed(1)})`" @change="addCrossing"></div>
    </div>
    <div class="keys">
      <button v-if="road.crossings" class="btn small" @click="setCrossings(null)"><Icon name="rotate-ccw" /> One at each end</button>
      <button class="btn small" @click="addPoint()"><Icon name="plus" /> Point at the end</button>
      <button v-if="sel.k !== undefined && sel.k < road.points.length - 1" class="btn small" @click="addPoint(sel.k)"><Icon name="plus" /> One after this</button>
      <button v-if="sel.k !== undefined" class="btn small danger" @click="removePoint"><Icon name="x" /> This point</button>
      <span class="sp" /><button class="btn small danger" title="Delete the road (Del)" aria-label="Delete the road" @click="remove"><Icon name="trash" /></button>
    </div>
    <p v-if="slope" class="hint">Steepest: {{ slope }} %.</p>
  </template>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.scope { display: block; width: calc(100% - 24px); margin: 0 12px 8px; aspect-ratio: 260 / 110; border-radius: 10px; background: var(--screen); box-shadow: var(--screen-shadow); }
.scope.across { aspect-ratio: 260 / 70; }
.pt { fill: #1E4FB8; stroke: var(--screen-ink); stroke-width: 1.2; cursor: pointer; }
.pt.first { fill: #2BE38B; }
.pt.on { fill: #FFD23F; }
.t { fill: var(--screen-ink-2); font: 600 8.5px var(--mono); }
.t.mid { text-anchor: middle; }
.ctl { display: grid; gap: 8px; padding: 2px 12px 8px; }
.r { display: flex; align-items: center; gap: 8px; min-width: 0; }
.r > :not(.l):not(.x):not(.mini):not(.in) { flex: 1; min-width: 0; }
.r.col { align-items: flex-start; }
.r.col .l { padding-top: 7px; }
.l { flex: none; width: 62px; font-size: 11px; font-weight: 600; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.card { display: grid; gap: 8px; margin: 4px 12px; padding: 8px; border-radius: 10px; background: var(--panel-2); box-shadow: inset 0 0 0 1px var(--line); }
.keys { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; margin: 8px 12px 4px; }
.keys.in { margin: 0; flex: none; }
.sp { flex: 1; }
.hint { margin: 4px 12px 8px; font-size: 11px; color: var(--ink-2); }
.x { flex: none; display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 7px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.mini { display: inline-flex; align-items: center; gap: 4px; flex: none; height: 24px; padding: 0 8px; border: 0; border-radius: 7px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.mini.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
</style>
