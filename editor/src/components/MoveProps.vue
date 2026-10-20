<script setup>
// An animation's settings (part of the properties panel): its name, emoji, one round's length, what it starts from,
// who shows it; and the picked key: when, ⧉ ⇋ 🗑, and every joint (ticked: this key sets it; the others follow the
// keys around it), with sliders (R / L: their right / left). A slider shows at once while dragged, saved when let go.
import { computed } from "vue";
import { state } from "../store.js";
import { M, live } from "../moves.js";
import * as A from "../actions.js";
import { CHANNELS, ANIMALS, CODE_ACTS } from "@engine/index.js";

const mv = computed(() => state.scene);
const key = computed(() => (M.key === null ? null : mv.value.keys[M.key] || null));
const rows = computed(() => {
  const k = key.value;
  if (!k) return [];
  return Object.entries(CHANNELS).map(([name, c]) => {
    const on = k[name] !== undefined, v = on ? k[name] : A.channelAt(mv.value, name, k.at);
    const r = (x) => Math.round(x * (c.step ? 100 : 1)) / (c.step ? 100 : 1);
    return { name, c, on, v: c.pair ? v.map(r) : r(v) };
  });
});
const POSES = { stand: "🧍 Standing", chair: "🪑 On a chair", sofa: "🛋️ On a sofa", bed: "🛏️ In bed" };
// a slider being dragged: the view plays this (not saved)
function slide(name, j, e) {
  const work = JSON.parse(JSON.stringify(mv.value));
  work.keys.sort((a, b) => a.at - b.at);
  const k = work.keys[M.key];
  if (k[name] === undefined) k[name] = A.channelAt(mv.value, name, k.at);
  if (j >= 0) k[name][j] = Number(e.target.value); else k[name] = Number(e.target.value);
  live.work = work;
}
const set = (name, j, e) => A.setMoveChannel(name, j, Number(e.target.value));
const replaces = computed(() => CODE_ACTS.includes(mv.value.id));
</script>

<template>
  <h2>{{ mv.emoji }} {{ mv.label }} <small class="kind">an animation</small></h2>
  <div class="grid">
    <label>Id</label><code :title="'what they do: act ' + mv.id">{{ mv.id }}</code>
    <label>Name</label><input type="text" :value="mv.label" @change="A.setSceneProp('label', $event.target.value)">
    <label>Emoji</label><input type="text" :value="mv.emoji" @change="A.setSceneProp('emoji', $event.target.value)">
    <label>One round</label><span class="inline"><input type="number" min="0.2" max="60" step="0.1" :value="mv.loop" @change="A.setMoveLoop(Number($event.target.value))"> s</span>
    <label>From</label>
    <select :value="mv.pose || 'stand'" title="what it starts from (a key only sets the joints that are ticked)" @change="A.setSceneProp('pose', $event.target.value)">
      <option v-for="(t, p) in POSES" :key="p" :value="p">{{ t }}</option>
    </select>
    <label>Shown by</label>
    <select v-model="M.animal" title="only to look at it">
      <option v-for="a in ANIMALS" :key="a.id" :value="a.id">{{ a.emoji }} {{ a.label }}</option>
    </select>
  </div>
  <p class="hint pad">{{ mv.keys.length }} keys. Anyone can do it: <code>{{ mv.id }}</code> in a step's or a local's <i>Does</i>{{ replaces ? " (instead of the code one)" : "" }}.</p>

  <template v-if="key">
    <h2>Key {{ M.key + 1 }} of {{ mv.keys.length }}</h2>
    <div class="grid">
      <label>At</label><span class="inline"><input type="number" min="0" step="0.05" :value="key.at" @change="A.setMoveKeyAt(Number($event.target.value))"> s</span>
    </div>
    <div class="actions">
      <button class="btn" title="The same key where the playhead is" @click="A.moveKeyOp('copy')">⧉ Copy</button>
      <button class="btn" title="Right ↔ left (M): a wave with the other hand" @click="A.moveKeyOp('mirror')">⇋ Mirror</button>
      <button class="btn danger" title="Del" @click="A.moveKeyOp('del')">🗑</button>
    </div>
    <p class="hint pad">Ticked: this key sets it; the others follow the keys around it. R / L: their right / left.</p>
    <div v-for="r in rows" :key="r.name" class="ch" :class="{ off: !r.on }">
      <label class="check"><input type="checkbox" :checked="r.on" @change="A.toggleMoveChannel(r.name, $event.target.checked)"> {{ r.c.label }}</label>
      <template v-if="r.c.pair">
        <div v-for="(side, j) in ['R', 'L']" :key="side" class="sl">
          <span>{{ side }}</span>
          <input type="range" :min="r.c.min" :max="r.c.max" :step="r.c.step || 1" :value="r.v[j]" @input="slide(r.name, j, $event)" @change="set(r.name, j, $event)">
          <output>{{ r.v[j] }}</output>
        </div>
      </template>
      <div v-else class="sl">
        <span />
        <input type="range" :min="r.c.min" :max="r.c.max" :step="r.c.step || 1" :value="r.v" @input="slide(r.name, -1, $event)" @change="set(r.name, -1, $event)">
        <output>{{ r.v }}</output>
      </div>
    </div>
  </template>
  <p v-else class="hint pad">{{ mv.keys.length ? "Click a ◆ on the timeline, or a joint on them (a key is made where the playhead is)." : "No keys yet: pause, then click a joint, or ＋ Key." }}</p>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 6px 8px; align-items: center; padding: 0 12px; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.inline { display: flex; gap: 6px; align-items: center; }
.inline input { width: 90px; }
.pad { padding: 0 12px; margin: 6px 0; }
.actions { display: flex; gap: 8px; padding: 8px 12px 0; flex-wrap: wrap; }
.ch { margin: 4px 12px; padding: 4px 6px; border-radius: 8px; border: 1px solid var(--line); font-size: 12px; }
.ch.off { opacity: 0.6; }
.check { display: flex; gap: 6px; align-items: center; font-weight: 600; cursor: pointer; }
.sl { display: grid; grid-template-columns: 14px 1fr 44px; gap: 6px; align-items: center; }
.sl span { color: var(--ink-2); font-weight: 700; }
.sl input { min-width: 0; }
.sl output { text-align: right; color: var(--ink-2); font-variant-numeric: tabular-nums; }
</style>
