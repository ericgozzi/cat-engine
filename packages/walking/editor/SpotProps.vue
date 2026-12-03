<script setup>
// A picked spot or place, in the inspector (the walking plugin's part): what it is, who has it (on a placed thing it
// moves with it), its pose and its walking point (a spot), the routes' steps that stay there; a place's links (it can be
// a walking point) or its points; delete it. Every change: one undo step.
import { computed } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import * as A from "./actions.js";
import PathScope from "./PathScope.vue";

const ed = useEditor();
const POSES = ["stand", "chair", "sofa", "bed"];
const spotOrPlace = computed(() => (ed.sel?.kind === "spot" || ed.sel?.kind === "place" ? ed.sel : null));
const resolved = computed(() => {
  if (!spotOrPlace.value) return null;
  // (the same numbers the viewport has: the file's, gathered)
  const s = spotOrPlace.value, key = s.kind === "place" ? "places" : "spots";
  const it = s.owner !== undefined ? (s.owner === null ? null : ed.scene.layout[s.owner]) : (ed.scene.layout || []).find((x) => x[key]?.[s.name] !== undefined);
  const raw = it ? it[key]?.[s.name] : s.kind === "place" ? ed.scene.places?.[s.name] : ed.scene.spots?.[s.name];
  return { on: it?.name || null, raw };
});
// who it's on (a layout index, "" the scene's own), and onto another one
const markOn = (s) => { const it = A.ownerOf(s.kind, s.name)?.item; return it === null || it === undefined ? "" : it; };
const setOn = (s, e) => { const v = e.target.value; A.setMarkOwner(s.kind, s.name, v === "" ? null : Number(v)); e.target.value = markOn(s); };
// a place made of several points: every thing that has some (the same name adds up), and their points
const pointOwners = computed(() => {
  const s = spotOrPlace.value;
  if (s?.kind !== "place") return [];
  const out = [];
  if (ed.scene.places?.[s.name]?.points) out.push({ owner: null, label: "the scene's own", pts: ed.scene.places[s.name].points });
  (ed.scene.layout || []).forEach((it, i) => { if (it.places?.[s.name]?.points) out.push({ owner: i, label: `on ${it.name || it.asset}`, pts: it.places[s.name].points }); });
  return out;
});
const ptText = (v) => { const a = Array.isArray(v) ? v : v.at || []; return a.join(", ") + (Array.isArray(v) ? "" : ` +${Object.keys(v).filter((k) => k !== "at").join(", ")}`); };
const nodes = computed(() => (ed.scene ? A.nodeNames().sort() : []));
// the walking network, for a spot's node and a place's links: its points, and the places that can be one
const data = computed(() => (ed.scene ? ed.resolve(ed.scene) : null));
const walkable = computed(() => (data.value ? [...new Set([...Object.keys(data.value.nodes), ...Object.entries(data.value.places).filter(([, p]) => !p.points.length).map(([k]) => k)])].sort() : []));
const isPlace = (n) => !!data.value?.places[n] && !ed.scene.paths?.nodes?.[n];
// a place: is it a point of the walking network (linked to some), and to which
const placeLinks = computed(() => {
  const s = spotOrPlace.value;
  if (s?.kind !== "place" || pointOwners.value.length) return null;
  return (ed.scene.paths?.edges || []).filter((e) => e.includes(s.name)).map(([a, b]) => (a === s.name ? b : a));
});
const linkPlace = (e) => { const to = e.target.value; e.target.value = ""; if (to) A.linkNodes(spotOrPlace.value.name, to); };
// a spot: the routes' steps that stay there ({ key, j, label })
const usedBy = computed(() => {
  const s = spotOrPlace.value;
  if (s?.kind !== "spot") return [];
  const keys = [...Object.keys(A.CAST_ROUTES), ...(ed.scene.locals || []).map((_, k) => `local:${k}`)];
  return keys.flatMap((key) => (A.routeOf(ed.scene, key) || []).map((st, j) => ({ key, j, st })).filter(({ st }) => st.spot === s.name)
    .map(({ key, j }) => ({ key, j, label: `${key.startsWith("local:") ? ed.scene.locals[Number(key.slice(6))].name || `local ${Number(key.slice(6)) + 1}` : key} ${j + 1}` })));
});
</script>

<template>
  <template v-if="spotOrPlace">
    <h2><Icon :name="spotOrPlace.kind === 'spot' ? 'armchair' : 'map-pin'" /> {{ spotOrPlace.name }}</h2>
    <p class="hint pad">{{ resolved?.on ? `On ${resolved.on}: it moves and turns with it.` : `The scene's own ${spotOrPlace.kind}.` }}
      {{ spotOrPlace.kind === "spot" ? "Where someone goes to sit, stand or sleep." : "The app puts something here, by this name." }}</p>
    <PathScope :sel="spotOrPlace" />
    <div v-if="spotOrPlace.k === undefined && !pointOwners.length || pointOwners.length === 1" class="grid">
      <label>On</label>
      <select :value="markOn(spotOrPlace)" title="On a placed thing it moves and turns with it (Ctrl P / Alt P); it stays where it is" @change="setOn(spotOrPlace, $event)">
        <option value="">(the scene's own)</option>
        <option v-for="(it, j) in ed.scene.layout || []" :key="j" :value="j">{{ it.name || it.asset }}</option>
      </select>
    </div>
    <template v-if="spotOrPlace.kind === 'spot' && resolved?.raw">
      <div class="grid">
        <label>Name</label><input type="text" :value="spotOrPlace.name" title="the app and the steps find it by it" @change="A.renameSpot(spotOrPlace.name, $event.target.value.trim())">
        <label>Pose</label>
        <select :value="resolved.raw.pose || 'stand'" @change="A.setSpot(spotOrPlace.name, { pose: $event.target.value })">
          <option v-for="p in POSES" :key="p">{{ p }}</option>
        </select>
        <label>From</label>
        <span class="inline">
          <select :value="resolved.raw.node || ''" title="the walking point people come to it from (and leave to)" @change="A.setSpot(spotOrPlace.name, { node: $event.target.value })">
            <option value="">(none: not on the walking network)</option>
            <option v-for="n in walkable" :key="n" :value="n"><Icon :name="isPlace(n) ? 'map-pin' : 'dot'" /> {{ n }}</option>
          </select>
          <button v-if="resolved.raw.node" class="btn small" title="Pick that walking point" @click="ed.select({ kind: isPlace(resolved.raw.node) ? 'place' : 'node', name: resolved.raw.node })"><Icon name="corner-left-up" /></button>
        </span>
        <template v-if="resolved.raw.act"><label>Does</label><code>{{ resolved.raw.act }}</code></template>
        <template v-if="usedBy.length">
          <label>Steps</label>
          <span class="inline"><button v-for="u in usedBy" :key="u.label" class="btn small" title="Pick that step" @click="ed.select({ kind: 'route', key: u.key, j: u.j })"><Icon name="pause" /> {{ u.label }}</button></span>
        </template>
      </div>
      <p v-if="!resolved.raw.node" class="hint pad"><Icon name="warning" /> Not on the walking network: nobody walks here from another spot (only by a go step of their own). Give it a walking point.</p>
    </template>
    <!-- a place: it can be a point of the walking network too -->
    <template v-if="placeLinks">
      <h2>Walking · {{ placeLinks.length ? `linked to ${placeLinks.length}` : "not a walking point" }}</h2>
      <div v-for="n in placeLinks" :key="n" class="link-row">
        <button class="name" @click="ed.select({ kind: isPlace(n) ? 'place' : 'node', name: n })"><Icon :name="isPlace(n) ? 'map-pin' : 'dot'" /> {{ n }}</button>
        <button class="x" title="Unlink" @click="A.unlinkNodes(spotOrPlace.name, n)"><Icon name="x" /></button>
      </div>
      <div class="pad row2">
        <button class="btn small" :class="{ on: ed.linking }" title="Then click a walking point (or another place) in the view: people can walk between them" @click="ed.linking = spotOrPlace.name"><Icon name="link" /> Link: click one</button>
        <select @change="linkPlace">
          <option value="">or pick it…</option>
          <option v-for="n in walkable.filter((x) => x !== spotOrPlace.name && !placeLinks.includes(x))" :key="n" :value="n"><Icon :name="isPlace(n) ? 'map-pin' : 'dot'" /> {{ n }}</option>
        </select>
      </div>
    </template>
    <template v-if="pointOwners.length">
      <h2>Points · {{ pointOwners.reduce((n, o) => n + o.pts.length, 0) }}</h2>
      <template v-for="o in pointOwners" :key="o.owner ?? 'own'">
        <div class="room">{{ o.label }}</div>
        <div v-for="(v, k) in o.pts" :key="k" class="pt" :class="{ on: spotOrPlace.owner === o.owner && spotOrPlace.k === k }" @click="ed.select({ kind: 'place', name: spotOrPlace.name, owner: o.owner, k })">
          <b>{{ k + 1 }}</b> <span>{{ ptText(v) }}</span>
          <button title="Another one like it, after it" @click.stop="A.addPlacePoint(spotOrPlace.name, o.owner, k)"><Icon name="plus" /></button>
          <button title="Take it out (Del)" @click.stop="A.removePlacePoint(spotOrPlace.name, o.owner, k)"><Icon name="x" /></button>
        </div>
      </template>
      <p class="hint pad">Click a point here, on the map or in the view (Places on).{{ pointOwners.some((o) => o.owner !== null) ? " On a thing, its numbers stay the thing's own." : "" }}</p>
    </template>
    <div class="actions">
      <button class="btn danger" :title="`Delete this ${spotOrPlace.kind} (Del)`" @click="spotOrPlace.kind === 'spot' ? A.removeSpot(spotOrPlace.name) : A.removePlace(spotOrPlace.name)"><Icon name="trash" /></button>
    </div>
  </template>

</template>

<style scoped>
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 4px 8px; align-items: center; padding: 2px 10px; }
.grid label { font-weight: 500; font-size: 11px; color: var(--ink-2); }
.pad { padding: 0 12px; margin: 6px 0; }
.actions { display: flex; gap: 8px; padding: 14px 12px 0; flex-wrap: wrap; }
.inline { display: flex; gap: 6px; align-items: center; }
.inline select { flex: 1; min-width: 0; }
.room { font-size: 11px; font-weight: 700; color: var(--ink-2); padding: 6px 12px 2px; }
.pt { display: flex; gap: 6px; align-items: center; margin: 0 12px; padding: 2px 6px; border-radius: 6px; font-size: 12px; cursor: pointer; }
.pt:hover { background: var(--panel-2); }
.pt.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.pt b { width: 16px; color: var(--ink-2); }
.pt span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt button { border: 0; background: none; cursor: pointer; color: var(--ink-2); padding: 0 3px; }
.link-row { display: flex; align-items: center; padding: 0 12px; }
.link-row .name { flex: 1; text-align: left; border: 0; background: none; padding: 3px 0; cursor: pointer; }
.link-row .name:hover { color: var(--accent); }
.link-row .x { border: 0; background: none; color: var(--ink-2); cursor: pointer; }
.row2 { display: flex; gap: 6px; align-items: center; }
.row2 select { flex: 1; min-width: 0; }
</style>
