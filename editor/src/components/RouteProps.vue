<script setup>
// A route: what someone does there, step by step, on a loop (a walk to a point, or a stay: an act for so many
// seconds, sitting or standing, facing a way). The cast's (steps, steps2, solo) or a local's. Part of the properties
// panel. The picked step has the gizmo in the view; ▶ Play walks it.
import { computed } from "vue";
import { state, select } from "../store.js";
import * as A from "../actions.js";
import { MOVE_LIST, CODE_ACTS } from "@engine/index.js";

const sel = computed(() => state.sel);
const key = computed(() => sel.value.key);
const list = computed(() => A.routeOf(state.scene, key.value) || []);
const step = computed(() => list.value[sel.value.j]);
const localIndex = computed(() => (key.value.startsWith("local:") ? Number(key.value.slice(6)) : null));
const castOf = (k) => { const c = state.config?.cast || []; return k === "steps2" ? c[1] : c[0]; };
const title = computed(() => {
  if (localIndex.value !== null) { const l = state.scene.locals[localIndex.value]; return `🙂 ${l?.name || `local ${localIndex.value + 1}`}'s route`; }
  const c = castOf(key.value);
  return `${c?.emoji || "🙂"} ${key.value === "solo" ? `${c?.label || "the cast"}, alone` : c?.label || "the cast"}`;
});
const WALKS = ["walk", "run", "swim", "bike", "climb"];
const ACTS = computed(() => [...new Set(["idle", ...CODE_ACTS, ...MOVE_LIST.map((m) => m.id)])]);
const POSES = ["stand", "chair", "sofa", "bed"];
const pick = (j) => select({ kind: "route", key: key.value, j });
const num = (e) => { const v = Number(e.target.value); return e.target.value === "" || !Number.isFinite(v) ? undefined : Math.round(v * 1000) / 1000; };
const toDeg = (r) => (r === undefined || r === null ? "" : Math.round((r * 180) / Math.PI));
const toRad = (e) => { const d = num(e); return d === undefined ? undefined : Math.round(((d * Math.PI) / 180) * 1000) / 1000; };
const set = (patch) => A.setStep(key.value, sel.value.j, patch);
const time = computed(() => Math.round(list.value.reduce((t, st) => t + (st.stay || 0), 0)));
const what = (st) => (st.go ? `${st.act || "walk"} to ${st.go.join(", ")}` : `${st.act || "idle"} ${st.stay} s${st.pose && st.pose !== "stand" ? ` (${st.pose})` : ""}`);
</script>

<template>
  <h2>{{ title }} <small class="kind">{{ list.length }} steps · {{ time }} s staying, then again</small></h2>
  <p class="hint pad">
    <template v-if="key === 'steps'">What {{ castOf('steps')?.label || "the first one" }} does here. {{ state.scene.steps2 ? "" : `The second one does the same, from halfway (or give them their own).` }}</template>
    <template v-else-if="key === 'steps2'">What {{ castOf('steps2')?.label || "the second one" }} does here (their own).</template>
    <template v-else-if="key === 'solo'">What the first one does when they're here alone.</template>
    <template v-else>Where they go, round and round. <button class="link" @click="select({ kind: 'local', i: localIndex })">⤴ them</button></template>
    Click a step (in the view, or here); drag it with the arrows, <kbd>R</kbd> turns the way they face.
  </p>
  <div class="steps">
    <div v-for="(st, j) in list" :key="j" class="step" :class="{ on: sel.j === j }" @click="pick(j)">
      <b class="n">{{ j + 1 }}</b>
      <span class="ic">{{ st.go ? "🚶" : "⏸" }}</span>
      <span class="what">{{ what(st) }}</span>
      <span class="tools">
        <button title="Earlier" :disabled="j === 0" @click.stop="A.shiftStep(key, j, -1)">↑</button>
        <button title="Later" :disabled="j === list.length - 1" @click.stop="A.shiftStep(key, j, 1)">↓</button>
        <button title="Take it out (Del)" @click.stop="A.removeStep(key, j)">✕</button>
      </span>
    </div>
  </div>
  <template v-if="step">
    <h2>Step {{ sel.j + 1 }}</h2>
    <div class="grid">
      <label>It's</label>
      <select :value="step.go ? 'go' : 'stay'" @change="set({ type: $event.target.value })">
        <option value="go">🚶 Going there</option>
        <option value="stay">⏸ Staying a while</option>
      </select>
      <template v-if="step.go">
        <label>How</label>
        <select :value="step.act || 'walk'" @change="set({ act: $event.target.value === 'walk' ? undefined : $event.target.value })">
          <option v-for="a in WALKS" :key="a">{{ a }}</option>
        </select>
      </template>
      <template v-else>
        <label>Seconds</label><input type="number" min="0.5" step="0.5" :value="step.stay" @change="set({ stay: num($event) || 1 })">
        <label>Does</label>
        <select :value="step.act || 'idle'" @change="set({ act: $event.target.value === 'idle' ? undefined : $event.target.value })">
          <option v-for="a in ACTS" :key="a">{{ a }}</option>
        </select>
        <label>Pose</label>
        <select :value="step.pose || 'stand'" @change="set({ pose: $event.target.value === 'stand' ? undefined : $event.target.value })">
          <option v-for="p in POSES" :key="p">{{ p }}</option>
        </select>
        <label>Holds</label><input type="text" :value="(step.props || []).join(', ')" placeholder="(only then: cup, book…)" @change="set({ props: $event.target.value.split(',').map((x) => x.trim()).filter(Boolean).length ? $event.target.value.split(',').map((x) => x.trim()).filter(Boolean) : undefined })">
      </template>
      <label>Faces °</label><input type="number" step="15" :value="toDeg(step.face)" placeholder="(the way they go)" @change="set({ face: toRad($event) })">
    </div>
    <div class="grid xyz">
      <label>x</label><input type="number" step="0.05" :value="(step.go || step.at)[0]" @change="A.moveStep(key, sel.j, { x: num($event) ?? 0, z: (step.go || step.at)[1], y: step.y || 0, turn: step.face })">
      <label>z</label><input type="number" step="0.05" :value="(step.go || step.at)[1]" @change="A.moveStep(key, sel.j, { x: (step.go || step.at)[0], z: num($event) ?? 0, y: step.y || 0, turn: step.face })">
      <label>y</label><input type="number" step="0.05" :value="step.y || 0" title="raised (a stage, a seat)" @change="set({ y: num($event) || undefined })">
    </div>
  </template>
  <div class="actions">
    <button class="btn" title="A walk a little further, after this step" @click="A.addStep(key, 'go', sel.j)">＋ 🚶 Go</button>
    <button class="btn" title="Staying where this step ends, after it" @click="A.addStep(key, 'stay', sel.j)">＋ ⏸ Stay</button>
    <button class="btn danger" title="Take the whole route out" @click="A.removeRoute(key)">🗑</button>
  </div>
  <template v-if="key === 'steps'">
    <h2>They carry</h2>
    <div class="pad"><input type="text" :value="(state.scene.props || []).join(', ')" placeholder="all along: bags, racket, backpack…" @change="A.setSceneProp('props', $event.target.value.split(',').map((x) => x.trim()).filter(Boolean).length ? $event.target.value.split(',').map((x) => x.trim()).filter(Boolean) : undefined)"></div>
  </template>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.pad { padding: 0 12px; margin: 6px 0; }
.link { border: 0; background: none; color: var(--accent); font-weight: 700; padding: 0; cursor: pointer; }
.steps { margin: 4px 12px; border: 1px solid var(--line); border-radius: 8px; max-height: 260px; overflow-y: auto; }
.step { display: flex; gap: 6px; align-items: center; padding: 3px 6px; cursor: pointer; font-size: 12px; border-bottom: 1px solid var(--line); }
.step:last-child { border-bottom: 0; }
.step:hover { background: var(--panel-2); }
.step.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.step .n { width: 18px; text-align: right; color: var(--ink-2); }
.step .what { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.step .tools { display: flex; gap: 1px; }
.step .tools button { border: 0; background: none; cursor: pointer; color: var(--ink-2); padding: 0 3px; }
.step .tools button:disabled { opacity: 0.3; cursor: default; }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 6px 8px; align-items: center; padding: 0 12px; }
.grid.xyz { grid-template-columns: 22px 1fr 22px 1fr; margin-top: 6px; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.actions { display: flex; gap: 8px; padding: 14px 12px 0; flex-wrap: wrap; }
</style>
