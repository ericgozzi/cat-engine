<script setup>
// The asset library, to place things: pick one, then click in the view where it goes (Esc stops). The materials: pick
// one, then click parts to make them of it (Esc stops); in 🎨 Materials, click one to open it.
import { computed, ref } from "vue";
import { state, select } from "../store.js";
import { LIBRARY, ANIMALS, TOPS, PANTS, HATS, ACCS, normalizeLook } from "@engine/index.js";
import { NEW_SHAPES, NEW_MESHES, sharedMeshes, setLook } from "../actions.js";
import { MOVE_LIST, MATERIAL_LIST, MATERIAL_GROUPS, materialSwatch } from "@engine/index.js";
import { open, moveFile } from "../store.js";
// an animation: the others (the engine's)
const moveList = computed(() => (state.version, MOVE_LIST.filter((m) => !find.value || `${m.label} ${m.id}`.toLowerCase().includes(find.value.toLowerCase()))));
const openMove = (id) => open(moveFile(id));
// a character: what they can wear (a hat or an extra clicked again comes off)
const look = computed(() => (state.doc === "character" ? normalizeLook(state.scene?.look, state.scene?.id) : null));
const wardrobe = computed(() => [["animal", "🐾 Animals", ANIMALS], ["top", "👕 Tops", TOPS], ["pants", "👖 Trousers", PANTS], ["hat", "🎩 Hats", HATS], ["acc", "✨ Extras", ACCS]]
  .map(([key, label, list]) => ({ key, label, items: list.filter((t) => !find.value || `${t.label} ${t.id}`.toLowerCase().includes(find.value.toLowerCase())) }))
  .filter((w) => w.items.length));
const wear = (key, id) => setLook({ [key]: (key === "hat" || key === "acc") && look.value?.[key] === id ? "none" : id }, `wears ${id}`);
// (the shared meshes: one shared here joins them; state.version, to see it)
const shared = computed(() => (state.version, sharedMeshes()));

const find = ref("");
// the materials, by shelf, each with its swatch (drawn again only when it changes)
const swatches = new Map();
const swatchOf = (m) => { const k = JSON.stringify(m); if (!swatches.has(k)) swatches.set(k, materialSwatch(m, 48)); return swatches.get(k); };
const materials = computed(() => (state.version, Object.entries(MATERIAL_GROUPS)
  .map(([g, label]) => ({ g, label, items: MATERIAL_LIST.filter((m) => (m.group || "made") === g && (!find.value || `${m.label} ${m.id}`.toLowerCase().includes(find.value.toLowerCase()))) }))
  .filter((x) => x.items.length)));
const openMaterial = (id) => { const f = state.materials.find((m) => m.id === id)?.file; if (f) open(f); };
const GROUPS = { nature: "🌳 Nature", furniture: "🪑 Furniture", home: "🏠 Home", lights: "💡 Lights", people: "🙂 People", made: "🧩 Made" };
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
  <section class="panel library">
    <div class="head">
      <span v-if="state.doc === 'scene' || state.doc === 'asset'" class="tabs">
        <button class="on"><Icon name="library" /> Library</button>
        <button :title="state.doc === 'asset' ? 'Its animations: what moves, when' : `The scene's timeline: who goes where and does what, when`" @click="state.bottom = 'timeline'"><Icon name="clapperboard" /> {{ state.doc === "asset" ? "Animation" : "Timeline" }}</button>
      </span>
      <h2 v-else>{{ { character: "Wardrobe", move: "Animations", asset: "Library", material: "Materials" }[state.doc] }}</h2>
      <input v-model="find" type="text" :placeholder="state.doc === 'character' ? 'Find something to wear…' : 'Find a thing…'" aria-label="Find in the library">
      <span class="hint">{{ state.doc === "material" ? "Click one to open it · ＋ New material at the top" : state.doc === "move" ? "Click one to open it · ＋ New animation at the top" : state.doc === "character" ? "Click one: they wear it (again: they take it off)" : state.doc === "asset" ? "Pick a shape, then click the floor or a part: it sits on what you click" : "Pick one, then click where it goes · the 🧩 Assets at the top make them" }}</span>
    </div>
    <!-- an animation: the others -->
    <div v-if="state.doc === 'move'" class="groups">
      <div class="group">
        <div class="glabel"><Icon name="person" /> Animations</div>
        <div class="tiles">
          <button v-for="m in moveList" :key="m.id" class="tile" :class="{ on: state.scene?.id === m.id }" :title="m.label" @click="openMove(m.id)">
            <span class="em">{{ m.emoji }}</span><small>{{ m.label }}</small>
          </button>
        </div>
      </div>
    </div>
    <!-- the materials: click one to open it -->
    <div v-else-if="state.doc === 'material'" class="groups">
      <div v-for="sh in materials" :key="sh.g" class="group">
        <div class="glabel">{{ sh.label }}</div>
        <div class="tiles">
          <button v-for="m in sh.items" :key="m.id" class="tile" :class="{ on: state.scene?.id === m.id }" :title="m.label" @click="openMaterial(m.id)">
            <img class="sw" :src="swatchOf(m)" alt=""><small>{{ m.label }}</small>
          </button>
        </div>
      </div>
    </div>
    <!-- a character: the wardrobe -->
    <div v-else-if="state.doc === 'character'" class="groups">
      <div v-for="w in wardrobe" :key="w.key" class="group">
        <div class="glabel">{{ w.label }}</div>
        <div class="tiles">
          <button v-for="t in w.items" :key="t.id" class="tile" :class="{ on: look?.[w.key] === t.id }" :title="t.label" @click="wear(w.key, t.id)">
            <span class="em">{{ t.emoji }}</span><small>{{ t.label }}</small>
          </button>
        </div>
      </div>
    </div>
    <div v-else class="groups">
      <div v-if="state.doc === 'scene'" class="group">
        <div class="glabel"><Icon name="smile" /> Someone</div>
        <div class="tiles">
          <button class="tile" :class="{ on: state.placing === '@local' }" title="A local: someone who lives there (a made-up look; change what they do on the right)" @click="pick('@local')">
            <span class="em"><Icon name="person" /></span><small>A local</small>
          </button>
        </div>
      </div>
      <div class="group">
        <div class="glabel"><Icon name="puzzle" /> Shapes <small v-if="state.placeInto"><Icon name="arrow-right" /> {{ state.placeInto }}</small></div>
        <div class="tiles">
          <button v-for="sh in NEW_SHAPES" :key="sh.id" class="tile" :class="{ on: state.placing === `@shape:${sh.id}` }" :title="`${sh.label}: one of the scene's own parts (pick a group first to put it in it)`" @click="pick(`@shape:${sh.id}`)">
            <span class="em">{{ sh.emoji }}</span><small>{{ sh.label }}</small>
          </button>
        </div>
      </div>
      <div class="group">
        <div class="glabel"><Icon name="shapes" /> Meshes</div>
        <div class="tiles">
          <button v-for="sh in NEW_MESHES" :key="sh.id" class="tile" :class="{ on: state.placing === `@shape:${sh.id}` }" :title="`${sh.label}: ${sh.hint} (Tab edits its shape)`" @click="pick(`@shape:${sh.id}`)">
            <span class="em">{{ sh.emoji }}</span><small>{{ sh.label }}</small>
          </button>
          <button v-for="sh in shared" :key="sh.id" class="tile" :class="{ on: state.placing === `@shape:${sh.id}` }" :title="`${sh.label}: a shared mesh (every asset can have it)`" @click="pick(`@shape:${sh.id}`)">
            <span class="em">{{ sh.emoji }}</span><small>{{ sh.label }}</small>
          </button>
        </div>
      </div>
      <div class="group">
        <div class="glabel"><Icon name="palette" /> Materials <small>then click parts</small></div>
        <div class="tiles">
          <button v-for="m in materials.flatMap((x) => x.items)" :key="m.id" class="tile" :class="{ on: state.placing === `@mat:${m.id}` }" :title="`${m.label}: click it, then the parts to make of it (Esc stops)`" @click="pick(`@mat:${m.id}`)">
            <img class="sw" :src="swatchOf(m)" alt=""><small>{{ m.label }}</small>
          </button>
        </div>
      </div>
      <div v-for="(list, g) in state.doc === 'scene' ? groups : {}" :key="g" class="group">
        <div class="glabel">{{ GROUPS[g] || g }}</div>
        <div class="tiles">
          <button v-for="a in list" :key="a.id" class="tile" :class="{ on: state.placing === a.id }" :title="a.label" @click="pick(a.id)">
            <span class="em">{{ a.emoji }}</span><small>{{ a.label }}</small>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.library { display: flex; flex-direction: column; min-height: 0; }
.head { display: flex; align-items: center; gap: 10px; min-height: 28px; padding-right: 10px; margin-bottom: 6px; background: var(--panel-2); border-bottom: 1px solid var(--line); }
.head h2 { background: none; border: 0; margin: 0; }
.head .hint { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tabs { display: flex; align-self: stretch; flex: none; }
.tabs button { border: 0; border-right: 1px solid var(--line); background: none; padding: 0 10px; font-weight: 600; font-size: 11.5px; cursor: pointer; color: var(--ink-2); white-space: nowrap; }
.tabs button.on { background: var(--panel); color: var(--ink); box-shadow: inset 0 -2px 0 var(--hot); }
.head input { width: 180px; }
.groups { display: flex; gap: 14px; overflow-x: auto; padding: 0 12px 10px; flex: 1; min-height: 0; }
.group { flex: none; }
.glabel { font-size: 11px; font-weight: 700; color: var(--ink-2); margin-bottom: 4px; }
.tiles { display: grid; grid-auto-flow: column; grid-template-rows: repeat(2, 48px); gap: 4px; }
.tile { width: 64px; border: 1px solid var(--line); background: var(--field); border-radius: 4px; cursor: pointer; display: grid; place-items: center; padding: 2px; }
.tile:hover { border-color: var(--accent); }
.tile.on { border-color: var(--accent); background: var(--accent-soft); }
.em { font-size: 18px; line-height: 1; }
.sw { width: 24px; height: 24px; }
.tile small { font-size: 10px; max-width: 60px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-2); }
</style>
