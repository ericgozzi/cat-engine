<script setup>
import { ref, reactive } from "vue";
const tracks = reactive([
  { id: "door", label: "door · turn", keys: [[0, 0, "out"], [1.5, 80, [0.3, 1.6, 0.6, 1]], [4, 20], [7, 90, "hold"], [9, 0]] },
  { id: "lamp", label: "lamp · power", keys: [[0, 0.2], [3, 3, "linear"], [6, 1.5, "in"], [10, 4]] },
]);
const sel = ref({ track: "door", i: 1 });
const now = ref(2.5);
const normalize = ref(true);
const said = ref("");
const find = (id) => tracks.find((t) => t.id === id);
function move({ track, i, t, v }) { const k = find(track).keys[i]; k.splice(0, 2, t, v); said.value = `move ${track}[${i}] → ${t} s, ${v}`; }
function ease({ track, i, ease: e }) { const k = find(track).keys[i]; k[2] = e; said.value = `ease ${track}[${i}] → [${e.join(", ")}]`; }
function add({ track, t, v }) { find(track).keys.push([t, v]); said.value = `add ${track} at ${t} s: ${v}`; }
function remove({ track, i }) { find(track).keys.splice(i, 1); sel.value = null; said.value = `remove ${track}[${i}]`; }
</script>

<template>
  <Story title="CurveGraph" group="controls" :layout="{ type: 'single', iframe: true }">
    <Variant title="Two tracks">
      <div class="cx-stage">
        <Toggle :value="normalize" label="Each fitted to its own range" @change="normalize = $event" />
        <CurveGraph :tracks="tracks" :length="10" :now="now" :selected="sel" :normalize="normalize" :height="240"
          @select="sel = $event" @seek="now = $event" @move="move" @ease="ease" @add="add" @remove="remove" />
        <span class="cx-out">{{ said || "drag a key or a handle" }}</span>
      </div>
    </Variant>
  </Story>
</template>

<docs lang="md">
# CurveGraph

A timeline's graph view: number tracks as curves, each in its own colour, eased between keys as each key leaves
(`smooth`, `linear`, `in`, `out`, `hold`, or a bezier `[x1, y1, x2, y2]` as CSS's `cubic-bezier()`).

- **Drag a key**: when and how much (Shift: only how much). Arrow keys on a key in focus; Delete takes it out.
- **The picked key's handles**: the stretch it leaves on and the one it arrives on. Drag one: that stretch becomes a
  bezier, starting from the very curve it had (every named ease is a bezier exactly).
- **Click the ground**: the playhead (`seek`); **double-click**: a key there, on the picked key's track.
- `normalize`: each track fitted to its own range, for numbers of different sizes together.

It says what happened when it's let go (`select`, `move`, `ease`, `add`, `remove`, `seek`); the app changes its keys.
</docs>
