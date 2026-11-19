<script setup>
// The library, in the inspector (its rail's Library key): to place things, pick one, then click in the view where it
// goes (Esc stops); the materials: pick one, then click parts to make them of it (Esc stops). A material, a character,
// an animation open: the others of their kind (click one to open it), the wardrobe (click: they wear it).
// Each thing on a little screen; the keys at the top show one kind of thing at a time.
import { computed, ref } from "vue";
import { state, select } from "../store.js";
import { LIBRARY, ANIMALS, TOPS, PANTS, HATS, ACCS, normalizeLook } from "@engine/index.js";
import { NEW_SHAPES, NEW_MESHES, sharedMeshes, setLook } from "../actions.js";
import { MOVE_LIST, MATERIAL_LIST, MATERIAL_GROUPS, materialSwatch } from "@engine/index.js";
import { open, moveFile } from "../store.js";
import { plainLabel, splitLabel } from "../icons.js";
// an animation: the others (the engine's)
const moveList = computed(() => (state.version, MOVE_LIST.filter((m) => !find.value || `${m.label} ${m.id}`.toLowerCase().includes(find.value.toLowerCase()))));
const openMove = (id) => open(moveFile(id));
// a character: what they can wear (a hat or an extra clicked again comes off)
const look = computed(() => (state.doc === "character" ? normalizeLook(state.scene?.look, state.scene?.id) : null));
const wardrobe = computed(() => [["animal", ":paw-print: Animals", ANIMALS], ["top", ":shirt: Tops", TOPS], ["pants", ":shirt: Trousers", PANTS], ["hat", ":crown: Hats", HATS], ["acc", ":sparkles: Extras", ACCS]]
  .map(([key, label, list]) => ({ key, label, items: list.filter((t) => !find.value || `${t.label} ${t.id}`.toLowerCase().includes(find.value.toLowerCase())) }))
  .filter((w) => w.items.length));
const wear = (key, id) => setLook({ [key]: (key === "hat" || key === "acc") && look.value?.[key] === id ? "none" : id }, `wears ${id}`);
// (the shared meshes: one shared here joins them; state.version, to see it)
const shared = computed(() => (state.version, sharedMeshes()));

const find = ref("");
// the kind of thing shown (a key at the top): "all", "someone", "shapes", "meshes", "materials", or a library group
const kind = ref("all");
const show = (k) => kind.value === "all" || kind.value === k;
const KINDS = computed(() => (state.doc === "scene"
  ? [["all", "All", "boxes"], ["someone", "Someone", "person"], ["shapes", "Shapes", "shapes"], ["meshes", "Meshes", "spline"], ["materials", "Materials", "palette"],
    ...Object.keys(groups.value).map((g) => [g, plainLabel(GROUPS[g] || g[0].toUpperCase() + g.slice(1)), splitLabel(GROUPS[g] || "").icon || "box"])]
  : state.doc === "asset" ? [["all", "All", "boxes"], ["shapes", "Shapes", "shapes"], ["meshes", "Meshes", "spline"], ["materials", "Materials", "palette"]] : []));
// the materials, by shelf, each with its swatch (drawn again only when it changes)
const swatches = new Map();
const swatchOf = (m) => { const k = JSON.stringify(m); if (!swatches.has(k)) swatches.set(k, materialSwatch(m, 48)); return swatches.get(k); };
const materials = computed(() => (state.version, Object.entries(MATERIAL_GROUPS)
  .map(([g, label]) => ({ g, label, items: MATERIAL_LIST.filter((m) => (m.group || "made") === g && (!find.value || `${m.label} ${m.id}`.toLowerCase().includes(find.value.toLowerCase()))) }))
  .filter((x) => x.items.length)));
const openMaterial = (id) => { const f = state.materials.find((m) => m.id === id)?.file; if (f) open(f); };
const GROUPS = { nature: ":tree: Nature", furniture: ":armchair: Furniture", home: ":house: Home", lights: ":lightbulb: Lights", people: ":smile: People", made: ":puzzle: Made" };
const groups = computed(() => {
  const g = {};
  for (const a of LIBRARY) {
    if (a.wear) continue;
    if (find.value && !`${a.label} ${a.id}`.toLowerCase().includes(find.value.toLowerCase())) continue;
    (g[a.group || "made"] ||= []).push(a);
  }
  return g;
});
// (picking one lets go of what was picked: its gizmo would be in the way of the click; a shape picked with a group
// picked goes in that group)
const pick = (id) => {
  const next = state.placing === id ? null : id;
  const into = state.sel?.kind === "group" ? state.sel.name : state.placing?.startsWith("@shape:") ? state.placeInto : null;
  select(null);
  state.placing = next;
  if (next?.startsWith("@shape:")) state.placeInto = into;
};
</script>

<template>
  <section class="library">
    <label class="find"><Icon name="search" :size="14" /><input v-model="find" type="search" :placeholder="state.doc === 'character' ? 'something to wear…' : 'a chair, a lamp…'" aria-label="Find in the library"></label>
    <div v-if="KINDS.length" class="kinds" role="group" aria-label="What kind of thing">
      <button v-for="[k, label, ic] in KINDS" :key="k" class="btn" :class="{ on: kind === k }" @click="kind = k"><Icon :name="ic" :size="13" />{{ label }}</button>
    </div>
    <!-- an animation: the others -->
    <div v-if="state.doc === 'move'" class="groups">
      <div class="group">
        <div class="glabel"><Icon name="person" /> Animations</div>
        <div class="tiles">
          <button v-for="m in moveList" :key="m.id" class="tile" :class="{ on: state.scene?.id === m.id }" :title="m.label" @click="openMove(m.id)">
            <span class="scr"><Badge :of="m" kind="move" :size="22" /></span><small>{{ m.label }}</small>
          </button>
        </div>
      </div>
    </div>
    <!-- the materials: click one to open it -->
    <div v-else-if="state.doc === 'material'" class="groups">
      <div v-for="sh in materials" :key="sh.g" class="group">
        <div class="glabel"><Label :text="sh.label" /></div>
        <div class="tiles">
          <button v-for="m in sh.items" :key="m.id" class="tile" :class="{ on: state.scene?.id === m.id }" :title="m.label" @click="openMaterial(m.id)">
            <span class="scr"><img class="sw" :src="swatchOf(m)" alt=""></span><small>{{ m.label }}</small>
          </button>
        </div>
      </div>
    </div>
    <!-- a character: the wardrobe -->
    <div v-else-if="state.doc === 'character'" class="groups">
      <div v-for="w in wardrobe" :key="w.key" class="group">
        <div class="glabel"><Label :text="w.label" /></div>
        <div class="tiles">
          <button v-for="t in w.items" :key="t.id" class="tile" :class="{ on: look?.[w.key] === t.id }" :title="t.label" @click="wear(w.key, t.id)">
            <span class="scr"><Badge :of="t" kind="asset" :size="22" /></span><small>{{ t.label }}</small>
          </button>
        </div>
      </div>
    </div>
    <div v-else class="groups">
      <div v-if="state.doc === 'scene' && show('someone')" class="group">
        <div class="glabel"><Icon name="person" /> Someone</div>
        <div class="tiles">
          <button class="tile" :class="{ on: state.placing === '@local' }" title="A local: someone who lives there (a made-up look; change what they do on the right)" @click="pick('@local')">
            <span class="scr"><Icon name="person" :size="22" /></span><small>A local</small>
          </button>
        </div>
      </div>
      <div v-if="show('shapes')" class="group">
        <div class="glabel"><Icon name="shapes" /> Shapes <small v-if="state.placeInto"><Icon name="arrow-right" /> {{ state.placeInto }}</small></div>
        <div class="tiles">
          <button v-for="sh in NEW_SHAPES" :key="sh.id" class="tile" :class="{ on: state.placing === `@shape:${sh.id}` }" :title="`${sh.label}: one of the scene's own parts (pick a group first to put it in it)`" @click="pick(`@shape:${sh.id}`)">
            <span class="scr"><Badge :of="sh" kind="mesh" :size="22" /></span><small>{{ sh.label }}</small>
          </button>
        </div>
      </div>
      <div v-if="show('meshes')" class="group">
        <div class="glabel"><Icon name="spline" /> Meshes</div>
        <div class="tiles">
          <button v-for="sh in NEW_MESHES" :key="sh.id" class="tile" :class="{ on: state.placing === `@shape:${sh.id}` }" :title="`${sh.label}: ${sh.hint} (Tab edits its shape)`" @click="pick(`@shape:${sh.id}`)">
            <span class="scr"><Badge :of="sh" kind="mesh" :size="22" /></span><small>{{ sh.label }}</small>
          </button>
          <button v-for="sh in shared" :key="sh.id" class="tile" :class="{ on: state.placing === `@shape:${sh.id}` }" :title="`${sh.label}: a shared mesh (every asset can have it)`" @click="pick(`@shape:${sh.id}`)">
            <span class="scr"><Badge :of="sh" kind="mesh" :size="22" /></span><small>{{ sh.label }}</small>
          </button>
        </div>
      </div>
      <div v-if="show('materials')" class="group">
        <div class="glabel"><Icon name="palette" /> Materials <small>then click parts</small></div>
        <div class="tiles">
          <button v-for="m in materials.flatMap((x) => x.items)" :key="m.id" class="tile" :class="{ on: state.placing === `@mat:${m.id}` }" :title="`${m.label}: click it, then the parts to make of it (Esc stops)`" @click="pick(`@mat:${m.id}`)">
            <span class="scr"><img class="sw" :src="swatchOf(m)" alt=""></span><small>{{ m.label }}</small>
          </button>
        </div>
      </div>
      <template v-for="(list, g) in state.doc === 'scene' ? groups : {}" :key="g">
        <div v-if="show(g)" class="group">
          <div class="glabel"><Label :text="GROUPS[g] || g" /></div>
          <div class="tiles">
            <button v-for="a in list" :key="a.id" class="tile" :class="{ on: state.placing === a.id }" :title="a.label" @click="pick(a.id)">
              <span class="scr"><Badge :of="a" kind="asset" :size="22" /></span><small>{{ a.label }}</small>
            </button>
          </div>
        </div>
      </template>
    </div>
    <p class="hint">{{ state.doc === "material" || state.doc === "move" ? "Click one to open it" : state.doc === "character" ? "Click one: they wear it (again: they take it off)" : state.doc === "asset" ? "Pick a shape, then click the floor or a part: it sits on what you click" : "Pick one, then click in the view where it goes" }}</p>
  </section>
</template>

<style scoped>
.library { display: flex; flex-direction: column; gap: 10px; min-height: 0; padding: 12px; overflow: auto; }
.find { display: flex; align-items: center; gap: 8px; height: 34px; padding: 0 10px; border-radius: 10px; background: var(--screen); color: var(--screen-ink-2); box-shadow: var(--screen-shadow); flex: none; }
.find input { height: 100%; padding: 0; background: none; box-shadow: none; font-family: var(--mono); outline: none; }
.kinds { display: flex; gap: 5px; flex: none; overflow-x: auto; padding: 2px 2px 6px; margin: 0 -2px; scrollbar-width: thin; }
.kinds .btn { flex: none; height: 26px; padding: 0 10px; border-radius: 13px; font-size: 11px; }
.groups { display: grid; gap: 14px; align-content: start; }
.glabel { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; color: var(--ink-2); margin-bottom: 6px; }
.glabel small { font-weight: 500; color: var(--ink-3); }
.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 6px; }
/* a thing: a little screen on a key */
.tile { display: grid; gap: 4px; padding: 4px 4px 5px; border: 0; border-radius: 10px; background: var(--key); box-shadow: var(--key-shadow); color: var(--key-ink); cursor: pointer; min-width: 0; }
.tile:hover { filter: brightness(1.08); }
.tile.on { background: var(--cap); color: var(--cap-ink); box-shadow: var(--cap-shadow); }
.scr { display: grid; place-items: center; height: 48px; border-radius: 7px; background: var(--screen); color: var(--screen-ink); box-shadow: var(--screen-shadow); }
.em { font-family: var(--emoji); font-size: 22px; line-height: 1; }
.sw { width: 30px; height: 30px; border-radius: 50%; }
.tile small { font-size: 10.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: center; }
.hint { margin: 0; font-size: 11px; color: var(--ink-3); }
</style>
