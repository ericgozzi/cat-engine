<script setup>
// What's picked, and its settings: a placed thing (where, its asset's settings, what it carries), one of the scene's
// own parts (shape, where, size, turn, what it's made of, colour, finish), a local (look, what they do, where), a spot
// or a place. A material, a character, an animation or an asset being edited: theirs.
// Nothing picked: the scene's own settings. Down the side, tabs: what's picked, and the file's own (the scene, the
// asset…), to see while something is picked.
import { slotEntries, inspectorFor, componentOf, docEntry, docKnown, pluginLabel } from "../plugins.js";
import { computed, ref, watch, onMounted, onBeforeUnmount } from "vue";
import { plainLabel } from "../icons.js";
import { foldable } from "../folds.js";
import { state, select, isCast, open, tlOf } from "../store.js";
import { isShown } from "../panels.js";
import { ANIMALS, TOPS, PANTS, HATS, ACCS, TOP_COLORS, PANTS_COLORS, animalOf, normalizeLook, CHARACTER_LIST } from "@engine/index.js";
import * as A from "../actions.js";
import { LIBRARY, LIBRARY_BY_ID, MOVE_LIST, paramsDef, paramsOf, validateScene, resolveScene, animationsOf, defaultAnimation, animationLength, STILL } from "@engine/index.js";
import PlanProps from "./PlanProps.vue";
import AssetBrowser from "./AssetBrowser.vue";
import SkyPanel from "./SkyPanel.vue";
import { Nudge } from "catuix";
import ShapeScope from "./ShapeScope.vue";
import PathScope from "./PathScope.vue";
import RenderPanel from "./RenderPanel.vue";
import ArchProps from "./ArchProps.vue";
import LinkProps from "./LinkProps.vue";
import StageProps from "./StageProps.vue";
import GroundProps from "./GroundProps.vue";
import RouteProps from "./RouteProps.vue";
import NodeProps from "./NodeProps.vue";
import MeshProps from "./MeshProps.vue";
import TimelineProps from "./TimelineProps.vue";
import MaterialProps from "./MaterialProps.vue";
import MaterialPick from "./MaterialPick.vue";
import BadgeField from "./BadgeField.vue";
import { MATERIALS, FINISHES, FINISH_INFO } from "@engine/index.js";
import { badgeOf, badgeText } from "@engine/core/badge.js";

// the side tabs: "picked" (what's picked) or "doc" (the file's own settings); picking something shows it
const propTab = ref("picked");
// (the plugins' parts: a rail key each, docs/plugins.md; and for a kind of their own that's picked)
const railEntries = computed(() => slotEntries("inspector", (e) => !!e.rail));
const railNow = computed(() => railEntries.value.find((x) => propTab.value === `plugin:${x.entry.rail.id}`) || null);
const pickedPart = computed(() => inspectorFor(state.sel?.kind));
const docPart = computed(() => docEntry(state.doc));   // (a plugin's kind of file: its inspector)
const docOff = computed(() => (!docPart.value && docKnown(state.doc)) || null);   // (…with its plugin off)   // the rail's key down: "picked" | "doc" (the file's own) | "sky" (a scene's sun and sky: its screen, sky, fog, night) | "render" (its shadows, lamps, quality) | "library"
// (the Look workspace: the Sun & sky key on its Sky focus; leaving it: back to what's picked)
watch(() => state.look && state.doc === "scene", (on) => { if (on) { state.skyFocus = "sky"; if (!isShown("sky")) propTab.value = "sky"; } else if (propTab.value === "sky") propTab.value = "picked"; }, { immediate: true });
// (something picked: shown, unless the library is open: placing one picks it, and the library stays)
watch(() => state.sel, (s) => { if (s && propTab.value === "doc") propTab.value = "picked"; });
// (the Library, Sun & sky or Render shown as a panel of its own (panels.js): its rail key goes while it is)
watch(() => ["library", "sky", "render"].filter(isShown), (out) => { if (out.includes(propTab.value)) propTab.value = "picked"; });
const railOn = (k) => (k === "picked" ? !!state.sel && propTab.value === "picked" : k === "doc" ? propTab.value === "doc" || (!state.sel && propTab.value === "picked") : propTab.value === k);
const sel = computed(() => (propTab.value === "doc" ? null : state.sel));
const SEL_ICON = { part: "puzzle", group: "group", local: "smile", spot: "armchair", place: "map-pin", node: "dot", route: "footprints", wall: "brick-wall", room: "square", roof: "house", stairs: "stairs", camera: "camera", sun: "sun", light: "lightbulb", track: "film", clip: "film", tkey: "diamond" };
const pickedIcon = computed(() => (state.sel?.kind === "item" ? badgeOf(LIBRARY_BY_ID[state.scene?.layout?.[state.sel.i]?.asset])?.icon || badgeOf(LIBRARY_BY_ID[state.scene?.layout?.[state.sel.i]?.asset])?.emoji || "armchair" : SEL_ICON[state.sel?.kind] || "target"));
const LIBRARY_TIP = { scene: "The library: things to place, shapes, materials", asset: "The library: shapes and materials for its parts", material: "The other materials", character: "The wardrobe", move: "The other animations" };
const DOC_TAB = { scene: ["clapperboard", "The scene's own settings"], asset: ["box", "The asset's own settings"], material: ["palette", "The material"], character: ["cat", "The character"], move: ["person", "The animation"] };
const item = computed(() => (sel.value?.kind === "item" ? state.scene?.layout?.[sel.value.i] : null));
const part = computed(() => (sel.value?.kind === "part" ? state.scene?.parts?.[sel.value.i] : null));
const local = computed(() => (sel.value?.kind === "local" ? state.scene?.locals?.[sel.value.i] : null));
const group = computed(() => (sel.value?.kind === "group" ? state.scene?.groups?.[sel.value.name] : null));
const groupNames = computed(() => Object.keys(state.scene?.groups || {}));
// a group's parts, the groups in it, and the motions that move it
const inGroup = computed(() => (group.value ? (state.scene.parts || []).map((p, j) => ({ p, j })).filter(({ p }) => p.in === sel.value.name) : []));
const subGroups = computed(() => (group.value ? groupNames.value.filter((g) => state.scene.groups[g].in === sel.value.name) : []));
const motionsOf = (name) => (state.doc === "asset" ? [...(tlOf()?.motions || []), ...(tlOf()?.tracks || []).map((tr) => ({ what: tr.target, keys: tr.prop }))] : state.scene?.motions || []).filter((m) => [].concat(m.what).includes(name));
const motionText = (m) => ["spin", "wave", "circle", "color", "blink", "keys"].filter((k) => m[k] !== undefined).map((k) => `${k} ${typeof m[k] === "string" ? m[k] : ""}`.trim()).join(", ") || "moves";
const setGroupVec = (key, k, e, fallback) => {
  const v = num(e);
  if (v === undefined) return;
  const arr = [...(group.value[key] || fallback)];
  arr[k] = v;
  A.setGroup(sel.value.name, { [key]: arr });
};
// a shape into this group: pick it, then click where it goes
const addShapeTo = (e) => {
  const id = e.target.value, name = sel.value.name;
  e.target.value = "";
  if (!id) return;
  select(null);
  state.placing = `@shape:${id}`;
  state.placeInto = name;
};
const asset = computed(() => item.value && LIBRARY_BY_ID[item.value.asset]);
const defs = computed(() => (asset.value ? Object.entries(paramsDef(asset.value)) : []));
const values = computed(() => (asset.value ? paramsOf(asset.value, item.value) : {}));
const library = computed(() => LIBRARY.filter((a) => !a.wear));
const rooms = computed(() => Object.entries(state.scene?.rooms || {}));
const acts = computed(() => [...new Set(["idle", ...MOVE_LIST.map((m) => m.id)])]);
const POSES = ["stand", "chair", "sofa", "bed"];
// (a part's finish: core/materials.js, the same as a material's)

const i = () => sel.value.i;
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : undefined; };
const toDeg = (r) => Math.round(((r || 0) * 180) / Math.PI);
// (a knob's degrees: radians, as the files keep them)
const degToRad = (d) => Math.round(((d * Math.PI) / 180) * 1000) / 1000;
const toRad = (e) => { const d = Number(e.target.value); return Number.isFinite(d) ? Math.round(((d * Math.PI) / 180) * 1000) / 1000 : undefined; };
const rename = (e) => {
  const v = e.target.value.trim();
  if (!/^[A-Za-z][\w-]*$/.test(v) || (state.scene.layout || []).some((x, j) => j !== i() && x.name === v)) { e.target.value = item.value.name || ""; return; }
  A.setItem(i(), { name: v }, `renamed to ${v}`);
};
const paramValue = (def, e) => (def.type === "number" ? num(e) : def.type === "bool" ? e.target.checked : e.target.value);
const carried = computed(() => {
  const it = item.value || {};
  return [[":armchair: spots", it.spots], [":dot: walking points", it.nodes], [":map-pin: places", it.places]].filter(([, v]) => v && Object.keys(v).length).map(([k, v]) => [k, Object.keys(v)]);
});
const opts = (def) => (def.options || []).map((o) => (typeof o === "object" ? o : { value: o, label: o }));

// a part: one number of a [x, y, z] setting
const setVec = (key, k, e, fallback) => {
  const v = num(e);
  if (v === undefined) return;
  const arr = [...(part.value[key] || fallback)];
  arr[k] = v;
  A.setPart(i(), { [key]: arr });
};
const isHex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
// colours as settings (an asset's: each placed copy can have its own)
const colorSettings = computed(() => Object.entries(state.scene?.params || {}).filter(([, d]) => d.type === "color"));
const ownColor = computed(() => isHex(part.value?.color) || (!part.value?.color && !part.value?.material));
// where its colour is from: the material's ("@mat": none of its own), its own (""), or a colour setting
const colorMode = computed(() => (!part.value?.color && part.value?.material ? "@mat" : ownColor.value ? "" : part.value.color));
const partMaterial = computed(() => { const v = part.value?.material; return v && !v.startsWith("@") ? state.scene.params?.[v]?.default : v; });
// a box's rounded edges: their radius, up to half its thinnest side (0: sharp, none written)
const roundMax = computed(() => Math.round((Math.min(...(part.value?.size || [0.3, 0.3, 0.3])) / 2) * 1000) / 1000);
const setRound = (e) => { const v = num(e); if (v !== undefined) A.setPart(i(), { round: Math.max(0, Math.min(v, roundMax.value)) || undefined }); };
const colorFrom = (id) => A.setPart(i(), { color: id === "@mat" ? undefined : id || state.scene.params?.[part.value.color]?.default || MATERIALS[partMaterial.value?.slice(1)]?.color || "#C8B8A0" });
// materials as settings (an asset's: each placed copy can be made of another)
const materialSettings = computed(() => Object.entries(state.scene?.params || {}).filter(([, d]) => d.type === "material"));
const makeMaterialSetting = () => { const label = prompt("A name for this material setting (Cover, Frame…)")?.trim(); if (label) A.makeMaterialSetting(i(), label); };
const madeOf = computed(() => !["light", "character", "text", "picture"].includes(part.value?.shape));
const addSetting = (type) => { const label = prompt(type === "color" ? "A name for the colour setting (Fabric, Wood…)" : "A name for the material setting (Cover, Frame…)")?.trim(); if (label) A.addSetting(type, label); };
const makeSetting = () => { const label = prompt("A name for this colour setting (Fabric, Wood…)")?.trim(); if (label) A.makeColorSetting(i(), label); };
// the ground's material (an island): it starts in the material's colour
const setGroundMaterial = (v) => A.setSceneProp("ground", { ...state.scene.ground, material: v || undefined, ...(v ? { color: MATERIALS[v.slice(1)]?.color, tiles: undefined, planks: undefined } : {}) });
// a character's look (as the engine will show it: complete)
const look = computed(() => (state.doc === "character" ? normalizeLook(state.scene?.look, state.scene?.id) : {}));
// a local's look: a made-up one (a number), a character ("@grandma"; not the cast: they're us), or their very own
const lookChoices = computed(() => (state.version, CHARACTER_LIST.filter((c) => !isCast(c.id))));
const lookKind = (l) => (typeof l === "number" || l === undefined ? "number" : typeof l === "string" ? l : "own");
const setLocalLook = (v) => A.setLocal(i(), { look: v === "number" ? 0 : v === "own" ? normalizeLook(null) : v }, "their look");
const editCharacter = (l) => { const c = state.characters.find((x) => `@${x.id}` === l); if (c) open(c.file); };
// an asset's animations (engine/scene/animations.js): the one shown and edited (state.anim), what it plays where it's placed
const anims = computed(() => (state.doc === "asset" && state.scene?.animations ? Object.entries(state.scene.animations) : []));
const anim = computed(() => (state.anim ? state.scene?.animations?.[state.anim] : null));
const placedAnim = computed(() => (state.scene?.default && state.scene.animations?.[state.scene.default] ? state.scene.default : null));
const renameAnim = (e) => { const v = e.target.value.trim(); A.renameAnimation(state.anim, v); if (state.anim !== v) e.target.value = state.anim; };
// a motion of the animation shown: what it moves, how (spins round an axis, or a wave of one of its settings), how
// fast, how far
const MOTION_KINDS = { "spin:y": ":rotate-cw: spins (round)", "spin:x": ":rotate-cw: spins (x)", "spin:z": ":rotate-cw: spins (z)", "wave:rotation.z": ":audio-waveform: sways", "wave:rotation.x": ":audio-waveform: rocks",
  "wave:rotation.y": ":audio-waveform: turns to and fro", "wave:position.y": ":arrow-up-down: bobs", "wave:position.x": ":arrow-left-right: drifts (x)", "wave:scale": ":scaling: pulses", "wave:scale.y": "⤒ flickers (taller)",
  "wave:glow": ":sparkles: glows", "wave:opacity": ":ghost: fades" };
const kindOf = (m) => (m.spin ? `spin:${m.spin}` : m.wave && MOTION_KINDS[`wave:${m.wave}`] ? `wave:${m.wave}` : null);
const targetNames = computed(() => (state.doc === "asset" ? A.trackTargets().map((x) => x.target) : []));
const setMotionKind = (j, m, v) => {
  const [k, p] = v.split(":");
  A.setMotion(state.anim, j, k === "spin" ? { spin: p, wave: undefined, by: undefined, shape: undefined, base: undefined } : { wave: p, spin: undefined, by: m.by ?? 0.1 }, "how it moves");
};
const newMotion = (e) => { const what = e.target.value; e.target.value = ""; if (what) A.addMotion(state.anim, { what, spin: "y", speed: 1 }); };
// a placed thing's: its asset's animations, and which one it plays
const itemAnims = computed(() => (asset.value ? Object.keys(animationsOf(asset.value)) : []));
const itemDefault = computed(() => (asset.value ? defaultAnimation(asset.value) : STILL));
// an asset's own settings
const ASSET_GROUPS = ["nature", "furniture", "home", "lights", "people", "build", "made"];
const WEAR = { "": "not worn: placed", head: "on the head (a hat)", face: "on the face", chest: "on the chest", back: "on the back", hand: "in the hand", waist: "at the waist" };

// a local: where ([x, z, y?])
// Nudge's numbers ({ x, y, z, turn in degrees}) into each kind's own (an item: x, z, y, turn in radians; a local:
// at [x, z, y?]; a part, a group: at [x, y, z], rot in degrees, the turn round y)
const nudgeItem = (v) => A.setItem(i(), { x: v.x, z: v.z, y: v.y || undefined, turn: degToRad(v.turn) }, "where it is");
const nudgeLocal = (v) => A.setLocal(i(), { at: v.y ? [v.x, v.z, v.y] : [v.x, v.z], turn: degToRad(v.turn) || undefined }, "where they are");
const rotY = (r, deg) => { const a = [...(r || [0, 0, 0])]; a[1] = deg; return a; };
const nudgePart = (v) => A.setPart(i(), { at: [v.x, v.y, v.z], rot: rotY(part.value.rot, v.turn) });
const nudgeGroup = (v) => A.setGroup(sel.value.name, { at: [v.x, v.y, v.z], rot: rotY(group.value.rot, v.turn) });
const setAt = (k, e) => {
  const v = num(e);
  if (v === undefined) return;
  const at = [...(local.value.at || [0, 0])];
  at[k] = v;
  if (at.length === 3 && !at[2]) at.length = 2;
  A.setLocal(i(), { at });
};

// a spot or a place: where it is now (the scene's numbers), and who has it
// what doesn't add up in the scene (engine/scene/data.js validateScene: the dev server checks the same on save)
const problems = computed(() => (state.scene ? validateScene(state.scene, { assetIds: new Set(LIBRARY.map((a) => a.id)), characterIds: new Set(CHARACTER_LIST.map((c) => c.id)) }) : []));
const spotOrPlace = computed(() => (sel.value?.kind === "spot" || sel.value?.kind === "place" ? sel.value : null));
const resolved = computed(() => {
  if (!spotOrPlace.value) return null;
  // (the same numbers the viewport has: the file's, gathered)
  const s = spotOrPlace.value, key = s.kind === "place" ? "places" : "spots";
  const it = s.owner !== undefined ? (s.owner === null ? null : state.scene.layout[s.owner]) : (state.scene.layout || []).find((x) => x[key]?.[s.name] !== undefined);
  const raw = it ? it[key]?.[s.name] : s.kind === "place" ? state.scene.places?.[s.name] : state.scene.spots?.[s.name];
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
  if (state.scene.places?.[s.name]?.points) out.push({ owner: null, label: "the scene's own", pts: state.scene.places[s.name].points });
  (state.scene.layout || []).forEach((it, i) => { if (it.places?.[s.name]?.points) out.push({ owner: i, label: `on ${it.name || it.asset}`, pts: it.places[s.name].points }); });
  return out;
});
const ptText = (v) => { const a = Array.isArray(v) ? v : v.at || []; return a.join(", ") + (Array.isArray(v) ? "" : ` +${Object.keys(v).filter((k) => k !== "at").join(", ")}`); };
const nodes = computed(() => (state.scene ? A.nodeNames().sort() : []));
// the walking network, for a spot's node and a place's links: its points, and the places that can be one
const data = computed(() => (state.scene ? resolveScene(state.scene) : null));
const walkable = computed(() => (data.value ? [...new Set([...Object.keys(data.value.nodes), ...Object.entries(data.value.places).filter(([, p]) => !p.points.length).map(([k]) => k)])].sort() : []));
const isPlace = (n) => !!data.value?.places[n] && !state.scene.paths?.nodes?.[n];
// a place: is it a point of the walking network (linked to some), and to which
const placeLinks = computed(() => {
  const s = spotOrPlace.value;
  if (s?.kind !== "place" || pointOwners.value.length) return null;
  return (state.scene.paths?.edges || []).filter((e) => e.includes(s.name)).map(([a, b]) => (a === s.name ? b : a));
});
const linkPlace = (e) => { const to = e.target.value; e.target.value = ""; if (to) A.linkNodes(spotOrPlace.value.name, to); };
// a spot: the routes' steps that stay there ({ key, j, label })
const usedBy = computed(() => {
  const s = spotOrPlace.value;
  if (s?.kind !== "spot") return [];
  const keys = [...Object.keys(A.CAST_ROUTES), ...(state.scene.locals || []).map((_, k) => `local:${k}`)];
  return keys.flatMap((key) => (A.routeOf(state.scene, key) || []).map((st, j) => ({ key, j, st })).filter(({ st }) => st.spot === s.name)
    .map(({ key, j }) => ({ key, j, label: `${key.startsWith("local:") ? state.scene.locals[Number(key.slice(6))].name || `local ${Number(key.slice(6)) + 1}` : key} ${j + 1}` })));
});
// its sections fold: a click on a bar (folds.js; kept in this browser)
const bodyEl = ref(null);
let unfold = null;
onMounted(() => { unfold = foldable(bodyEl.value); });
onBeforeUnmount(() => unfold?.());
</script>

<template>
  <aside class="panel props">
    <!-- the rail: round keys for what the inspector shows, a light under the one in use -->
    <nav class="side" aria-label="What the inspector shows">
      <span class="rk"><button :class="{ on: railOn('picked') }" :disabled="!state.sel" :title="state.sel ? 'What is picked' : 'Nothing picked'" :aria-label="state.sel ? 'What is picked' : 'Nothing picked'" @click="propTab = 'picked'"><Icon name="crosshair" :size="16" /></button><i :class="{ lit: railOn('picked') }" /></span>
      <span class="rk"><button :class="{ on: railOn('doc') }" :title="DOC_TAB[state.doc]?.[1]" :aria-label="DOC_TAB[state.doc]?.[1]" @click="propTab = 'doc'"><Icon :name="DOC_TAB[state.doc]?.[0] || 'clapperboard'" :size="16" /></button><i :class="{ lit: railOn('doc') }" /></span>
      <span v-if="state.doc === 'scene' && !isShown('sky')" class="rk"><button :class="{ on: railOn('sky') }" title="Sun and sky: the time of day, where, the sky, fog, night" aria-label="Sun and sky" @click="propTab = 'sky'"><Icon name="sun" :size="16" /></button><i :class="{ lit: railOn('sky') }" /></span>
      <span v-if="state.doc === 'scene' && !isShown('render')" class="rk"><button :class="{ on: railOn('render') }" title="Render: shadows, lamps, quality" aria-label="Render" @click="propTab = 'render'"><Icon name="gauge" :size="16" /></button><i :class="{ lit: railOn('render') }" /></span>
      <span v-for="x in railEntries" :key="x.entry.rail.id" class="rk"><button :class="{ on: railOn(`plugin:${x.entry.rail.id}`) }" :title="x.entry.rail.title" :aria-label="x.entry.rail.title" @click="propTab = `plugin:${x.entry.rail.id}`"><Icon :name="x.entry.rail.icon" :size="16" /></button><i :class="{ lit: railOn(`plugin:${x.entry.rail.id}`) }" /></span>
      <span v-if="!isShown('library')" class="rk"><button :class="{ on: railOn('library') }" :title="LIBRARY_TIP[state.doc] || 'The library'" :aria-label="LIBRARY_TIP[state.doc] || 'The library'" @click="propTab = 'library'"><Icon name="library" :size="16" /></button><i :class="{ lit: railOn('library') }" /></span>
    </nav>
    <component :is="componentOf(railNow.entry)" v-if="railNow" :key="railNow.entry.rail.id" class="lib" />
    <AssetBrowser v-else-if="propTab === 'library'" class="lib" />
    <SkyPanel v-else-if="propTab === 'sky' && state.doc === 'scene'" class="lib" />
    <RenderPanel v-else-if="propTab === 'render' && state.doc === 'scene'" class="lib" />
    <div v-show="!railNow && propTab !== 'library' && !(['sky', 'render'].includes(propTab) && state.doc === 'scene')" ref="bodyEl" class="body">
    <!-- :earth: ground mode: the ground -->
    <!-- a plugin's kind of file with its plugin off: nothing to change here (not a scene's settings) -->
    <p v-if="docOff" class="hint pad"><Icon name="puzzle" /> This {{ docOff.entry.label.toLowerCase() }} needs the {{ pluginLabel(docOff.plugin) }} plugin, off in this project: it's kept as it is (Settings → Plugins).</p>
    <GroundProps v-else-if="state.doc === 'scene' && state.mode === 'ground' && !sel" />
    <!-- a placed thing -->
    <template v-else-if="item">
      <h2><Badge :of="asset" kind="asset" /> {{ item.name || item.asset }}</h2>
      <div class="grid">
        <label>Name</label><input type="text" :value="item.name" @change="rename">
        <label>Thing</label>
        <select :value="item.asset" @change="A.setItem(i(), { asset: $event.target.value, p: undefined }, `now a ${$event.target.value}`)">
          <option v-for="a in library" :key="a.id" :value="a.id">{{ badgeText(a) }} {{ a.label }}</option>
        </select>
        <template v-if="rooms.length">
          <label>Room</label>
          <select :value="item.room || ''" @change="A.setItem(i(), { room: $event.target.value })">
            <option value="">—</option>
            <option v-for="[id, r] in rooms" :key="id" :value="id">{{ r.label || id }}</option>
          </select>
        </template>
      </div>
      <h2>Where</h2>
      <Nudge :x="item.x || 0" :y="item.y || 0" :z="item.z || 0" :turn="toDeg(item.turn)" :label="item.name || item.asset" @change="nudgeItem" />
      <div v-if="itemAnims.length" class="grid">
        <label>Animation</label>
        <select :value="item.anim || ''" title="what it does here (Play to see it)" @change="A.setItem(i(), { anim: $event.target.value || undefined }, 'its animation')">
          <option value="">{{ itemDefault === STILL ? "still" : itemDefault }} (its default)</option>
          <option value="still">still</option>
          <option v-for="n in itemAnims" :key="n" :value="n">{{ n }}{{ animationsOf(asset)[n].loop === false ? " (once)" : "" }}</option>
        </select>
      </div>
      <template v-if="defs.length">
        <h2>Settings</h2>
        <div class="grid">
          <template v-for="[key, def] in defs" :key="key">
            <label :title="key">{{ def.label || key }}</label>
            <input v-if="def.type === 'color'" type="color" :value="values[key]" @change="A.setParam(i(), key, $event.target.value.toUpperCase())">
            <MaterialPick v-else-if="def.type === 'material'" :value="values[key]" :none="null" @pick="(v) => A.setParam(i(), key, v)" />
            <select v-else-if="def.type === 'select'" :value="values[key]" @change="A.setParam(i(), key, $event.target.value)">
              <option v-for="o in opts(def)" :key="o.value" :value="o.value">{{ o.label }}</option>
            </select>
            <input v-else-if="def.type === 'bool'" type="checkbox" class="check" :checked="!!values[key]" @change="A.setParam(i(), key, paramValue(def, $event))">
            <Fader v-else-if="def.type === 'number' && def.min != null && def.max != null" :value="Number(values[key]) || 0" :min="def.min" :max="def.max" :step="def.step || 0.05" :label="def.label || key" @change="(v) => A.setParam(i(), key, v)" />
            <input v-else-if="def.type === 'number'" type="number" :min="def.min" :max="def.max" :step="def.step || 0.05" :value="values[key]" @change="A.setParam(i(), key, paramValue(def, $event))">
            <input v-else type="text" :value="values[key]" @change="A.setParam(i(), key, $event.target.value)">
          </template>
        </div>
      </template>
      <template v-if="carried.length">
        <h2>It carries</h2>
        <p v-for="[k, names] in carried" :key="k" class="carried"><b>{{ k }}</b> {{ names.join(", ") }}</p>
        <p class="hint pad">These move and turn with it. People and the app use them by name.</p>
      </template>
      <div class="actions">
        <button class="btn" title="Ctrl D" @click="A.copyItem(i())"><Icon name="copy" /> Copy</button>
        <button class="btn danger" title="Del" @click="A.removeItem(i())"><Icon name="trash" /> Delete</button>
      </div>
    </template>

    <!-- one of the scene's own parts -->
    <template v-else-if="part">
      <h2>{{ part.name || `${part.shape} ${sel.i + 1}` }} <small class="kind">a part of {{ state.doc === "asset" ? "it" : "the scene" }}</small></h2>
      <div class="grid">
        <label>Shape</label><code>{{ part.shape }}{{ part.mesh ? ` · ${part.mesh}` : "" }}</code>
        <label>Name</label><input type="text" :value="part.name || ''" placeholder="(for motions and code)" @change="A.setPart(i(), { name: $event.target.value.trim() })">
        <label>Group</label>
        <span class="inline">
          <select :value="part.in || ''" title="in a group, it moves with it (it stays where it is)" @change="A.setPartGroup(i(), $event.target.value)">
            <option value="">—</option>
            <option v-for="g in groupNames" :key="g" :value="g">{{ g }}</option>
          </select>
          <button v-if="part.in" class="btn small" title="Pick its group" @click="select({ kind: 'group', name: part.in })"><Icon name="corner-left-up" /></button>
          <button v-else class="btn small" title="A new group where it is, with it in it" @click="A.groupPart(i())">⊞ New</button>
        </span>
        <template v-if="part.shape === 'text'"><label>Text</label><input type="text" :value="part.text" @change="A.setPart(i(), { text: $event.target.value })"></template>
        <template v-if="madeOf">
          <label>Material</label>
          <span class="inline">
            <MaterialPick :value="part.material || ''" none="— none: a colour, a finish" :settings="state.doc === 'asset' ? materialSettings.map(([id, d]) => [id, d.label || id]) : []" :tint="isHex(part.color) ? part.color : ''" title="what it's made of (its finish, its pattern); a colour of its own tints it" @pick="(v) => A.setPartMaterial(i(), v)" />
            <button v-if="state.doc === 'asset' && part.material?.startsWith('@')" class="btn small" title="Make this material a setting each placed copy can change (every part of it joins it)" @click="makeMaterialSetting"><Icon name="settings" /></button>
          </span>
        </template>
        <template v-if="part.shape !== 'character'">
          <label>{{ part.material ? "Tint" : "Colour" }}</label>
          <span class="inline">
            <select v-if="colorSettings.length || part.material" class="from" :value="colorMode" title="its own, or a setting each placed copy can change" @change="colorFrom($event.target.value)">
              <option v-if="part.material" value="@mat">the material's</option>
              <option value="">its own</option>
              <option v-for="[id, d] in colorSettings" :key="id" :value="id">{{ d.label || id }}</option>
            </select>
            <input v-if="ownColor" type="color" :value="part.color || '#C8B8A0'" @change="A.setPart(i(), { color: $event.target.value.toUpperCase() })">
            <code v-else-if="!colorSettings.length && !part.material" :title="'one of the settings'">{{ part.color }}</code>
            <button v-if="state.doc === 'asset' && (isHex(part.color) || (!part.color && part.material?.startsWith('@')))" class="btn small" title="Make this colour a setting each placed copy can change (every part of this colour joins it)" @click="makeSetting"><Icon name="settings" /> Setting</button>
          </span>
        </template>
        <template v-if="madeOf && !part.material">
          <label>Finish</label>
          <select :value="part.finish || 'matte'" @change="A.setPart(i(), { finish: $event.target.value === 'matte' ? undefined : $event.target.value })">
            <option v-for="f in FINISHES" :key="f" :value="f">{{ FINISH_INFO[f].label }}</option>
          </select>
        </template>
        <template v-if="part.shape === 'box'">
          <label>Round</label>
          <span class="inline" title="How rounded its edges are: their radius, in metres (0: sharp; at most half its thinnest side)">
            <input type="range" min="0" :max="roundMax" step="0.001" :value="Math.min(part.round || 0, roundMax)" @change="setRound($event)">
            <input type="number" class="round" min="0" :max="roundMax" step="0.005" :value="part.round || 0" @change="setRound($event)">
          </span>
        </template>
        <template v-if="part.shape === 'light'">
          <label>Power</label><input type="number" step="0.1" :value="part.power ?? 2" @change="A.setPart(i(), { power: num($event) })">
          <label>Reach</label><input type="number" step="0.1" :value="part.reach ?? 3.5" @change="A.setPart(i(), { reach: num($event) })">
        </template>
      </div>
      <h2>Where</h2>
      <Nudge :x="(part.at || [0, 0, 0])[0]" :y="(part.at || [0, 0, 0])[1]" :z="(part.at || [0, 0, 0])[2]" :turn="(part.rot || [0, 0, 0])[1]" :label="part.name || part.shape" @change="nudgePart" />
      <h2>Size · turn</h2>
      <ShapeScope :size="['light', 'character'].includes(part.shape) ? null : part.size || [0.3, 0.3, 0.3]" :rot="part.rot || [0, 0, 0]" @change="({ size, rot }) => A.setPart(i(), size ? { size, rot } : { rot }, 'its size and turn')" />
      <MeshProps v-if="part.shape === 'mesh'" :i="sel.i" />
      <p class="hint pad">The arrows move it, <kbd>R</kbd> turns it, <kbd>S</kbd> sizes it.{{ part.in ? ` Its numbers are in ${part.in}'s.` : "" }}</p>
      <p v-if="part.name && motionsOf(part.name).length" class="hint pad"><Icon name="rotate-cw" /> It moves on its own: {{ motionsOf(part.name).map(motionText).join(" · ") }} (<Icon name="play" /> Play).</p>
      <div class="actions">
        <button class="btn" title="Ctrl D" @click="A.copyPart(i())"><Icon name="copy" /> Copy</button>
        <button v-if="state.doc === 'asset'" class="btn" title="The same on the other side (M): a left leg from a right one" @click="A.mirrorPart(i())"><Icon name="move-horizontal" /> Mirror</button>
        <button class="btn" title="Down (or up) so it stands on the floor" @click="A.floorPart(i())"><Icon name="download" /> Floor</button>
        <button v-if="['box', 'cylinder', 'ball', 'dome', 'ring', 'wedge'].includes(part.shape)" class="btn" title="The same shape as points and faces, to model (Tab edits it)" @click="A.toMeshPart(i())"><Icon name="hammer" /> Mesh</button>
        <button class="btn danger" title="Del" @click="A.removePart(i())"><Icon name="trash" /> Delete</button>
      </div>
    </template>

    <!-- a group of the scene's own parts -->
    <template v-else-if="group">
      <h2><Icon name="group" /> {{ sel.name }} <small class="kind">a group · {{ inGroup.length }} part{{ inGroup.length === 1 ? "" : "s" }}</small></h2>
      <div class="grid">
        <label>Name</label><input type="text" :value="sel.name" title="motions and code find it by it" @change="A.renameGroup(sel.name, $event.target.value.trim())">
        <label>In</label>
        <select :value="group.in || ''" title="a group in a group moves with it" @change="A.setGroupParent(sel.name, $event.target.value)">
          <option value="">—</option>
          <option v-for="g in groupNames.filter((x) => x !== sel.name)" :key="g" :value="g">{{ g }}</option>
        </select>
      </div>
      <h2>Where</h2>
      <Nudge :x="(group.at || [0, 0, 0])[0]" :y="(group.at || [0, 0, 0])[1]" :z="(group.at || [0, 0, 0])[2]" :turn="(group.rot || [0, 0, 0])[1]" :label="sel.name" @change="nudgeGroup" />
      <h2>Scale · turn</h2>
      <ShapeScope :size="group.scale || [1, 1, 1]" unit="×" :min="0.01" :rot="group.rot || [0, 0, 0]" @change="({ size, rot }) => A.setGroup(sel.name, { scale: size, rot })" />
      <p class="hint pad">The arrows move all of it, <kbd>R</kbd> turns it round its middle (at), <kbd>S</kbd> sizes it.</p>
      <p v-if="motionsOf(sel.name).length" class="hint pad"><Icon name="rotate-cw" /> It moves on its own: {{ motionsOf(sel.name).map(motionText).join(" · ") }} (<Icon name="play" /> Play).</p>
      <h2>In it</h2>
      <button v-for="g in subGroups" :key="g" class="row" @click="select({ kind: 'group', name: g })"><Icon name="group" /> {{ g }}</button>
      <button v-for="{ p, j } in inGroup" :key="j" class="row" @click="select({ kind: 'part', i: j })">{{ p.name || (p.shape === "text" ? `“${p.text}”` : `${p.shape} ${j + 1}`) }}</button>
      <p v-if="!inGroup.length && !subGroups.length" class="hint pad">Nothing yet.</p>
      <div class="pad">
        <select class="add" @change="addShapeTo">
          <option value="">A shape in it…</option>
          <option v-for="sh in A.NEW_SHAPES" :key="sh.id" :value="sh.id">{{ sh.label }}</option>
        </select>
      </div>
      <p class="hint pad">Or give a part this group (its Group setting): it stays where it is.</p>
      <div class="actions">
        <button class="btn" title="Ctrl D" @click="A.copyGroup(sel.name)"><Icon name="copy" /> Copy</button>
        <button class="btn" title="Its parts stay, out of the group" @click="A.ungroup(sel.name)">⊟ Ungroup</button>
        <button class="btn danger" title="Del: it and what's in it" @click="A.removeGroup(sel.name)"><Icon name="trash" /></button>
      </div>
    </template>

    <!-- a local -->
    <template v-else-if="local">
      <h2><Icon name="smile" /> {{ local.name || `local ${sel.i + 1}` }} <small class="kind">lives here</small></h2>
      <div class="grid">
        <label>Name</label><input type="text" :value="local.name || ''" placeholder="(for motions)" @change="A.setLocal(i(), { name: $event.target.value.trim() })">
        <label>Look</label>
        <select :value="lookKind(local.look)" title="who they are" @change="setLocalLook($event.target.value)">
          <option value="number">a made-up look</option>
          <option v-for="c in lookChoices" :key="c.id" :value="`@${c.id}`">{{ badgeText(c) }} {{ c.label }}</option>
          <option value="own">their very own look</option>
        </select>
        <template v-if="lookKind(local.look) === 'number'">
          <span /><input type="number" min="0" step="1" :value="local.look ?? 0" title="a number: a made-up look (another number, someone else)" @change="A.setLocal(i(), { look: Math.round(num($event) || 0) })">
        </template>
        <template v-else-if="lookKind(local.look) === 'own'">
          <span /><code>{{ local.look.animal }} · in this scene only</code>
        </template>
        <template v-else>
          <span /><button class="btn small" title="Their look is the character's: change it there (every scene they're in follows)" @click="editCharacter(local.look)"><Icon name="smile" /> Edit {{ local.look.slice(1) }}</button>
        </template>
        <label>Does</label>
        <select :value="local.act || 'idle'" @change="A.setLocal(i(), { act: $event.target.value === 'idle' ? undefined : $event.target.value })">
          <option v-for="a in acts" :key="a">{{ a }}</option>
        </select>
        <label>Pose</label>
        <select :value="local.pose || 'stand'" @change="A.setLocal(i(), { pose: $event.target.value === 'stand' ? undefined : $event.target.value })">
          <option v-for="p in POSES" :key="p">{{ p }}</option>
        </select>
        <label>Carries</label><input type="text" :value="(local.props || []).join(', ')" placeholder="cup, bags…" @change="A.setLocal(i(), { props: $event.target.value.split(',').map((x) => x.trim()).filter(Boolean) || undefined })">
      </div>
      <h2>Where</h2>
      <Nudge :x="local.at?.[0] || 0" :y="local.at?.[2] || 0" :z="local.at?.[1] || 0" :turn="toDeg(local.turn)" :label="local.name || 'them'" @change="nudgeLocal" />
      <p v-if="local.steps" class="hint pad">They walk a route of {{ local.steps.length }} steps (<Icon name="play" /> Play to see it): this is where they stand while you edit.</p>
      <div class="actions">
        <button v-if="local.steps" class="btn" @click="select({ kind: 'route', key: `local:${sel.i}`, j: 0 })"><Icon name="footprints" /> Their route</button>
        <button v-else class="btn" title="Round and round the scene's spots, the nearest first (no spots: its walking points)" @click="A.addRoute(`local:${sel.i}`)"><Icon name="plus" /> <Icon name="footprints" /> A route</button>
        <button class="btn" title="Ctrl D" @click="A.copyLocal(i())"><Icon name="copy" /> Copy</button>
        <button class="btn danger" title="Del" @click="A.removeLocal(i())"><Icon name="trash" /> Delete</button>
      </div>
    </template>

    <!-- a route (the cast's, a local's) -->
    <RouteProps v-else-if="sel?.kind === 'route'" />

    <!-- a walking point -->
    <NodeProps v-else-if="sel?.kind === 'node'" />

    <!-- a wall or a room (walls mode) -->
    <PlanProps v-else-if="['wall', 'room', 'roof', 'stairs', 'slab', 'road'].includes(sel?.kind)" />
    <ArchProps v-else-if="['column', 'beam', 'terrace', 'pool', 'bed'].includes(sel?.kind)" />
    <LinkProps v-else-if="sel?.kind === 'link'" />
    <StageProps v-else-if="['camera', 'sun', 'light'].includes(sel?.kind)" />

    <!-- a spot or a place -->
    <template v-else-if="spotOrPlace">
      <h2><Icon :name="spotOrPlace.kind === 'spot' ? 'armchair' : 'map-pin'" /> {{ spotOrPlace.name }}</h2>
      <p class="hint pad">{{ resolved?.on ? `On ${resolved.on}: it moves and turns with it.` : `The scene's own ${spotOrPlace.kind}.` }}
        {{ spotOrPlace.kind === "spot" ? "Where someone goes to sit, stand or sleep." : "The app puts something here, by this name." }}</p>
      <PathScope :sel="spotOrPlace" />
      <div v-if="spotOrPlace.k === undefined && !pointOwners.length || pointOwners.length === 1" class="grid">
        <label>On</label>
        <select :value="markOn(spotOrPlace)" title="On a placed thing it moves and turns with it (Ctrl P / Alt P); it stays where it is" @change="setOn(spotOrPlace, $event)">
          <option value="">(the scene's own)</option>
          <option v-for="(it, j) in state.scene.layout || []" :key="j" :value="j">{{ it.name || it.asset }}</option>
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
            <button v-if="resolved.raw.node" class="btn small" title="Pick that walking point" @click="select({ kind: isPlace(resolved.raw.node) ? 'place' : 'node', name: resolved.raw.node })"><Icon name="corner-left-up" /></button>
          </span>
          <template v-if="resolved.raw.act"><label>Does</label><code>{{ resolved.raw.act }}</code></template>
          <template v-if="usedBy.length">
            <label>Steps</label>
            <span class="inline"><button v-for="u in usedBy" :key="u.label" class="btn small" title="Pick that step" @click="select({ kind: 'route', key: u.key, j: u.j })"><Icon name="pause" /> {{ u.label }}</button></span>
          </template>
        </div>
        <p v-if="!resolved.raw.node" class="hint pad"><Icon name="warning" /> Not on the walking network: nobody walks here from another spot (only by a go step of their own). Give it a walking point.</p>
      </template>
      <!-- a place: it can be a point of the walking network too -->
      <template v-if="placeLinks">
        <h2>Walking · {{ placeLinks.length ? `linked to ${placeLinks.length}` : "not a walking point" }}</h2>
        <div v-for="n in placeLinks" :key="n" class="link-row">
          <button class="name" @click="select({ kind: isPlace(n) ? 'place' : 'node', name: n })"><Icon :name="isPlace(n) ? 'map-pin' : 'dot'" /> {{ n }}</button>
          <button class="x" title="Unlink" @click="A.unlinkNodes(spotOrPlace.name, n)"><Icon name="x" /></button>
        </div>
        <div class="pad row2">
          <button class="btn small" :class="{ on: state.linking }" title="Then click a walking point (or another place) in the view: people can walk between them" @click="state.linking = spotOrPlace.name"><Icon name="link" /> Link: click one</button>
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
          <div v-for="(v, k) in o.pts" :key="k" class="pt" :class="{ on: spotOrPlace.owner === o.owner && spotOrPlace.k === k }" @click="select({ kind: 'place', name: spotOrPlace.name, owner: o.owner, k })">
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

    <!-- the timeline's track, clip or key -->
    <TimelineProps v-else-if="['track', 'clip', 'tkey', 'marker'].includes(sel?.kind)" />

    <!-- something a plugin picks: its part (docs/plugins.md) -->
    <component :is="componentOf(pickedPart.entry)" v-else-if="pickedPart" :key="pickedPart.plugin + sel.kind" />

    <!-- an animation -->
    <component :is="componentOf(docPart, 'inspector')" v-else-if="docPart?.inspector && state.scene" :key="state.doc" />

    <!-- a material -->
    <MaterialProps v-else-if="state.doc === 'material' && state.scene" />

    <!-- a character -->
    <template v-else-if="state.doc === 'character' && state.scene">
      <h2><Badge :of="state.scene" kind="character" /> {{ state.scene.label }} <small class="kind">{{ isCast(state.scene.id) ? "one of the cast" : "a character" }}</small></h2>
      <div class="grid">
        <label>Id</label><code :title="`a scene's local is them with look: &quot;@${state.scene.id}&quot;`">@{{ state.scene.id }}</code>
        <label>Name</label><input type="text" :value="state.scene.label" @change="A.setSceneProp('label', $event.target.value)">
        <label>Badge</label><BadgeField :of="state.scene" kind="character" :title="`A badge for ${state.scene.label}`" @change="A.setBadge($event)" />
      </div>
      <p v-if="isCast(state.scene.id)" class="hint pad">The app's {{ state.scene.label }}: this is their look until it's changed in the app (each phone can dress them its own way).</p>
      <h2>Their look <button class="btn small dice" title="Another outfit (the same animal)" @click="A.randomOutfit()"><Icon name="dices" /></button></h2>
      <div class="grid">
        <label>Animal</label>
        <select :value="look.animal" @change="A.setLook({ animal: $event.target.value })">
          <option v-for="a in ANIMALS" :key="a.id" :value="a.id">{{ a.emoji }} {{ a.label }}</option>
        </select>
        <label>Fur</label>
        <span class="swatches">
          <button v-for="c in animalOf(look.animal).furs" :key="c" class="sw" :class="{ on: c === look.fur }" :style="{ background: c }" :title="c" @click="A.setLook({ fur: c })" />
          <input type="color" :value="look.fur" @change="A.setLook({ fur: $event.target.value.toUpperCase() })">
        </span>
        <label>Top</label>
        <select :value="look.top" @change="A.setLook({ top: $event.target.value })">
          <option v-for="t in TOPS" :key="t.id" :value="t.id">{{ t.emoji }} {{ t.label }}{{ t.fun ? " (a costume)" : "" }}</option>
        </select>
        <span />
        <span class="swatches">
          <button v-for="c in TOP_COLORS" :key="c" class="sw" :class="{ on: c === look.topColor }" :style="{ background: c }" :title="c" @click="A.setLook({ topColor: c })" />
          <input type="color" :value="look.topColor" @change="A.setLook({ topColor: $event.target.value.toUpperCase() })">
        </span>
        <label>Trousers</label>
        <select :value="look.pants" @change="A.setLook({ pants: $event.target.value })">
          <option v-for="t in PANTS" :key="t.id" :value="t.id">{{ t.emoji }} {{ t.label }}</option>
        </select>
        <span />
        <span class="swatches">
          <button v-for="c in PANTS_COLORS" :key="c" class="sw" :class="{ on: c === look.pantsColor }" :style="{ background: c }" :title="c" @click="A.setLook({ pantsColor: c })" />
          <input type="color" :value="look.pantsColor" @change="A.setLook({ pantsColor: $event.target.value.toUpperCase() })">
        </span>
        <label>Hat</label>
        <select :value="look.hat" @change="A.setLook({ hat: $event.target.value })">
          <option value="none">— none</option>
          <option v-for="t in HATS" :key="t.id" :value="t.id">{{ badgeText(t) }} {{ t.label }}</option>
        </select>
        <label>Extra</label>
        <select :value="look.acc" @change="A.setLook({ acc: $event.target.value })">
          <option value="none">— none</option>
          <option v-for="t in ACCS" :key="t.id" :value="t.id">{{ badgeText(t) }} {{ t.label }}</option>
        </select>
        <template v-if="state.scene.book">
          <label>Their book</label><input type="color" :value="state.scene.book" @change="A.setSceneProp('book', $event.target.value.toUpperCase())">
        </template>
      </div>
      <p class="hint pad">Or click a piece of clothing in the wardrobe below. The wardrobe's things are made in code (engine/content/wardrobe/); a thing to wear can also be an asset (<Icon name="puzzle" /> Assets: Worn).</p>
    </template>

    <!-- an asset of the library -->
    <template v-else-if="state.doc === 'asset' && state.scene">
      <h2><Badge :of="state.scene" kind="asset" /> The asset</h2>
      <div class="grid">
        <label>Id</label><code>{{ state.scene.id }}</code>
        <label>Name</label><input type="text" :value="state.scene.label" @change="A.setSceneProp('label', $event.target.value)">
        <label>Badge</label><BadgeField :of="state.scene" kind="asset" :title="`A badge for ${state.scene.label}`" @change="A.setBadge($event)" />
        <label>Shelf</label>
        <select :value="state.scene.group || 'made'" title="where the library shows it" @change="A.setSceneProp('group', $event.target.value === 'made' ? undefined : $event.target.value)">
          <option v-for="g in [...new Set([...ASSET_GROUPS, state.scene.group || 'made'])]" :key="g">{{ g }}</option>
        </select>
        <label>Worn</label>
        <select :value="state.scene.wear || ''" title="worn by the characters: 0, 0, 0 is where they wear it" @change="A.setSceneProp('wear', $event.target.value)">
          <option v-for="(t, w) in WEAR" :key="w" :value="w">{{ plainLabel(t) }}</option>
        </select>
        <label>Stretch</label><input type="checkbox" class="check" :checked="!!state.scene.stretch" title="where it's placed it can be made wider, taller or deeper on its own" @change="A.setSceneProp('stretch', $event.target.checked || undefined)">
      </div>
      <h2>Colour settings · {{ colorSettings.length }} <button class="btn small add" title="A new colour setting; then a part's Colour (or Tint) can be it" @click="addSetting('color')"><Icon name="plus" /></button></h2>
      <div v-for="[id, d] in colorSettings" :key="id" class="setting">
        <input type="color" :value="d.default" title="its colour unless a placed copy says otherwise" @change="A.setSetting(id, { default: $event.target.value.toUpperCase() })">
        <input type="text" :value="d.label" :title="id" @change="A.setSetting(id, { label: $event.target.value.trim() || id })">
        <button class="x" title="Not a setting any more: its parts keep the colour" @click="A.removeSetting(id)"><Icon name="x" /></button>
      </div>
      <p class="hint pad"><template v-if="colorSettings.length">Each copy placed in a scene can have its own.</template><template v-else>None yet: <Icon name="plus" /> here (then pick it in a part's Colour), or pick a part and <Icon name="settings" /> Setting next to its colour: every part of that colour joins it.</template> Every asset also gets a Size where it's placed.</p>
      <h2>Material settings · {{ materialSettings.length }} <button class="btn small add" title="A new material setting; then a part's Material can be it" @click="addSetting('material')"><Icon name="plus" /></button></h2>
      <template v-if="materialSettings.length">
        <div v-for="[id, d] in materialSettings" :key="id" class="setting">
          <MaterialPick class="grow" :value="d.default" :none="null" title="what it's made of unless a placed copy says otherwise" @pick="(v) => A.setSetting(id, { default: v })" />
          <input type="text" :value="d.label" :title="id" @change="A.setSetting(id, { label: $event.target.value.trim() || id })">
          <button class="x" title="Not a setting any more: its parts keep the material" @click="A.removeSetting(id)"><Icon name="x" /></button>
        </div>
      </template>
      <p v-else class="hint pad">None yet: <Icon name="plus" /> here, or pick a part made of a material and <Icon name="settings" /> next to it. Each placed copy can then be made of another (a sofa in linen or wool).</p>
      <h2>Animations · {{ anims.length }}</h2>
      <div class="anims">
        <div class="anim" :class="{ on: !state.anim }">
          <button class="pick" title="Nothing moves" @click="A.showAnimation(null)"><Icon name="cuboid" /> Still</button>
          <button class="star" :class="{ on: !placedAnim }" title="Where it's placed it stays still (unless the place says otherwise)" @click="A.setDefaultAnimation(null)"><Icon :name="placedAnim ? 'star' : 'star'" /></button>
        </div>
        <div v-for="[n, a] in anims" :key="n" class="anim" :class="{ on: state.anim === n }">
          <button class="pick" :title="a.loop === false ? 'Plays once' : 'Over and over'" @click="A.showAnimation(n)"><Icon :name="a.loop === false ? 'play' : 'repeat'" /> {{ n }}</button>
          <button class="star" :class="{ on: placedAnim === n }" title="What it plays where it's placed (unless the place says otherwise)" @click="A.setDefaultAnimation(n)"><Icon :name="placedAnim === n ? 'star' : 'star'" /></button>
        </div>
      </div>
      <div class="actions"><button class="btn small" @click="A.addAnimation()"><Icon name="plus" /> New animation</button></div>
      <template v-if="anim">
        <div class="grid">
          <label>Name</label><input type="text" :value="state.anim" @change="renameAnim">
          <label>Plays</label>
          <select :value="anim.loop === false ? 'once' : 'loop'" @change="A.setAnimation(state.anim, { loop: $event.target.value === 'loop' ? undefined : false }, 'loops or once')">
            <option value="loop">over and over</option>
            <option value="once">once</option>
          </select>
          <template v-if="anim.loop === false">
            <label>Then</label>
            <select :value="anim.end || 'hold'" @change="A.setAnimation(state.anim, { end: $event.target.value === 'still' ? 'still' : undefined }, 'what it does at its end')">
              <option value="hold">stays like that</option>
              <option value="still">goes back to still</option>
            </select>
          </template>
          <label>Length</label><span class="inline"><input type="number" min="0.1" step="0.1" :value="animationLength(anim)" @change="A.setAnimation(state.anim, { length: Math.max(0.1, num($event) || 2) }, 'its length')"> s</span>
        </div>
        <h2>Moves on its own · {{ (anim.motions || []).length }}</h2>
        <div v-for="(m, j) in anim.motions || []" :key="j" class="motion">
          <template v-if="kindOf(m)">
            <select :value="[].concat(m.what)[0]" title="what it moves" @change="A.setMotion(state.anim, j, { what: $event.target.value }, 'what it moves')">
              <option v-for="n in [...new Set([...targetNames, ...[].concat(m.what)])]" :key="n">{{ n }}</option>
            </select>
            <select :value="kindOf(m)" @change="setMotionKind(j, m, $event.target.value)">
              <option v-for="(t, k) in MOTION_KINDS" :key="k" :value="k">{{ t }}</option>
            </select>
            <input type="number" step="0.1" :value="m.speed ?? 1" title="how fast (once round: 6.3)" @change="A.setMotion(state.anim, j, { speed: num($event) }, 'how fast')">
            <input v-if="m.wave" type="number" step="0.01" :value="m.by ?? 0.1" title="how far: metres, a turn in radians, times its size, or how bright" @change="A.setMotion(state.anim, j, { by: num($event) }, 'how far')">
          </template>
          <code v-else :title="JSON.stringify(m)">{{ [].concat(m.what).join(", ") }}: {{ motionText(m) }}</code>
          <button class="x" title="Take it out" @click="A.removeMotion(state.anim, j)"><Icon name="x" /></button>
        </div>
        <select v-if="targetNames.length" class="add-motion" @change="newMotion">
          <option value="">Something that moves on its own…</option>
          <option v-for="n in targetNames" :key="n" :value="n">{{ n }}</option>
        </select>
        <p class="hint pad">The timeline below: keys that move its named parts and groups at given moments. Moving on its own: round and round (a fan's blades, a flame), with the keys. <Icon name="star" />: what it plays where it's placed.{{ targetNames.length ? "" : " To move a part, give it a name first (click it: Name)." }}</p>
        <div class="actions">
          <button class="btn small" @click="A.copyAnimation(state.anim)"><Icon name="copy" /> Copy</button>
          <button class="btn small danger" @click="A.removeAnimation(state.anim)"><Icon name="trash" /> Delete</button>
        </div>
      </template>
      <div class="actions">
        <label class="btn" title="A model from another program (Blender…): .glb, .gltf (one file) or .obj; a part per colour"><Icon name="download" /> Import a model…
          <input type="file" accept=".glb,.gltf,.obj" hidden @change="(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) A.importModel(f); }">
        </label>
      </div>
      <p class="hint pad">0, 0, 0 is where it stands (the middle of its footprint, on the floor); the blue arrow is its front. Shapes and meshes from the library below; click a part to change it, <kbd>Tab</kbd> on a mesh edits its shape.{{ state.scene.wear ? " Worn: it's shown here on its own, at where it's worn." : "" }}</p>
    </template>

    <!-- the scene -->
    <template v-else-if="state.scene">
      <h2><Badge :of="state.scene" kind="scene" /> The scene</h2>
      <div class="grid">
        <label>Id</label><code>{{ state.scene.id }}</code>
        <label>Name</label><input type="text" :value="state.scene.label" @change="A.setSceneProp('label', $event.target.value)">
        <label>Badge</label><BadgeField :of="state.scene" kind="scene" :title="`A badge for ${state.scene.label}`" @change="A.setBadge($event)" />
      </div>
      <h2>About</h2>
      <div class="pad"><textarea rows="3" :value="state.scene.about" @change="A.setSceneProp('about', $event.target.value)" /></div>
      <template v-if="state.scene.ground">
        <h2>Ground</h2>
        <div class="grid">
          <label>Shape</label>
          <select :value="state.scene.ground.shape || 'disc'" @change="A.setSceneProp('ground', { ...state.scene.ground, shape: $event.target.value })">
            <option v-for="sh in ['disc', 'hex', 'blob', 'square', 'long']" :key="sh">{{ sh }}</option>
          </select>
          <label>Material</label>
          <MaterialPick :value="state.scene.ground.material || ''" none="— none: a colour" @pick="setGroundMaterial" />
          <label>{{ state.scene.ground.material ? "Tint" : "Colour" }}</label>
          <input type="color" :value="state.scene.ground.color || '#8FBF6A'" @change="A.setSceneProp('ground', { ...state.scene.ground, color: $event.target.value.toUpperCase() })">
        </div>
      </template>
      <p class="hint pad">Click something in the view or the list to change it; pick something in the library (the Library key, on the left of this panel) to place it.</p>
      <template v-if="problems.length">
        <h2><Icon name="warning" /> Problems · {{ problems.length }}</h2>
        <p v-for="(p, k) in problems" :key="k" class="problem" :class="{ warn: p.warn }"><code>{{ p.path || "the file" }}</code> {{ p.message }}</p>
      </template>
      <p v-else class="hint pad ok"><Icon name="check" /> Nothing that doesn't add up.</p>
    </template>
  </div>
  </aside>
</template>

<style scoped>
.props { display: flex; overflow: hidden; }
/* the rail: round keys, the one in use a light cap with its light on under it */
.side { width: 54px; flex: none; display: flex; flex-direction: column; align-items: center; gap: 12px; padding-top: 12px; border-right: 1px solid var(--line); }
.rk { display: grid; justify-items: center; gap: 5px; }
.side button { display: grid; place-items: center; width: 36px; height: 36px; border: 0; border-radius: 50%; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.side button:hover:not(:disabled) { filter: brightness(1.1); }
.side button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.side button:disabled { opacity: .35; cursor: default; }
.rk i { width: 5px; height: 5px; border-radius: 50%; background: var(--line-2); }
.rk i.lit { background: var(--active); box-shadow: 0 0 6px var(--active); }
.body { flex: 1; min-width: 0; overflow: auto; padding-bottom: 20px; }
.knobrow { padding-top: 4px; padding-bottom: 4px; }
.lib { flex: 1; min-width: 0; }
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 4px 8px; align-items: center; padding: 2px 10px; }
.grid.xyz { grid-template-columns: 22px 1fr 44px 1fr; }
.grid.vec { grid-template-columns: 50px repeat(3, 1fr); }
.grid.vec b { font-size: 11px; color: var(--ink-2); text-align: center; }
.grid label { font-weight: 500; font-size: 11px; color: var(--ink-2); }
.check { justify-self: start; }
.pad { padding: 0 12px; margin: 6px 0; }
.carried { margin: 2px 12px; font-size: 12px; }
.actions { display: flex; gap: 8px; padding: 14px 12px 0; flex-wrap: wrap; }
.inline { display: flex; gap: 6px; align-items: center; }
.inline select { flex: 1; min-width: 0; }
.inline input[type=range] { flex: 1; min-width: 0; }
.inline input.round { width: 64px; flex: none; }
.btn.small { padding: 2px 8px; font-size: 12px; white-space: nowrap; }
.row { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 3px 12px; cursor: pointer; }
.row:hover { background: var(--panel-2); }
.add { width: 100%; margin-top: 6px; }
.swatches { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.sw { width: 18px; height: 18px; border-radius: 50%; border: 1px solid rgba(0,0,0,.18); cursor: pointer; padding: 0; }
.sw.on { outline: 2px solid var(--accent); outline-offset: 1px; }
.swatches input[type=color] { width: 30px; height: 22px; padding: 0; }
.dice { float: right; text-transform: none; }
.inline select.from { flex: 0 0 96px; }
.inline select.from:only-child, .inline select.from:has(+ button) { flex: 1; }
.setting { display: flex; gap: 6px; align-items: center; padding: 2px 12px; }
.setting input[type=color] { width: 40px; flex: none; }
.setting input[type=text] { flex: 1; min-width: 0; }
.setting .grow { flex: 1.4; }
h2 .add { float: right; text-transform: none; padding: 0 7px; }
.setting .x { border: 0; background: none; color: var(--ink-2); cursor: pointer; }
.anims { display: flex; flex-direction: column; gap: 2px; padding: 0 12px; }
.anim { display: flex; align-items: center; border-radius: 6px; }
.anim.on { background: var(--accent-soft); }
.anim .pick { flex: 1; text-align: left; border: 0; background: none; padding: 3px 6px; cursor: pointer; font-weight: 600; }
.anim.on .pick { color: var(--accent); }
.anim .star { border: 0; background: none; cursor: pointer; opacity: 0.45; }
.anim .star.on { opacity: 1; }
.motion { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; padding: 4px 12px; border-bottom: 1px solid var(--line); }
.motion select { flex: 1 1 40%; min-width: 0; }
.motion input { flex: 1 1 25%; min-width: 0; }
.motion code { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.motion .x { border: 0; background: none; color: var(--ink-2); cursor: pointer; }
.add-motion { margin: 4px 12px; width: calc(100% - 24px); }
.room { font-size: 11px; font-weight: 700; color: var(--ink-2); padding: 6px 12px 2px; }
.pt { display: flex; gap: 6px; align-items: center; margin: 0 12px; padding: 2px 6px; border-radius: 6px; font-size: 12px; cursor: pointer; }
.pt:hover { background: var(--panel-2); }
.pt.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.pt b { width: 16px; color: var(--ink-2); }
.pt span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt button { border: 0; background: none; cursor: pointer; color: var(--ink-2); padding: 0 3px; }
.problem { margin: 3px 12px; font-size: 12px; color: var(--red); }
.problem.warn { color: var(--ink-2); }
.ok { color: var(--good); }
.value { margin: 6px 12px; padding: 8px; background: var(--panel-2); border-radius: 4px; font: 12px ui-monospace, Consolas, monospace; white-space: pre-wrap; word-break: break-all; }
.link-row { display: flex; align-items: center; padding: 0 12px; }
.link-row .name { flex: 1; text-align: left; border: 0; background: none; padding: 3px 0; cursor: pointer; }
.link-row .name:hover { color: var(--accent); }
.link-row .x { border: 0; background: none; color: var(--ink-2); cursor: pointer; }
.row2 { display: flex; gap: 6px; align-items: center; }
.row2 select { flex: 1; min-width: 0; }
</style>
