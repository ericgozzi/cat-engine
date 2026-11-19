<script setup>
// A route: what someone does there, step by step, on a loop (a walk to a point, or a stay: an act for so many
// seconds at a spot, which says where, sitting or standing, facing which way). The cast's (steps, steps2, solo) or a
// local's. Part of the properties panel. The picked step has the gizmo in the view (a stay's: its spot's); :play: Play walks it.
import { computed } from "vue";
import { state, select } from "../store.js";
import * as A from "../actions.js";
import { MOVE_LIST, resolveScene, validateScene } from "@engine/index.js";
import { badgeText } from "@engine/core/badge.js";

const sel = computed(() => state.sel);
const key = computed(() => sel.value.key);
const list = computed(() => A.routeOf(state.scene, key.value) || []);
const step = computed(() => list.value[sel.value.j]);
// a stay's spot (resolved: x, z, y, face, pose), and the spots there are
const spot = computed(() => (step.value && !step.value.go ? A.stepSpot(step.value) : null));
const spotNames = computed(() => Object.keys(resolveScene(state.scene).spots));
// what's wrong with its steps (a spot nobody can walk to from the one before…): { j: message }
const problems = computed(() => {
  const at = localIndex.value !== null ? `locals[${localIndex.value}].steps[` : `${key.value}[`, out = {};
  for (const p of validateScene(state.scene)) if (!p.warn && p.path.startsWith(at)) out[Number(p.path.slice(at.length).split("]")[0])] = p.message;
  return out;
});
// where the step is: [x, z, y]; one number of it changed (a stay: its spot moves)
const point = computed(() => (step.value ? A.stepPoint(step.value) : [0, 0, 0]));
const moveTo = (k, e) => { const p = [...point.value]; p[k] = num(e) ?? 0; A.moveStep(key.value, sel.value.j, { x: p[0], z: p[1], y: p[2] }); };
const localIndex = computed(() => (key.value.startsWith("local:") ? Number(key.value.slice(6)) : null));
const castOf = (k) => { const c = state.config?.cast || []; return k === "steps2" ? c[1] : c[0]; };
const title = computed(() => {
  if (localIndex.value !== null) { const l = state.scene.locals[localIndex.value]; return `:smile: ${l?.name || `local ${localIndex.value + 1}`}'s route`; }
  const c = castOf(key.value);
  return `${badgeText(c)} ${key.value === "solo" ? `${c?.label || "the cast"}, alone` : c?.label || "the cast"}`;
});
const WALKS = ["walk", "run", "swim", "bike", "climb"];
const ACTS = computed(() => [...new Set(["idle", ...MOVE_LIST.map((m) => m.id)])]);
const POSES = ["stand", "chair", "sofa", "bed"];
const pick = (j) => select({ kind: "route", key: key.value, j });
const num = (e) => { const v = Number(e.target.value); return e.target.value === "" || !Number.isFinite(v) ? undefined : Math.round(v * 1000) / 1000; };
const toDeg = (r) => (r === undefined || r === null ? "" : Math.round((r * 180) / Math.PI));
const toRad = (e) => { const d = num(e); return d === undefined ? undefined : Math.round(((d * Math.PI) / 180) * 1000) / 1000; };
const set = (patch) => A.setStep(key.value, sel.value.j, patch);
const time = computed(() => Math.round(list.value.reduce((t, st) => t + (st.stay || 0), 0)));
const what = (st) => (st.go ? `${st.act || "walk"} to ${st.go.join(", ")}` : `${st.act || A.stepSpot(st)?.act || "idle"} ${st.stay} s at ${st.spot}`);
</script>

<template>
  <h2>{{ title }} <small class="kind">{{ list.length }} steps · {{ time }} s staying, then again</small></h2>
  <p class="hint pad">
    <template v-if="key === 'steps'">What {{ castOf('steps')?.label || "the first one" }} does here. {{ state.scene.steps2 ? "" : `The second one does the same, from halfway (or give them their own).` }}</template>
    <template v-else-if="key === 'steps2'">What {{ castOf('steps2')?.label || "the second one" }} does here (their own).</template>
    <template v-else-if="key === 'solo'">What the first one does when they're here alone.</template>
    <template v-else>Where they go, round and round. <button class="link" @click="select({ kind: 'local', i: localIndex })"><Icon name="corner-left-up" /> them</button></template>
    Click a step (in the view, or here); drag it with the arrows, <kbd>R</kbd> turns the way they face. A stay is at a
    spot: moving it moves the spot (and every step that stays there).
  </p>
  <div class="steps">
    <div v-for="(st, j) in list" :key="j" class="step" :class="{ on: sel.j === j }" @click="pick(j)">
      <b class="n">{{ j + 1 }}</b>
      <span class="ic"><Icon :name="st.go ? 'footprints' : 'pause'" /></span>
      <span class="what">{{ what(st) }}</span>
      <span v-if="problems[j]" class="warn" :title="problems[j]"><Icon name="warning" /></span>
      <span class="tools">
        <button title="Earlier" :disabled="j === 0" @click.stop="A.shiftStep(key, j, -1)"><Icon name="arrow-up" /></button>
        <button title="Later" :disabled="j === list.length - 1" @click.stop="A.shiftStep(key, j, 1)"><Icon name="arrow-down" /></button>
        <button title="Take it out (Del)" @click.stop="A.removeStep(key, j)"><Icon name="x" /></button>
      </span>
    </div>
  </div>
  <template v-if="step">
    <h2>Step {{ sel.j + 1 }}</h2>
    <p v-if="problems[sel.j]" class="hint pad warnline"><Icon name="warning" /> {{ problems[sel.j] }}</p>
    <div class="grid">
      <label>It's</label>
      <select :value="step.go ? 'go' : 'stay'" @change="set({ type: $event.target.value })">
        <option value="go">Going there</option>
        <option value="stay">Staying a while</option>
      </select>
      <template v-if="step.go">
        <label>How</label>
        <select :value="step.act || 'walk'" @change="set({ act: $event.target.value === 'walk' ? undefined : $event.target.value })">
          <option v-for="a in WALKS" :key="a">{{ a }}</option>
        </select>
      </template>
      <template v-else>
        <label>Spot</label>
        <span class="inline">
          <select :value="step.spot" title="where they stay: a spot (it says where, which way, sitting or standing)" @change="set({ spot: $event.target.value })">
            <option v-if="!spot" :value="step.spot">(no spot called {{ step.spot }})</option>
            <option v-for="n in spotNames" :key="n" :value="n">{{ n }}</option>
          </select>
          <button v-if="spot" class="btn small" title="Pick that spot" @click="select({ kind: 'spot', name: step.spot })"><Icon name="corner-left-up" /></button>
        </span>
        <label>Seconds</label><input type="number" min="0.5" step="0.5" :value="step.stay" @change="set({ stay: num($event) || 1 })">
        <label>Does</label>
        <select :value="step.act || spot?.act || 'idle'" @change="set({ act: $event.target.value === (spot?.act || 'idle') ? undefined : $event.target.value })">
          <option v-for="a in ACTS" :key="a">{{ a }}</option>
        </select>
        <label>Pose</label>
        <select :value="spot?.pose || 'stand'" title="the spot's" @change="set({ pose: $event.target.value === 'stand' ? undefined : $event.target.value })">
          <option v-for="p in POSES" :key="p">{{ p }}</option>
        </select>
        <label>Holds</label><input type="text" :value="(step.props || []).join(', ')" placeholder="(only then: cup, book…)" @change="set({ props: $event.target.value.split(',').map((x) => x.trim()).filter(Boolean).length ? $event.target.value.split(',').map((x) => x.trim()).filter(Boolean) : undefined })">
      </template>
      <label>Faces °</label><input type="number" step="15" :value="toDeg(step.go ? step.face : spot?.face)" placeholder="(the way they go)" @change="set({ face: toRad($event) })">
    </div>
    <div class="grid xyz">
      <label>x</label><input type="number" step="0.05" :value="point[0]" @change="moveTo(0, $event)">
      <label>z</label><input type="number" step="0.05" :value="point[1]" @change="moveTo(1, $event)">
      <label>y</label><input type="number" step="0.05" :value="point[2]" title="raised (a stage, a seat)" @change="moveTo(2, $event)">
    </div>
  </template>
  <div class="actions">
    <button class="btn" title="A walk a little further, after this step" @click="A.addStep(key, 'go', sel.j)"><Icon name="plus" /> <Icon name="footprints" /> Go</button>
    <button class="btn" title="Staying where this step ends, after it" @click="A.addStep(key, 'stay', sel.j)"><Icon name="plus" /> <Icon name="pause" /> Stay</button>
    <button class="btn danger" title="Take the whole route out" @click="A.removeRoute(key)"><Icon name="trash" /></button>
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
.steps { margin: 4px 12px; border: 1px solid var(--line); border-radius: 4px; max-height: 260px; overflow-y: auto; }
.step { display: flex; gap: 6px; align-items: center; padding: 3px 6px; cursor: pointer; font-size: 12px; border-bottom: 1px solid var(--line); }
.step:last-child { border-bottom: 0; }
.step:hover { background: var(--panel-2); }
.step.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.step .n { width: 18px; text-align: right; color: var(--ink-2); }
.step .what { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.step .tools { display: flex; gap: 1px; }
.step .tools button { border: 0; background: none; cursor: pointer; color: var(--ink-2); padding: 0 3px; }
.step .tools button:disabled { opacity: 0.3; cursor: default; }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 4px 8px; align-items: center; padding: 0 12px; }
.grid.xyz { grid-template-columns: 22px 1fr 22px 1fr; margin-top: 6px; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.warn { color: var(--red); }
.warnline { color: var(--red); }
.inline { display: flex; gap: 4px; align-items: center; min-width: 0; }
.inline select { flex: 1; min-width: 0; }
.actions { display: flex; gap: 8px; padding: 14px 12px 0; flex-wrap: wrap; }
</style>
