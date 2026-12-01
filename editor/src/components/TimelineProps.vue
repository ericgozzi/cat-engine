<script setup>
// The timeline's picked track, clip or key (part of the properties panel). A clip: when; going somewhere (a spot, a
// place, a walking point, or a point: drag the red dot in the view) or doing something there (what, how long, sitting
// or standing, the way they face, what they hold). A key: when, its value (a thing's: what it is in the view now, or
// a number; a camera's: :camera: from the view; a cut: which camera, from then on).
import { computed } from "vue";
import { state, select, tlOf, picked, batch } from "../store.js";
import * as A from "../actions.js";
import { view } from "../viewapi.js";
import { MOVE_LIST, TIMELINE_PROPS as THING_PROPS, LOOK_PROPS, FILTER_PROPS, resolveScene, camerasOf, EASE_KINDS, easeOf, eased } from "@engine/index.js";

const sel = computed(() => state.sel);
const tl = computed(() => tlOf());
const track = computed(() => tl.value?.tracks?.[sel.value.t]);
const clip = computed(() => (sel.value.kind === "clip" ? track.value?.clips?.[sel.value.i] : null));
const key = computed(() => (sel.value.kind === "tkey" ? track.value?.keys?.[sel.value.i] : null));
const marker = computed(() => (sel.value.kind === "marker" ? tl.value?.markers?.[sel.value.i] : null));
const person = computed(() => /^(cast|local):/.test(track.value?.target || ""));
// (the look's track: its numbers, LOOK_PROPS; a camera filter's: FILTER_PROPS; a thing's: TIMELINE_PROPS)
const TIMELINE_PROPS = computed(() => (track.value?.target === "look" ? LOOK_PROPS : FILTER_PROPS[track.value?.prop] ? FILTER_PROPS : THING_PROPS));   // (a camera's filter: FILTER_PROPS)
const label = computed(() => A.trackTargets().find((x) => x.target === track.value?.target)?.label || track.value?.target);
const ACTS = computed(() => [...new Set(["idle", ...MOVE_LIST.map((m) => m.id)])]);
const POSES = ["stand", "chair", "sofa", "bed"];
const WAYS = ["walk", "run", "swim", "bike", "climb"];
// where a clip can go: a point, or something named (spots, places, walking points)
const names = computed(() => { const d = resolveScene(state.scene); return { spots: Object.keys(d.spots), places: Object.keys(d.places), nodes: Object.keys(d.nodes) }; });
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : undefined; };
const toDeg = (r) => (r === undefined || r === null ? "" : Math.round((r * 180) / Math.PI));
const toRad = (e) => (e.target.value === "" ? undefined : Math.round(((Number(e.target.value) * Math.PI) / 180) * 1000) / 1000);
const setC = (patch, what) => A.setClip(sel.value.t, sel.value.i, patch, what);
function goTo(v) {
  if (v === "@point") setC({ go: [...A.personStart(state.scene, track.value)].slice(0, 2).map((x, k) => Math.round((x + (k ? 0 : 0.6)) * 100) / 100) }, "goes to a point");
  else setC({ go: v }, `goes to ${v}`);
}
const setGoXZ = (k, e) => { const v = num(e); if (v === undefined) return; const g = [...clip.value.go]; g[k] = v; setC({ go: g }, "where they go"); };
const setFrom = (k, e) => { const v = num(e); if (v === undefined) return; const f = [...(track.value.from || A.personStart(state.scene, track.value))]; f[k] = v; A.setTrack(sel.value.t, { from: f }, "where they start"); };
// (a camera's track: keys of where it is; the cuts: which camera is seen through, from when)
const isCuts = computed(() => track.value?.target === "cuts");
const isCamera = computed(() => !!track.value && !person.value && !track.value.prop && !isCuts.value);
const cameras = computed(() => camerasOf(state.scene).map((c) => c.name));
const setKeyValue = (v) => A.setTlKey(sel.value.t, sel.value.i, key.value[0], v, "a key's value");
// how it leaves for the next key (engine/scene/keys.js): the eases as keys, a bezier's four numbers, the curve drawn
const EASE_OPTIONS = EASE_KINDS.map(([id, label, icon]) => ({ id, label, icon }));
const ease = computed(() => (key.value ? easeOf(key.value) : "smooth"));
const easeId = computed(() => (Array.isArray(ease.value) ? "bezier" : ease.value));
const isLast = computed(() => !!key.value && !(track.value?.keys || []).some((k) => k[0] > key.value[0]));
// (several keys picked: the ease goes on all of them, one step)
const others = computed(() => picked().filter((p) => p.kind === "tkey" && !(p.t === sel.value.t && p.i === sel.value.i)));
function setEase(id) {
  const e = id === "bezier" ? (Array.isArray(ease.value) ? ease.value : [0.25, 0.1, 0.25, 1]) : id;
  if (!others.value.length) return A.setTlKeyEase(sel.value.t, sel.value.i, e);
  batch(`${others.value.length + 1} keys leave: ${Array.isArray(e) ? "a bezier" : e}`, () => { for (const p of [sel.value, ...others.value]) A.setTlKeyEase(p.t, p.i, e); });
}
const setBezier = (j, e) => { const v = num(e); if (v === undefined) return; const b = [...ease.value]; b[j] = j % 2 ? v : Math.min(1, Math.max(0, v)); A.setTlKeyEase(sel.value.t, sel.value.i, b); };
const curve = computed(() => {   // (in a 100 × 60 box, with room above and below for an overshoot)
  const pts = [];
  for (let n = 0; n <= 40; n++) { const f = n / 40; pts.push(`${(f * 100).toFixed(1)},${(50 - eased(ease.value, f) * 40).toFixed(1)}`); }
  return ease.value === "hold" ? "0,50 99.9,50 100,10" : pts.join(" ");
});
const props = (e) => { const l = e.target.value.split(",").map((x) => x.trim()).filter(Boolean); setC({ props: l.length ? l : undefined }, "what they hold"); };
</script>

<template>
  <!-- a marker -->
  <template v-if="marker">
    <h2><Icon name="flag" /> {{ marker.name }} <small class="kind">a marker</small></h2>
    <div class="grid">
      <label>Name</label><input type="text" :value="marker.name" @change="A.setMarker(sel.i, { name: $event.target.value }, 'its name')">
      <label>At</label><span class="inline"><input type="number" min="0" step="0.1" :value="marker.at" @change="A.setMarker(sel.i, { at: num($event) ?? 0 }, 'its moment')"> s</span>
    </div>
    <div class="actions"><button class="btn danger" title="Del" @click="A.removeMarker(sel.i)"><Icon name="trash" /> Take it out</button></div>
    <p class="hint pad">A named moment: keys, clips and the playhead snap to it. A page plays from it, to it, and waits for it by its name:</p>
    <pre class="pad code">await world.timeline.reached("{{ marker.name }}");
world.timeline.play({ from: "{{ marker.name }}" });</pre>
  </template>
  <template v-else-if="track">
    <!-- a clip -->
    <template v-if="clip">
      <h2><Icon :name="clip.go !== undefined ? 'footprints' : 'clapperboard'" /> {{ label }} <small class="kind">a clip</small></h2>
      <div class="grid">
        <label>At</label><span class="inline"><input type="number" min="0" step="0.1" :value="clip.at" @change="setC({ at: num($event) ?? 0 }, 'its moment')"> s</span>
        <label>It's</label>
        <select :value="clip.go !== undefined ? 'go' : 'act'" @change="A.setClipType(sel.t, sel.i, $event.target.value)">
          <option value="go">Going somewhere</option>
          <option value="act">Doing something</option>
        </select>
        <template v-if="clip.go !== undefined">
          <label>To</label>
          <select :value="Array.isArray(clip.go) ? '@point' : clip.go" @change="goTo($event.target.value)">
            <option value="@point">a point (drag the red dot)</option>
            <optgroup v-if="names.spots.length" label="Spots (they sit, stand… there)"><option v-for="n in names.spots" :key="n" :value="n">{{ n }}</option></optgroup>
            <optgroup v-if="names.places.length" label="Places"><option v-for="n in names.places" :key="n" :value="n">{{ n }}</option></optgroup>
            <optgroup v-if="names.nodes.length" label="Walking points"><option v-for="n in names.nodes" :key="n" :value="n">{{ n }}</option></optgroup>
          </select>
          <template v-if="Array.isArray(clip.go)">
            <label>x · z</label>
            <span class="inline"><input type="number" step="0.05" :value="clip.go[0]" @change="setGoXZ(0, $event)"><input type="number" step="0.05" :value="clip.go[1]" @change="setGoXZ(1, $event)"></span>
          </template>
          <label>How</label>
          <select :value="clip.as || 'walk'" @change="setC({ as: $event.target.value === 'walk' ? undefined : $event.target.value }, 'how they go')">
            <option v-for="w in WAYS" :key="w">{{ w }}</option>
          </select>
        </template>
        <template v-else>
          <label>Does</label>
          <select :value="clip.act || 'idle'" @change="setC({ act: $event.target.value }, 'what they do')">
            <option v-for="a in ACTS" :key="a">{{ a }}</option>
          </select>
          <label>For</label><span class="inline"><input type="number" min="0.1" step="0.5" :value="clip.for ?? 2" @change="setC({ for: Math.max(0.1, num($event) || 2) }, 'how long')"> s</span>
          <label>Pose</label>
          <select :value="clip.pose || ''" @change="setC({ pose: $event.target.value || undefined }, 'their pose')">
            <option value="">(as they are)</option>
            <option v-for="p in POSES" :key="p">{{ p }}</option>
          </select>
          <label>Holds</label><input type="text" :value="(clip.props || []).join(', ')" placeholder="cup, book…" @change="props">
        </template>
        <label>Faces °</label><input type="number" step="15" :value="toDeg(clip.face)" placeholder="(the way they go)" @change="setC({ face: toRad($event) }, 'the way they face')">
      </div>
      <p class="hint pad">{{ clip.go !== undefined ? "Walking takes as long as walking that far takes (the block on the timeline)." : "Then they stay there, until their next clip." }} A clip whose moment comes before the last one is done starts as soon as it can.</p>
      <div class="actions"><button class="btn danger" title="Del" @click="A.removeClip(sel.t, sel.i)"><Icon name="trash" /> Take it out</button></div>
    </template>

    <!-- a key -->
    <template v-else-if="key">
      <h2><Icon name="diamond" /> {{ label }} <small class="kind">{{ isCuts ? "a cut" : isCamera ? "a camera key" : TIMELINE_PROPS[track.prop]?.label }}</small><small v-if="others.length" class="kind"> · and {{ others.length }} more picked</small></h2>
      <div class="grid">
        <label>At</label><span class="inline"><input type="number" min="0" step="0.1" :value="key[0]" @change="A.setTlKey(sel.t, sel.i, num($event) ?? 0, key[1], 'its moment')"> s</span>
        <template v-if="isCuts">
          <label>Cut to</label>
          <select :value="key[1]" @change="setKeyValue($event.target.value)">
            <option v-for="n in cameras" :key="n" :value="n">{{ n }}</option>
          </select>
        </template>
        <template v-else-if="isCamera">
          <label>From</label><code>{{ key[1].at?.join(", ") }}</code>
          <label>Looking at</label><code>{{ key[1].look?.join(", ") }}</code>
        </template>
        <template v-else>
          <label>Value</label><input type="number" step="0.05" :value="key[1]" @change="setKeyValue(num($event) ?? 0)">
        </template>
        <template v-if="!isCuts">
          <label class="leaveslbl">Leaves
            <Help :tip="isLast ? 'How it goes to the next key: this is the last one, so it stays as it is.' : 'How it goes from this key to the next: Ease slows to a stop at both, Linear is steady, Ease in starts slow, Ease out ends slow, Hold stays and jumps at the next key, Bézier is a curve of your own (as CSS’s cubic-bezier).'" :size="12" /></label>
          <Seg :value="easeId" :options="EASE_OPTIONS" label="How it goes to the next key" compact @change="setEase" />
          <template v-if="Array.isArray(ease)">
            <label title="The curve's two handles: x in 0 … 1 (when), y how far (past 0 … 1: it overshoots)">Bézier</label>
            <span class="inline bez"><input v-for="(x, j) in ease" :key="j" type="number" :step="0.05" :min="j % 2 ? undefined : 0" :max="j % 2 ? undefined : 1" :value="x" :aria-label="['x1', 'y1', 'x2', 'y2'][j]" @change="setBezier(j, $event)"></span>
          </template>
          <span />
          <svg class="easecurve" viewBox="-4 0 108 60" aria-hidden="true"><line x1="0" y1="50" x2="100" y2="10" class="diag" /><polyline :points="curve" /></svg>
        </template>
      </div>
      <div class="actions">
        <button v-if="isCamera" class="btn" title="Where the view's camera is now" @click="setKeyValue(view.vp.cameraPose())"><Icon name="camera" /> From the view</button>
        <button v-else-if="!isCuts" class="btn" :title="`What ${track.target} is in the view now (move it there first)`" @click="setKeyValue(view.vp.readProp(track.target, track.prop))"><Icon name="download" /> What it is now</button>
        <button class="btn danger" title="Del" @click="A.removeTlKey(sel.t, sel.i)"><Icon name="trash" /></button>
      </div>
      <p class="hint pad">{{ isCuts ? "From this moment on, the scene is seen through that camera (till the next cut)." : "Between two keys, it goes from one to the other as the first one leaves; before the first and after the last, it stays." }}</p>
    </template>

    <!-- a track -->
    <template v-else>
      <h2>{{ label }} <small class="kind">a track</small></h2>
      <div class="grid">
        <label>Who · what</label><code>{{ track.target }}</code>
        <template v-if="!person && !isCamera && !isCuts">
          <label>Changes</label>
          <select :value="track.prop" @change="A.setTrack(sel.t, { prop: $event.target.value }, 'what it changes')">
            <option v-for="(P, p) in TIMELINE_PROPS" :key="p" :value="p">{{ P.label }}</option>
          </select>
        </template>
        <template v-if="track.target.startsWith('cast:')">
          <label>Starts at</label>
          <span class="inline"><input type="number" step="0.05" :value="(track.from || [])[0]" @change="setFrom(0, $event)"><input type="number" step="0.05" :value="(track.from || [])[1]" @change="setFrom(1, $event)"></span>
        </template>
      </div>
      <p class="hint pad">{{ person ? `${(track.clips || []).length} clips. Double-click their lane to add one; with a track, they follow it instead of their own steps.` : `${(track.keys || []).length} keys. Double-click its lane to add one (what it is in the view now).` }}</p>
      <div class="actions">
        <button class="btn danger" @click="A.removeTrack(sel.t)"><Icon name="trash" /> Take the track out</button>
        <button v-if="state.doc === 'asset'" class="btn danger" :title="`The animation ${state.anim}, all of it`" @click="A.removeTimeline()"><Icon name="trash" /> The whole animation</button>
        <button v-else class="btn danger" title="All of it: the scene lives on its own again" @click="A.removeTimeline()"><Icon name="trash" /> The whole timeline</button>
      </div>
    </template>
  </template>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.grid { display: grid; grid-template-columns: 74px 1fr; gap: 4px 8px; align-items: center; padding: 0 12px; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.inline { display: flex; gap: 6px; align-items: center; }
.inline input { min-width: 0; flex: 1; }
.pad { padding: 0 12px; margin: 6px 0; }
.actions { display: flex; gap: 8px; padding: 10px 12px 0; flex-wrap: wrap; }
.leaveslbl { display: inline-flex; align-items: center; gap: 3px; }
.bez input { padding: 0 4px; }
.easecurve { width: 100%; height: 54px; border-radius: 6px; background: var(--screen, var(--field)); box-shadow: var(--screen-shadow, none); }
.easecurve polyline { fill: none; stroke: var(--active); stroke-width: 2; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.easecurve .diag { stroke: var(--ink-3); stroke-dasharray: 3 3; stroke-width: 1; vector-effect: non-scaling-stroke; opacity: .5; }
pre.code { font: 11px/1.5 var(--mono); white-space: pre-wrap; color: var(--ink-2); background: var(--field); border-radius: 6px; padding: 6px 8px; margin: 6px 12px; }
code { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
