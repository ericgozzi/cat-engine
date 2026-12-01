<script setup>
// A material being edited (:palette: Materials): its colour, its finish (how rough, how metal, how see-through, a glow), its
// pattern (wood grain, tiles, stripes… how big one repeat is, its second colour, which way it goes, how deep: relief),
// its pictures (a colour, a normal and a roughness image from content/textures/), the light the preview is under (an
// HDRI), and what's made
// of it: the assets and scenes (click one to open it). Every change is saved at once, and everything made of it changes.
import { computed, ref, watch, onUnmounted } from "vue";
import { plainLabel } from "../icons.js";
import { state, open, change } from "../store.js";
import * as A from "../actions.js";
import * as api from "../api.js";
import BadgeField from "./BadgeField.vue";
import { LIBRARY, FINISHES, FINISH_INFO, FINISH_KEYS, PATTERNS, MATERIAL_GROUPS, HDRIS, materialSwatch, darkerOf } from "@engine/index.js";
import { view } from "../viewapi.js";
import { applyWorkspace } from "../workspaces.js";

const m = computed(() => state.scene);
const pattern = computed(() => m.value?.pattern || null);
const kind = computed(() => pattern.value?.kind || "none");
// the finish's own numbers (engine/core/parts.js), shown until a number of its own is set
const FINISH_DEFAULTS = { matte: { rough: 0.82, metal: 0 }, shiny: { rough: 0.35, metal: 0 }, metal: { rough: 0.3, metal: 0.7 }, glass: { rough: 0.1, metal: 0, opacity: 0.45 }, glow: { rough: 0.8, metal: 0 },
  velvet: { rough: 0.92, metal: 0 }, glazed: { rough: 0.5, metal: 0 }, clear: { rough: 0.04, metal: 0 }, bubble: { rough: 0.03, metal: 0 }, brushed: { rough: 0.38, metal: 0.8 }, toon: { rough: 0.82, metal: 0 } };
const finish = computed(() => m.value?.finish || "matte");
const ownKeys = computed(() => Object.entries(FINISH_INFO[finish.value]?.keys || {}));
const toon = computed(() => finish.value === "toon");
const shown = (k, fallback) => m.value?.[k] ?? FINISH_DEFAULTS[m.value?.finish || "matte"]?.[k] ?? fallback;
const pictureIn = ref(0);   // (a picture loaded: its swatch again)
const onPicture = () => pictureIn.value++;
addEventListener("cat-engine:picture", onPicture);
onUnmounted(() => removeEventListener("cat-engine:picture", onPicture));
const swatch = computed(() => (state.version, pictureIn.value, m.value ? materialSwatch(m.value, 120) : ""));

const set = (key, value) => A.setSceneProp(key, value);
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : undefined; };
// a new finish: its own numbers go (the finish's are what it means)
const setFinish = (f) => change(`finish ${f}`, (s) => {
  for (const k of FINISH_KEYS) if (k !== "finish") delete s[k];
  if (f === "matte") delete s.finish; else s.finish = f;
});
const setPattern = (patch) => {
  const next = { ...(pattern.value || { size: 0.3 }), ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  set("pattern", !next.kind || next.kind === "none" ? undefined : next);
};
// how big one repeat is, by kind (a new pattern starts at that)
const SIZES = { grain: 0.3, planks: 0.8, tiles: 0.15, bricks: 0.5, stripes: 0.12, checks: 0.06, dots: 0.08, weave: 0.04, speckle: 0.2 };
const setKind = (k) => setPattern({ kind: k, size: k === kind.value ? pattern.value?.size : SIZES[k] });

// what's made of it: the assets (here already) and the scenes (read from their files)
const ref_ = computed(() => `"@${m.value?.id}"`);
const assets = computed(() => (state.version, m.value ? LIBRARY.filter((a) => JSON.stringify(a).includes(ref_.value)) : []));
const scenes = ref([]);
watch(() => m.value?.id, async (id) => {
  scenes.value = [];
  if (!id) return;
  const found = [];
  for (const s of state.scenes) {
    const json = await api.readFile(s.file).catch(() => null);
    if (json && JSON.stringify(json).includes(`"@${id}"`)) found.push(s);
  }
  if (m.value?.id === id) scenes.value = found;
}, { immediate: true });
const fileOf = (a) => state.assets.find((x) => x.id === a.id)?.file;

// its pictures (content/textures/: the project's)
const pictures = ref([]);
watch(() => m.value?.id, async () => { try { pictures.value = await api.getTextures(); } catch { pictures.value = []; } }, { immediate: true });
const image = computed(() => m.value?.image || {});
const PICTURE_KINDS = [["color", "Colour", "what it looks like (the colour tints it: white leaves it as it is)"], ["normal", "Bumps", "a normal map: its little hills and dips"], ["rough", "Rough", "a roughness map: white rough, black shiny"]];
function setImage(patch) {
  const next = { ...image.value, ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined || next[k] === "") delete next[k];
  set("image", next.color || next.normal || next.rough ? next : undefined);
}
function pickPicture(k, e) {
  const v = e.target.value;
  if (v === "@file") {
    const p = prompt("The picture, from the project's folder (.png, .jpg, .webp)", "content/textures/")?.trim();
    if (p) setImage({ [k]: p }); else e.target.value = image.value[k] || "";
    return;
  }
  setImage({ [k]: v || undefined });
  if (k === "color" && v && !image.value.color && (m.value.color || "#C8B8A0") !== "#FFFFFF" && confirm("Its colour white, so the picture shows as it is? (Its colour tints the picture.)")) set("color", "#FFFFFF");
}
const isOther = (k) => !!image.value[k] && !pictures.value.some((p) => p.file === image.value[k]);
// the preview's light all round (not saved: the view's)
const previewLight = ref("studio");
watch(previewLight, (id) => view.vp?.setPreviewLight?.(id));
</script>

<template>
  <template v-if="m">
    <h2><Badge :of="m" kind="material" /> {{ m.label }} <small class="kind">a material</small></h2>
    <div class="preview"><img :src="swatch" alt=""><p class="hint">A part made of it: <code>"material": "@{{ m.id }}"</code>. A colour of the part's own tints it.</p></div>
    <div class="grid">
      <label>Id</label><code>@{{ m.id }}</code>
      <label>Name</label><input type="text" :value="m.label" @change="set('label', $event.target.value)">
      <label>Badge</label><BadgeField :of="m" kind="material" :title="`A badge for ${m.label}`" @change="A.setBadge($event)" />
      <label>Shelf</label>
      <select :value="m.group || 'made'" title="where the palettes show it" @change="set('group', $event.target.value === 'made' ? undefined : $event.target.value)">
        <option v-for="(t, g) in MATERIAL_GROUPS" :key="g" :value="g">{{ plainLabel(t) }}</option>
      </select>
    </div>
    <h2>Colour · finish</h2>
    <div class="grid">
      <label>Colour</label><input type="color" :value="m.color || '#C8B8A0'" @change="set('color', $event.target.value.toUpperCase())">
      <label>Finish</label>
      <select :value="m.finish || 'matte'" @change="setFinish($event.target.value)">
        <option v-for="f in FINISHES" :key="f" :value="f">{{ FINISH_INFO[f].label }}: {{ FINISH_INFO[f].note }}</option>
      </select>
      <template v-for="[k, K] in ownKeys" :key="k">
        <label>{{ K.label }}</label>
        <span class="inline">
          <input type="range" :min="K.min" :max="K.max" :step="K.step || 0.01" :value="m[k] ?? K.d" :aria-label="K.label" @change="set(k, num($event) === K.d ? undefined : num($event))">
          <b>{{ m[k] ?? K.d }}{{ K.unit || "" }}</b>
        </span>
      </template>
      <template v-if="!toon">
      <label title="0: like a mirror · 1: like chalk">Rough</label>
      <span class="inline">
        <input type="range" min="0" max="1" step="0.01" :value="shown('rough', 0.82)" @change="set('rough', num($event))">
        <b>{{ shown("rough", 0.82) }}</b>
      </span>
      <label title="0: paint, wood, fabric · 1: bare metal">Metal</label>
      <span class="inline">
        <input type="range" min="0" max="1" step="0.01" :value="shown('metal', 0)" @change="set('metal', num($event))">
        <b>{{ shown("metal", 0) }}</b>
      </span>
      </template>
      <label title="1: solid · less: see-through">Solid</label>
      <span class="inline">
        <input type="range" min="0.05" max="1" step="0.01" :value="shown('opacity', 1)" @change="set('opacity', num($event) >= 1 ? undefined : num($event))">
        <b>{{ shown("opacity", 1) }}</b>
      </span>
      <template v-if="m.finish === 'glow'">
        <label>Glows</label><input type="color" :value="m.emissive || m.color || '#FFE3A8'" title="the colour it glows (at night more)" @change="set('emissive', $event.target.value.toUpperCase())">
      </template>
    </div>
    <div class="actions"><button v-if="FINISH_KEYS.some((k) => k !== 'finish' && m[k] !== undefined)" class="btn small" title="The finish's own numbers again" @click="setFinish(m.finish || 'matte')"><Icon name="rotate-ccw" /> Just the finish</button></div>
    <h2>Pattern</h2>
    <div class="grid">
      <label>Kind</label>
      <select :value="kind" @change="setKind($event.target.value)">
        <option v-for="(t, k) in PATTERNS" :key="k" :value="k">{{ plainLabel(t) }}</option>
      </select>
      <template v-if="kind !== 'none'">
        <label title="metres: how much one repeat of it covers">Size</label>
        <span class="inline"><input type="number" min="0.01" step="0.01" :value="pattern.size ?? 0.3" @change="setPattern({ size: Math.max(0.01, num($event) || 0.3) })"> m</span>
        <label>Lines</label>
        <span class="inline">
          <input type="color" :value="pattern.color2 || darkerOf(m.color || '#C8B8A0', kind)" title="the second colour: the lines, the grout, the other squares, the dots" @change="setPattern({ color2: $event.target.value.toUpperCase() })">
          <button v-if="pattern.color2" class="btn small" title="A bit darker than its colour (it follows a tint)" @click="setPattern({ color2: undefined })"><Icon name="rotate-ccw" /> Darker</button>
          <small v-else class="hint">a bit darker: follows a tint</small>
        </span>
        <label>Way</label>
        <select :value="pattern.turn || 0" @change="setPattern({ turn: Number($event.target.value) || undefined })">
          <option :value="0">along x</option>
          <option :value="90">turned 90°</option>
        </select>
        <label title="How deep the pattern is: its lines, grout and flecks lower and rougher (0: flat)">Relief</label>
        <span class="inline">
          <input type="range" min="0" max="1" step="0.05" :value="m.relief ?? 0" aria-label="Relief" @change="set('relief', num($event) || undefined)">
          <b>{{ m.relief ?? 0 }}</b>
        </span>
      </template>
    </div>
    <p class="hint pad">The pattern is drawn in metres: a big table and a little stool get the same grain. With its own second colour, a tint changes only the first one.</p>
    <h2>Nodes <small class="kind">{{ m.nodes ? `a graph of ${m.nodes.boxes?.length || 0} boxes` : "none" }}</small></h2>
    <div class="actions">
      <button class="btn small" title="Its graph under the preview: the Nodes workspace" @click="applyWorkspace('nodes')"><Icon name="workflow" /> {{ m.nodes ? "Edit its graph" : "Use nodes…" }}</button>
    </div>
    <h2>Pictures <small class="kind">from content/textures/</small></h2>
    <div class="grid">
      <template v-for="[k, label, tip] in PICTURE_KINDS" :key="k">
        <label :title="tip">{{ label }}</label>
        <select :value="isOther(k) ? '@this' : image[k] || ''" :aria-label="`The ${label} picture`" @change="pickPicture(k, $event)">
          <option value="">None</option>
          <option v-for="p in pictures" :key="p.file" :value="p.file">{{ p.id }}</option>
          <option v-if="isOther(k)" value="@this">{{ image[k] }}</option>
          <option value="@file">A file…</option>
        </select>
      </template>
      <template v-if="image.color || image.normal || image.rough">
        <label title="metres: how much one picture covers">Size</label>
        <span class="inline"><input type="number" min="0.01" step="0.05" :value="image.size ?? 1" @change="setImage({ size: num($event) === 1 ? undefined : Math.max(0.01, num($event) || 1) })"> m</span>
      </template>
    </div>
    <p v-if="!pictures.length" class="hint pad">Put .png, .jpg or .webp pictures in the project's <code>content/textures/</code> to use them here.</p>
    <h2>Preview</h2>
    <div class="grid">
      <label title="The light all round the preview (an HDRI; not saved)">Light</label>
      <select v-model="previewLight" aria-label="The preview's light">
        <option v-for="h in HDRIS" :key="h.id" :value="h.id">{{ h.label }}</option>
      </select>
    </div>
    <h2>Made of it · {{ assets.length + scenes.length }}</h2>
    <button v-for="a in assets" :key="a.id" class="row" :disabled="!fileOf(a)" @click="open(fileOf(a))"><Badge :of="a" kind="asset" /> {{ a.label }} <small>an asset</small></button>
    <button v-for="s in scenes" :key="s.file" class="row" @click="open(s.file)"><Badge :of="s" kind="scene" /> {{ s.label }} <small>a scene</small></button>
    <p v-if="!assets.length && !scenes.length" class="hint pad">Nothing yet. In <Icon name="puzzle" /> Assets: pick it in the library below the view (<Icon name="palette" /> Materials) and click parts; or a part's Material. In a scene: a room's floor, the walls, the ground.</p>
  </template>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.preview { display: flex; gap: 12px; align-items: center; padding: 0 12px 8px; }
.preview img { width: 72px; height: 72px; flex: none; }
.preview p { margin: 0; font-size: 12px; }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 4px 8px; align-items: center; padding: 0 12px; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.inline { display: flex; gap: 6px; align-items: center; }
.inline input[type=range] { flex: 1; min-width: 0; }
.inline b { width: 34px; font-size: 12px; text-align: right; font-weight: 600; }
.inline small { font-size: 11px; }
.pad { padding: 0 12px; margin: 6px 0; }
.actions { display: flex; gap: 8px; padding: 6px 12px 0; }
.btn.small { padding: 2px 8px; font-size: 12px; white-space: nowrap; }
.row { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 3px 12px; cursor: pointer; }
.row:hover { background: var(--panel-2); }
.row small { color: var(--ink-2); }
</style>
