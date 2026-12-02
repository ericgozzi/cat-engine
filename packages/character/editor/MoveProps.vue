<script setup>
// An animation's settings (part of the properties panel): its name, emoji, one round's length, what it starts from,
// what they hold, who shows it; its waves (a sway on top of the keys); and the picked key: when, how it goes on to
// the next, ⧉ ⇋ :trash:; and always every joint of the skeleton, bone by bone, with its number now (the playhead, or the
// picked key: ticked, this key sets it; the others follow the keys around it): a slider and its number to type (R / L:
// their right / left); a joint that goes all the way round (arm forward): a dial. Live: the numbers run as it plays and
// follow a ring dragged on them; a slider or a dial shows at once while dragged, saved when let go; with no key
// picked, a number set makes a key of that joint where the playhead is.
import { computed, reactive } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import { M, live, shown, draftAt } from "./moves.js";
import * as A from "./actions.js";
import Dial from "./Dial.vue";
import { HOLDS } from "../lib/character.js";
import { CHANNELS, SKELETONS, ANIMALS } from "../lib/engine.js";
// (the editor, through its api: the file (state.scene), deleting it, the status line; <BadgeField> is the editor's)
const state = useEditor();
const deleteMove = (id) => state.deleteFile("move", id), status = (text, ok) => state.status(text, ok);

const mv = computed(() => state.scene);
const key = computed(() => (M.key === null ? null : mv.value.keys[M.key] || null));
const rnd = (c) => (x) => Math.round(x * (c.move ? 100 : 10)) / (c.move ? 100 : 10);
// the joints, bone by bone: open = the picked bone, or one this key sets (no key: one the animation moves)
const bones = computed(() => {
  const k = key.value, kk = (k && live.work?.keys[M.key]) || k, now = shown.value;
  const moved = new Set(mv.value.keys.flatMap((x) => Object.keys(x)));
  return SKELETONS.body.bones.map((b) => {
    const rows = Object.entries(CHANNELS).filter(([, c]) => c.bone === b.id).map(([name, c]) => {
      const on = !!k && k[name] !== undefined, v = kk?.[name] ?? now[name] ?? (c.pair ? [0, 0] : 0);
      // (a ball joint's twist, round the arm: folded away unless this key sets it, or with no key the animation moves it)
      return { name, c, on, v: c.pair ? v.map(rnd(c)) : rnd(c)(v), fold: !!b.ball && c.axis === "twist" && !on && !(!k && moved.has(name)) };
    });
    return { id: b.id, label: b.label, rows, open: M.joint === b.id || rows.some((r) => r.on) || (!k && rows.some((r) => moved.has(r.name))), folded: rows.filter((r) => r.fold) };
  });
});
const unfolded = reactive({});   // bone → its twist shown
const POSES = computed(() => Object.fromEntries(Object.entries(SKELETONS.body.rest).map(([p, r]) => [p, r.label || p])));
const JOINTS = computed(() => Object.entries(CHANNELS).map(([name, c]) => ({ name, label: `${c.boneLabel}: ${c.label}` })));
// a slider being dragged: the view plays this (not saved); in the picked key, or (none) where the playhead is
function slide(name, j, e) { slideTo(name, j, Number(e.target.value)); }
function slideTo(name, j, v) {
  M.playing = false;
  live.work = draftAt(key.value ? key.value.at : M.now, [[name, j, v]]);
}
function setTo(name, j, v) {
  if (!Number.isFinite(v)) return;
  if (key.value) A.setMoveChannel(name, j, v); else A.setChannelAt(name, j, v, M.now);
  live.work = null;
}
const set = (name, j, e) => { if (e.target.value !== "") setTo(name, j, Number(e.target.value)); };
// a wave: how far (one number, or [their right, their left])
const ampOf = (w, j) => { const a = [].concat(w.amp); return j === 1 ? a[1] ?? a[0] : a[0]; };
function setAmp(i, w, j, e) {
  const v = Number(e.target.value), a = [].concat(w.amp);
  if (j < 0) return A.setMoveWave(i, { amp: v });
  const pair = [a[0], a[1] ?? a[0]];
  pair[j] = v;
  A.setMoveWave(i, { amp: pair });
}
// :trash: the whole animation: its file goes (idle and walk stay: everyone stands about and walks with them)
const kept = computed(() => ["idle", "walk"].includes(mv.value.id));
async function remove() {
  if (!confirm(`Delete the animation "${mv.value.label}" (${mv.value.id}.json)? Anyone who does it will stand about instead. (Ctrl Z can't bring it back; git can.)`)) return;
  try { await deleteMove(mv.value.id); } catch (e) { status(`Couldn't delete it: ${e.message}`, false); }
}
const pairOf = (w) => CHANNELS[w.joint]?.pair;
const newWave = () => A.addMoveWave(Object.keys(CHANNELS).find((n) => CHANNELS[n].bone === M.joint && CHANNELS[n].turn) || "head.turn");
</script>

<template>
  <h2><Badge :of="mv" kind="move" /> {{ mv.label }} <small class="kind">an animation</small></h2>
  <div class="grid">
    <label>Id</label><code :title="'what they do: act ' + mv.id">{{ mv.id }}</code>
    <label>Name</label><input type="text" :value="mv.label" @change="A.setSceneProp('label', $event.target.value)">
    <label>Badge</label><BadgeField :of="mv" kind="move" :title="`A badge for ${mv.label}`" @change="A.setBadge($event)" />
    <label>One round</label><span class="inline"><input type="number" min="0.2" max="60" step="0.1" :value="mv.loop" @change="A.setMoveLoop(Number($event.target.value))"> s</span>
    <label>From</label>
    <select :value="mv.pose || 'stand'" title="what it starts from (a key only sets the joints that are ticked)" @change="A.setSceneProp('pose', $event.target.value)">
      <option v-for="(t, p) in POSES" :key="p" :value="p">{{ t }}</option>
    </select>
    <label>Holds</label>
    <span class="holds">
      <label v-for="(t, h) in HOLDS" :key="h" class="check"><input type="checkbox" :checked="(mv.holds || []).includes(h)" @change="A.toggleMoveHold(h, $event.target.checked)"> <Label :text="t" /></label>
    </span>
    <label>Shown by</label>
    <select v-model="M.animal" title="only to look at it">
      <option v-for="a in ANIMALS" :key="a.id" :value="a.id">{{ a.emoji }} {{ a.label }}</option>
    </select>
  </div>
  <p class="hint pad">{{ mv.keys.length }} keys. Anyone can do it: <code>{{ mv.id }}</code> in a step's or a local's <i>Does</i>.</p>
  <div class="actions">
    <button class="btn danger" :disabled="kept" :title="kept ? 'Everyone uses this one: it stays' : 'Delete this animation (its file)'" @click="remove"><Icon name="trash" /> Delete animation</button>
  </div>

  <h2><Icon name="audio-waveform" /> Waves <small class="kind">a sway on top of the keys</small></h2>
  <div v-for="(w, i) in mv.waves || []" :key="i" class="ch wave">
    <div class="row">
      <select :value="w.joint" @change="A.setMoveWave(i, { joint: $event.target.value })">
        <option v-for="j in JOINTS" :key="j.name" :value="j.name">{{ j.label }}</option>
      </select>
      <button class="btn danger" title="Take it out" @click="A.removeMoveWave(i)"><Icon name="trash" /></button>
    </div>
    <div class="row nums">
      <template v-if="pairOf(w)">
        <span>R</span><input type="number" step="1" :value="ampOf(w, 0)" title="how far (their right)" @change="setAmp(i, w, 0, $event)">
        <span>L</span><input type="number" step="1" :value="ampOf(w, 1)" title="how far (their left)" @change="setAmp(i, w, 1, $event)">
      </template>
      <template v-else><span>±</span><input type="number" step="1" :value="ampOf(w, 0)" title="how far" @change="setAmp(i, w, -1, $event)"></template>
      <span>every</span><input type="number" min="0.05" step="0.05" :value="w.period" title="one back-and-forth, in seconds" @change="A.setMoveWave(i, { period: Number($event.target.value) })"><span>s</span>
      <span>from</span><input type="number" min="0" max="1" step="0.05" :value="w.phase || 0" title="where it starts (0 … 1 of a round)" @change="A.setMoveWave(i, { phase: Number($event.target.value) })">
    </div>
  </div>
  <div class="actions"><button class="btn" title="A joint swaying back and forth on its own, on top of the keys" @click="newWave"><Icon name="plus" /> Wave</button></div>

  <template v-if="key">
    <h2>Key {{ M.key + 1 }} of {{ mv.keys.length }}</h2>
    <div class="grid">
      <label>At</label><span class="inline"><input type="number" min="0" step="0.05" :value="key.at" @change="A.setMoveKeyAt(Number($event.target.value))"> s</span>
      <label>Then</label>
      <select :value="key.ease || 'smooth'" title="how it goes on to the next key" @change="A.setMoveKeyEase($event.target.value)">
        <option value="smooth">Eases (stops at each key)</option><option value="auto">Passes through (no stop)</option><option value="linear">Steadily</option><option value="hold">Holds, then jumps</option><option value="bezier">Bézier (shape it in Curves)</option>
      </select>
    </div>
    <div class="actions">
      <button class="btn" title="The same key where the playhead is" @click="A.moveKeyOp('copy')"><Icon name="copy" /> Copy</button>
      <button class="btn" title="Right and left swapped (M): a wave with the other hand" @click="A.moveKeyOp('mirror')"><Icon name="move-horizontal" /> Mirror</button>
      <button class="btn danger" title="Del" @click="A.moveKeyOp('del')"><Icon name="trash" /></button>
    </div>
  </template>
  <h2><Icon name="bone" /> Joints <small class="kind">{{ key ? `in key ${M.key + 1}, at ${key.at} s` : `at ${M.now.toFixed(2)} s (the playhead)` }}</small></h2>
  <p class="hint pad">{{ key ? "Ticked: this key sets it; the others follow the keys around it." : "What they show now. Set a number: a key of it here." }} R / L: their right / left.</p>
  <details v-for="b in bones" :key="b.id + (b.open ? '+' : '')" class="bone" :open="b.open">
    <summary :class="{ picked: M.joint === b.id }" title="Its rings on them" @click="M.joint = b.id">{{ b.label }}<small v-if="b.rows.some((r) => r.on)"> ●</small></summary>
    <div v-for="r in b.rows.filter((x) => !x.fold || unfolded[b.id])" :key="r.name" class="ch" :class="{ off: key && !r.on }">
      <label v-if="key" class="check"><input type="checkbox" :checked="r.on" @change="A.toggleMoveChannel(r.name, $event.target.checked)"> {{ r.c.label }}</label>
      <span v-else class="check">{{ r.c.label }}</span>
      <div v-for="j in (r.c.pair ? [0, 1] : [-1])" :key="j" class="sl">
        <span>{{ j < 0 ? "" : j ? "L" : "R" }}</span>
        <Dial v-if="r.c.loop" :value="j < 0 ? r.v : r.v[j]" :step="r.c.step" @input="slideTo(r.name, j, $event)" @change="setTo(r.name, j, $event)" />
        <input v-else type="range" :min="r.c.min" :max="r.c.max" :step="r.c.step" :value="j < 0 ? r.v : r.v[j]" @input="slide(r.name, j, $event)" @change="set(r.name, j, $event)">
        <input v-if="!r.c.loop" type="number" class="num" :step="r.c.step" :value="j < 0 ? r.v : r.v[j]" :aria-label="r.c.label" @focus="M.playing = false" @change="set(r.name, j, $event)">
      </div>
    </div>
    <button v-if="b.folded.length && !unfolded[b.id]" class="btn small more" title="How the arm is turned round itself (most poses don't need it)" @click="unfolded[b.id] = true"><Icon name="plus" /> twist</button>
  </details>
  <p v-if="!key" class="hint pad">{{ mv.keys.length ? "Click a ◆ on the timeline, or a joint on them (a key is made where the playhead is)." : "No keys yet: pause, then click a joint, or ＋ Key." }}</p>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 4px 8px; align-items: center; padding: 0 12px; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.inline { display: flex; gap: 6px; align-items: center; }
.inline input { width: 90px; }
.pad { padding: 0 12px; margin: 6px 0; }
.actions { display: flex; gap: 8px; padding: 8px 12px 0; flex-wrap: wrap; }
.ch { margin: 4px 12px; padding: 4px 6px; border-radius: 4px; border: 1px solid var(--line); font-size: 12px; }
.ch.off { opacity: 0.6; }
.check { display: flex; gap: 6px; align-items: center; font-weight: 600; cursor: pointer; }
.sl { display: grid; grid-template-columns: 14px 1fr 64px; gap: 6px; align-items: center; }
.sl span { color: var(--ink-2); font-weight: 700; }
.sl input { min-width: 0; }
.sl .num { width: 64px; text-align: right; }
.holds { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 12px; }
.holds .check { font-weight: 500; }
.bone { margin: 2px 12px; }
.bone summary { cursor: pointer; font-weight: 700; font-size: 12px; padding: 3px 0; }
.bone summary.picked { color: var(--red); }
.bone .ch { margin: 4px 0; }
.more { margin: 2px 0 4px; font-size: 11px; padding: 1px 8px; }
.wave .row { display: flex; gap: 6px; align-items: center; }
.wave .row select { flex: 1; min-width: 0; }
.wave .nums { margin-top: 4px; flex-wrap: wrap; color: var(--ink-2); }
.wave .nums input { width: 52px; }
</style>
