<script setup>
// The asset library, to place things: pick one, then click in the view where it goes (Esc stops).
import { computed, ref } from "vue";
import { state, select } from "../store.js";
import { LIBRARY, ANIMALS, TOPS, PANTS, HATS, ACCS, normalizeLook } from "@engine/index.js";
import { NEW_SHAPES, NEW_MESHES, sharedMeshes, setLook, makeMoveEditable } from "../actions.js";
import { MOVE_LIST, CODE_ACTS } from "@engine/index.js";
import { open } from "../store.js";
import { CODE_LOOPS } from "../moves.js";
// an animation: the others (the engine's), and the code ones that have no file yet
const moveList = computed(() => (state.version, MOVE_LIST.filter((m) => !find.value || `${m.label} ${m.id}`.toLowerCase().includes(find.value.toLowerCase()))));
const codeActs = computed(() => (state.version, CODE_ACTS.filter((a) => !MOVE_LIST.some((m) => m.id === a) && (!find.value || a.includes(find.value.toLowerCase())))));
const openMove = (id) => open(`${state.config.content.moves}/${id}.json`);
function editable(act) {
  const L = Number(prompt(`${act}: one round lasts how long, in seconds? (the code's: ${CODE_LOOPS[act] || 2})`, CODE_LOOPS[act] || 2));
  if (L > 0) makeMoveEditable(act, L, ["eat", "dine", "type", "read"].includes(act) ? "chair" : act === "movie" ? "sofa" : act === "sleep" ? "bed" : "stand");
}
// a character: what they can wear (a hat or an extra clicked again comes off)
const look = computed(() => (state.doc === "character" ? normalizeLook(state.scene?.look, state.scene?.id) : null));
const wardrobe = computed(() => [["animal", "🐾 Animals", ANIMALS], ["top", "👕 Tops", TOPS], ["pants", "👖 Trousers", PANTS], ["hat", "🎩 Hats", HATS], ["acc", "✨ Extras", ACCS]]
  .map(([key, label, list]) => ({ key, label, items: list.filter((t) => !find.value || `${t.label} ${t.id}`.toLowerCase().includes(find.value.toLowerCase())) }))
  .filter((w) => w.items.length));
const wear = (key, id) => setLook({ [key]: (key === "hat" || key === "acc") && look.value?.[key] === id ? "none" : id }, `wears ${id}`);
// (the shared meshes: one shared here joins them; state.version, to see it)
const shared = computed(() => (state.version, sharedMeshes()));

const find = ref("");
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
        <button class="on">📚 Library</button>
        <button :title="state.doc === 'asset' ? 'Its animations: what moves, when' : `The scene's timeline: who goes where and does what, when`" @click="state.bottom = 'timeline'">🎬 {{ state.doc === "asset" ? "Animation" : "Timeline" }}</button>
      </span>
      <h2 v-else>{{ { character: "Wardrobe", move: "Animations", asset: "Library" }[state.doc] }}</h2>
      <input v-model="find" type="text" :placeholder="state.doc === 'character' ? 'Find something to wear…' : 'Find a thing…'" aria-label="Find in the library">
      <span class="hint">{{ state.doc === "move" ? "Click one to open it · ＋ New animation at the top" : state.doc === "character" ? "Click one: they wear it (again: they take it off)" : state.doc === "asset" ? "Pick a shape, then click the floor or a part: it sits on what you click" : "Pick one, then click where it goes · the 🧩 Assets at the top make them" }}</span>
    </div>
    <!-- an animation: the others, and the ones in code (to make one editable: it becomes keys) -->
    <div v-if="state.doc === 'move'" class="groups">
      <div class="group">
        <div class="glabel">🕺 Animations</div>
        <div class="tiles">
          <button v-for="m in moveList" :key="m.id" class="tile" :class="{ on: state.scene?.id === m.id }" :title="m.label" @click="openMove(m.id)">
            <span class="em">{{ m.emoji }}</span><small>{{ m.label }}</small>
          </button>
        </div>
      </div>
      <div class="group">
        <div class="glabel">💻 In code: click to make one editable (it becomes keys, here)</div>
        <div class="tiles">
          <button v-for="a in codeActs" :key="a" class="tile" :title="`${a}: written in code (engine/characters/character.js); click: a file of keys that does the same, then yours to change`" @click="editable(a)">
            <span class="em">💻</span><small>{{ a }}</small>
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
        <div class="glabel">🙂 Someone</div>
        <div class="tiles">
          <button class="tile" :class="{ on: state.placing === '@local' }" title="A local: someone who lives there (a made-up look; change what they do on the right)" @click="pick('@local')">
            <span class="em">🧍</span><small>A local</small>
          </button>
        </div>
      </div>
      <div class="group">
        <div class="glabel">🧩 Shapes <small v-if="state.placeInto">→ {{ state.placeInto }}</small></div>
        <div class="tiles">
          <button v-for="sh in NEW_SHAPES" :key="sh.id" class="tile" :class="{ on: state.placing === `@shape:${sh.id}` }" :title="`${sh.label}: one of the scene's own parts (pick a group first to put it in it)`" @click="pick(`@shape:${sh.id}`)">
            <span class="em">{{ sh.emoji }}</span><small>{{ sh.label }}</small>
          </button>
        </div>
      </div>
      <div class="group">
        <div class="glabel">🔷 Meshes</div>
        <div class="tiles">
          <button v-for="sh in NEW_MESHES" :key="sh.id" class="tile" :class="{ on: state.placing === `@shape:${sh.id}` }" :title="`${sh.label}: ${sh.hint} (Tab edits its shape)`" @click="pick(`@shape:${sh.id}`)">
            <span class="em">{{ sh.emoji }}</span><small>{{ sh.label }}</small>
          </button>
          <button v-for="sh in shared" :key="sh.id" class="tile" :class="{ on: state.placing === `@shape:${sh.id}` }" :title="`${sh.label}: a shared mesh (every asset can have it)`" @click="pick(`@shape:${sh.id}`)">
            <span class="em">{{ sh.emoji }}</span><small>{{ sh.label }}</small>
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
.library { border-top: 1px solid var(--line); display: flex; flex-direction: column; min-height: 0; }
.head { display: flex; align-items: center; gap: 10px; padding-right: 12px; }
.head h2 { padding-bottom: 12px; }
.tabs { display: inline-flex; background: var(--panel-2); border-radius: 999px; padding: 2px; margin: 8px 0 6px 12px; flex: none; }
.tabs button { border: 0; background: none; padding: 2px 10px; border-radius: 999px; font-weight: 600; font-size: 12px; cursor: pointer; color: var(--ink-2); }
.tabs button.on { background: var(--panel); color: var(--ink); box-shadow: 0 1px 3px rgba(0,0,0,.15); }
.head input { width: 180px; }
.groups { display: flex; gap: 14px; overflow-x: auto; padding: 0 12px 10px; flex: 1; min-height: 0; }
.group { flex: none; }
.glabel { font-size: 11px; font-weight: 700; color: var(--ink-2); margin-bottom: 4px; }
.tiles { display: grid; grid-auto-flow: column; grid-template-rows: repeat(2, 48px); gap: 4px; }
.tile { width: 64px; border: 1px solid var(--line); background: var(--panel); border-radius: 8px; cursor: pointer; display: grid; place-items: center; padding: 2px; }
.tile:hover { border-color: var(--accent); }
.tile.on { border-color: var(--accent); background: var(--accent-soft); }
.em { font-size: 18px; line-height: 1; }
.tile small { font-size: 10px; max-width: 60px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-2); }
</style>
