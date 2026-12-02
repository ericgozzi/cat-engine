<script setup>
// A scene's timeline, under the view (instead of the library): a lane per track. Someone's: their clips (where they
// go, what they do: a block from when it starts to when it's done, as it will play). A thing's or the camera's: its
// keys (◆). Click the ruler or an empty lane: the playhead goes there (the view shows that moment); double-click a
// lane: a clip or a key there; drag a clip or a key in time; click one to change it on the right. :play: plays from the
// playhead (:video:: through the timeline's camera). An asset: the same, for the animation being shown (its named parts'
// and groups' keys; its list is on the right).
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import { state, select, tlOf, batch, picked, pickMany, unpick } from "../store.js";
import * as A from "../actions.js";
import { view } from "../viewapi.js";
import { timelineTime, TIMELINE_PROPS, LOOK_PROPS, FILTER_PROPS, animationLength, camerasOf, easeOf, EASE_KINDS } from "@engine/index.js";
import { CURVE_COLORS } from "catuix";
import { hasPeople } from "../plugins.js";
import { focusFor, dragFocus, cleanFocus } from "../focus.js";

const isAsset = computed(() => state.doc === "asset");
const tl = computed(() => tlOf());
const L = computed(() => (isAsset.value ? animationLength(tl.value) : tl.value?.length || 10));
const targets = computed(() => (state.version, A.trackTargets()));
const label = (tr) => targets.value.find((x) => x.target === tr.target)?.label || tr.target;
const rows = computed(() => (tl.value?.tracks || []).map((tr, t) => {
  const person = /^(cast|local):/.test(tr.target);
  let spans = [];
  if (person) { try { spans = A.clipSpans(state.scene, tr); } catch { spans = []; } }
  return { tr, t, person, spans };
}).filter((r) => !r.person || hasPeople()));   // (people's tracks: kept in the file, shown with someone to draw them)
const ticks = computed(() => {
  const step = L.value > 60 ? 10 : L.value > 20 ? 5 : L.value > 8 ? 2 : 1, out = [];
  for (let x = 0; x <= L.value + 1e-6; x += step) out.push(x);
  return out;
});
// aggregate rows: a thing's (a camera's, the look's) tracks under one row, folded, its keys by moment (every key of its
// tracks at that moment: one ◆); unfold it (its chevron) for a row per number. A moment dragged: its keys move together.
const unfolded = computed(() => new Set(state.tl.open));   // (in the store: a number's ◆ "Show its track" unfolds its row)
const toggleFold = (target) => { state.tl.open = unfolded.value.has(target) ? state.tl.open.filter((x) => x !== target) : [...state.tl.open, target]; };
const SAME = 0.02;   // (s: keys this close are one moment, as keying at a moment finds them)
const lines = computed(() => {
  const out = [], groups = new Map();
  for (const row of rows.value) {
    if (row.person || row.tr.target === "cuts") { out.push({ row }); continue; }
    let g = groups.get(row.tr.target);
    if (!g) { g = { target: row.tr.target, rows: [] }; groups.set(row.tr.target, g); out.push({ group: g }); }
    g.rows.push(row);
  }
  return out.flatMap((x) => {
    if (x.row) return [{ key: `r${x.row.t}`, row: x.row }];
    const g = x.group;
    if (g.rows.length < 2) return [{ key: `r${g.rows[0].t}`, row: g.rows[0] }];
    const ks = g.rows.flatMap((r) => (r.tr.keys || []).map((k, i) => ({ t: r.t, i, at: k[0] }))).sort((a, b) => a.at - b.at), moments = [];
    for (const k of ks) { const m = moments.at(-1); if (m && k.at - m.at < SAME) m.members.push(k); else moments.push({ at: k.at, members: [k] }); }
    const open = unfolded.value.has(g.target);
    return [{ key: `g${g.target}`, agg: { ...g, moments, open } }, ...(open ? g.rows.map((row) => ({ key: `r${row.t}`, row, child: true })) : [])];
  });
});
const momentOn = (m) => m.members.some((k) => keyPicked(k.t, k.i));
const momentTip = (agg, m) => `${m.at} s · ${m.members.map((k) => agg.rows.find((r) => r.t === k.t)?.tr.prop || "where it is").join(", ")}${agg.open ? "" : " (drag: all of them)"}`;
const memberList = (m) => m.members.map((k) => `${k.t}:${k.i}`).join(",");
function momentDown(e, m) { e.stopPropagation(); keysDown(e, m.members); }
/** A key of every number of the thing at that moment (what each is in the view now): one step. */
function aggAdd(e, agg) {
  if (e.target.closest("[data-key]")) return;
  const at = timeAt(e);
  batch(`keyed ${agg.target} at ${at} s`, () => { for (const row of agg.rows) laneAdd(e, row, at); });
}

// the graph view (catUIX's CurveGraph): the number tracks (things, lights, the look, filters) as curves, in their colours;
// a track's chip in the list hides or shows it; "Each fitted": each on its own scale (a power and a turn together)
const numberRows = computed(() => rows.value.filter((r) => !r.person && r.tr.prop && (r.tr.keys || []).every((k) => typeof k[1] === "number"))
  .map((r, n) => ({ ...r, color: CURVE_COLORS[n % CURVE_COLORS.length] })));
const hidden = ref(new Set());
const fit = ref(true);
const toggleShown = (t) => { const h = new Set(hidden.value); if (h.has(t)) h.delete(t); else h.add(t); hidden.value = h; };
const graphTracks = computed(() => numberRows.value.filter((r) => !hidden.value.has(r.t)).map((r) => ({ id: r.t, label: `${label(r.tr)} · ${r.tr.prop}`, color: r.color, keys: r.tr.keys || [] })));
const graphSel = computed(() => (state.sel?.kind === "tkey" ? { track: state.sel.t, i: state.sel.i } : null));
const propLabel = (tr) => (tr.target === "look" ? LOOK_PROPS : FILTER_PROPS[tr.prop] ? FILTER_PROPS : TIMELINE_PROPS)[tr.prop]?.label || tr.prop;
const graphBox = ref(null), graphH = ref(200);
let graphRO = null;
function watchGraph(el) {
  graphRO?.disconnect();
  graphBox.value = el;
  if (!el || typeof ResizeObserver === "undefined") return;
  graphRO = new ResizeObserver(() => { graphH.value = Math.max(120, Math.floor(el.clientHeight) - 4); });
  graphRO.observe(el);
}
onBeforeUnmount(() => graphRO?.disconnect());
const G = {
  select: ({ track, i }) => select({ kind: "tkey", t: track, i }),
  move: ({ track, i, t, v }) => A.setTlKey(track, i, t, v, `key moved to ${t} s, ${v}`),
  ease: ({ track, i, ease }) => A.setTlKeyEase(track, i, ease),
  add: ({ track, t, v }) => A.addTlKey(track, t, v),
  remove: ({ track, i }) => A.removeTlKey(track, i),
  seek: (t) => { state.playing = false; state.tl.t = t; },
};
const VIEWS = [{ id: "keys", icon: "diamond", label: "Keys", tip: "Keys: a lane per track" }, { id: "graph", icon: "spline", label: "Graph", tip: "Graph: the number tracks as curves, their handles to drag" }];

// (how a key leaves: a hold is a square, another ease than the default a diamond with a hole, as Blender draws them)
const easeName = (k) => { const e = easeOf(k); return Array.isArray(e) ? "bézier" : (EASE_KINDS.find((x) => x[0] === e)?.[1] || e).toLowerCase(); };
const pct = (x) => `${(Math.min(Math.max(x, 0), L.value) / L.value) * 100}%`;
// (a camera to look through: the scene's, or an older timeline's camera track)
const hasCamera = computed(() => camerasOf(state.scene).length > 0 || (tl.value?.tracks || []).some((tr) => tr.target === "camera"));

// the playhead: while :play:, the view's time; paused, where it was put
const now = ref(0);
let raf = 0;
const loop = () => { raf = requestAnimationFrame(loop); now.value = state.playing && view.vp && tl.value ? timelineTime({ ...tl.value, length: L.value }, view.vp.time) : state.tl.t; };
onMounted(loop);
onBeforeUnmount(() => cancelAnimationFrame(raf));
function play() {
  if (state.playing) { state.tl.t = Math.round(now.value * 100) / 100; state.playing = false; }   // (paused: it stays there)
  else state.playing = true;
}
function toStart() { state.playing = false; state.tl.t = 0; }

// the lanes: what's under the mouse, in time
const lanes = ref(null), ruler = ref(null);
const timeAt = (e) => { const r = ruler.value.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * L.value * 100) / 100; };
let drag = null;
const dragAt = ref(null);   // what's being dragged: a clip { kind, t, i, at }; keys { kind: "keys", members, map (their old moment → new) }
const box = ref(null);      // a box being drawn on the lanes (to pick the keys in it): its CSS box in the lanes' own px
function seekAt(e) { state.playing = false; state.tl.t = snapT(timeAt(e)); }
// ── markers (timeline.markers): flags on the ruler. Double-click the ruler: one there; drag it; click it: its name and
// moment on the right. What's dragged in time (keys, clips, the focus range, the playhead) snaps to them (within 6 px). ──
const markers = computed(() => (tl.value?.markers || []).map((m, i) => ({ ...m, i })).filter((m) => Number.isFinite(m.at)));
const SNAP_PX = 6;
function snapT(at, except = -1) {
  const w = ruler.value?.getBoundingClientRect().width || 1, near = (SNAP_PX / w) * L.value;
  let best = at, d = near;
  for (const m of markers.value) if (m.i !== except && Math.abs(m.at - at) <= d) { d = Math.abs(m.at - at); best = m.at; }
  return best;
}
function markerDown(e, m) {
  e.stopPropagation();
  e.currentTarget.setPointerCapture?.(e.pointerId);
  select({ kind: "marker", i: m.i });
  drag = { marker: m.i, x: e.clientX, at0: m.at, moved: false };
}
function rulerAdd(e) { if (!e.target.closest("[data-marker], .focusband")) A.addMarker(snapT(timeAt(e))); }
const markerAt = (m) => (dragAt.value?.kind === "marker" && dragAt.value.i === m.i ? dragAt.value.at : m.at);
const markerOn = (m) => state.sel?.kind === "marker" && state.sel.i === m.i;
function rulerDown(e) {
  e.currentTarget.setPointerCapture?.(e.pointerId);
  if (e.shiftKey) { const a = timeAt(e); drag = { focusNew: a }; state.tl.focus = cleanFocus({ from: a, to: a }, L.value); return; }   // (Shift: a new focus range)
  seekAt(e); drag = { seek: true };
}

// ── the focus range (focus.js): the part :play: loops while working, kept per file in this browser (not in the scene).
// Its key: on (the picked keys' span, else a quarter from the playhead) or off. On the ruler: drag its ends or its
// middle; Shift-drag the ruler: a new one. ──
const focus = computed(() => cleanFocus(state.tl.focus, L.value));
function toggleFocus() {
  if (state.tl.focus) { state.tl.focus = null; return; }
  const times = picked().filter((p) => p.kind === "tkey").map((p) => keyAt(p.t, p.i));
  state.tl.focus = focusFor(times, state.tl.t, L.value);
}
function focusDown(e, which) {
  e.stopPropagation();
  e.currentTarget.setPointerCapture?.(e.pointerId);
  drag = { focus: which, f0: { ...focus.value }, a: timeAt(e) };
}

// ── picked keys: the editor's picking (state.sel the active one, state.multi the others). Click a key: it; Shift-click:
// in or out; drag a box on the lanes: the keys in it (Shift: added, Ctrl: taken out; a click: the playhead goes there);
// drag a picked key: all of them; Alt-drag one at an end of them: they stretch from the other end. Ctrl C / Ctrl V
// (App.vue): copied, and pasted at the playhead. Del: they go. ──
const pickedKeys = () => picked().filter((p) => p.kind === "tkey");
const keyPicked = (t, i) => pickedKeys().some((p) => p.t === t && p.i === i);
const keyAt = (t, i) => tl.value?.tracks?.[t]?.keys?.[i]?.[0] ?? 0;
const asSel = (k) => ({ kind: "tkey", t: k.t, i: k.i });
/** A key, or a moment's keys, pressed: own [{ t, i, at }]. */
function keysDown(e, own) {
  if (e.shiftKey) {
    if (own.every((k) => keyPicked(k.t, k.i))) unpick(own.map(asSel)); else pickMany(own.map(asSel), true);
    return;
  }
  const already = own.every((k) => keyPicked(k.t, k.i)), all = pickedKeys();
  const members = already && all.length > own.length ? all.map((p) => ({ t: p.t, i: p.i, at: keyAt(p.t, p.i) })) : own;
  if (!already) pickMany(own.map(asSel));
  drag = { kind: "keys", own, members, grab: own[0].at, x: e.clientX, moved: false, stretch: e.altKey && members.length > 1 };
  e.currentTarget.setPointerCapture?.(e.pointerId);
}
/** Where a dragged selection's keys go: moved by the same (or stretched from the other end, Alt). */
function mapper(d, at) {
  if (!d.stretch) { const by = at - d.grab; return (x) => Math.max(0, x + by); }
  const ts = d.members.map((k) => k.at), lo = Math.min(...ts), hi = Math.max(...ts);
  const pivot = d.grab - lo < hi - d.grab ? hi : lo;   // (the end it's nearer moves, the other stays)
  if (Math.abs(d.grab - pivot) < 1e-6) return (x) => x;
  const f = Math.max(0, (at - pivot) / (d.grab - pivot));
  return (x) => Math.max(0, pivot + (x - pivot) * f);
}
function laneDown(e) {
  if (e.target.closest("[data-clip], [data-key]")) return;
  drag = { box: true, x0: e.clientX, y0: e.clientY, add: e.shiftKey, sub: e.ctrlKey || e.metaKey, moved: false };
  e.currentTarget.setPointerCapture?.(e.pointerId);
}
function boxMove(e) {
  const d = drag;
  if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
  d.moved = true;
  const r = lanes.value.getBoundingClientRect(), sx = lanes.value.scrollLeft - r.left, sy = lanes.value.scrollTop - r.top;
  d.rect = { l: Math.min(d.x0, e.clientX), t: Math.min(d.y0, e.clientY), r: Math.max(d.x0, e.clientX), b: Math.max(d.y0, e.clientY) };
  box.value = { left: `${d.rect.l + sx}px`, top: `${d.rect.t + sy}px`, width: `${d.rect.r - d.rect.l}px`, height: `${d.rect.b - d.rect.t}px` };
}
function boxUp(d) {
  box.value = null;
  if (!d.moved) return seekAt({ clientX: d.x0 });
  const list = [];
  for (const el of lanes.value.querySelectorAll("[data-key]")) {
    const k = el.getBoundingClientRect();
    if (k.right < d.rect.l || k.left > d.rect.r || k.bottom < d.rect.t || k.top > d.rect.b) continue;
    for (const ti of (el.dataset.members || `${el.dataset.t}:${el.dataset.i}`).split(",")) { const [t, i] = ti.split(":").map(Number); if (Number.isFinite(t) && Number.isFinite(i)) list.push({ kind: "tkey", t, i }); }
  }
  if (d.sub) unpick(list);
  else if (list.length || d.add) pickMany(list, d.add);
  else select(null);
}
function laneAdd(e, row, at = null) {
  if (e.target.closest("[data-clip], [data-key]")) return;
  at ??= timeAt(e);
  if (row.person) return A.addClip(row.t, at, "act");
  // (a camera's key: where it is now; a cut: to the picked camera, else the one that's live there)
  if (row.tr.target === "cuts") return A.cutTo(state.sel?.kind === "camera" ? camerasOf(state.scene)[state.sel.i ?? 0]?.name : view.vp?.cameraNow()?.name, at);
  const camera = !row.tr.prop;
  const value = camera ? view.vp?.cameraNow(row.tr.target) ?? view.vp?.cameraPose() : view.vp?.readProp(row.tr.target, row.tr.prop) ?? 0;
  A.addTlKey(row.t, at, value);
}
function itemDown(e, kind, t, i, at) {
  e.stopPropagation();
  if (kind === "tkey") return keysDown(e, [{ t, i, at }]);
  select({ kind, t, i });
  drag = { kind, t, i, x: e.clientX, at0: at, moved: false };
  e.currentTarget.setPointerCapture?.(e.pointerId);
}
function move(e) {
  if (!drag) return;
  if (drag.focus) { const f = dragFocus(drag.f0, drag.focus, timeAt(e) - drag.a, L.value), edge = drag.focus === "to" ? "to" : "from", s = snapT(f[edge]); state.tl.focus = drag.focus === "move" ? dragFocus(drag.f0, "move", s - drag.f0.from, L.value) : cleanFocus({ ...f, [edge]: s }, L.value); return; }
  if (drag.marker !== undefined) { if (Math.abs(e.clientX - drag.x) > 3) drag.moved = true; if (drag.moved) dragAt.value = { kind: "marker", i: drag.marker, at: snapT(timeAt(e), drag.marker) }; return; }
  if (drag.focusNew !== undefined) { state.tl.focus = cleanFocus({ from: drag.focusNew, to: timeAt(e) }, L.value); return; }
  if (drag.box) return boxMove(e);
  if (drag.seek) return seekAt(e);
  if (Math.abs(e.clientX - drag.x) > 3) drag.moved = true;
  if (!drag.moved) return;
  if (drag.kind === "keys") dragAt.value = { kind: "keys", members: drag.members, map: mapper(drag, snapT(timeAt(e))) };
  else dragAt.value = { t: drag.t, i: drag.i, kind: drag.kind, at: snapT(timeAt(e)) };
}
function up() {
  const d = drag, da = dragAt.value;
  drag = null;
  dragAt.value = null;
  if (!d) return;
  if (d.box) return boxUp(d);
  if (d.marker !== undefined) { if (d.moved && da) A.setMarker(d.marker, { at: da.at }, `marker moved to ${da.at} s`); return; }
  if (d.kind === "keys" && !d.moved) { if (d.members.length > d.own.length) pickMany(d.own.map(asSel)); return; }   // (a click on one of several: just it)
  if (d.seek || !d.moved || !da) return;
  if (d.kind === "keys") {
    const r2 = (x) => Math.round(x * 100) / 100, n = d.members.length;
    return A.retimeTlKeys(d.members.map((k) => ({ t: k.t, i: k.i, at: r2(da.map(k.at)) })), n === 1 ? `key moved to ${r2(da.map(d.grab))} s` : d.stretch ? `${n} keys stretched` : `${n} keys moved`);
  }
  if (d.kind === "clip") A.setClip(d.t, d.i, { at: da.at }, `clip moved to ${da.at} s`);
}
const isMember = (d, t, i) => d.members.some((k) => k.t === t && k.i === i);
function atOf(kind, t, i, at) {
  const d = dragAt.value;
  if (!d) return at;
  if (d.kind === "keys") return kind === "tkey" && isMember(d, t, i) ? d.map(at) : at;   // (they go together)
  return d.kind === kind && d.t === t && d.i === i ? d.at : at;
}
const momentAt = (agg, m) => (dragAt.value?.kind === "keys" && isMember(dragAt.value, m.members[0].t, m.members[0].i) ? dragAt.value.map(m.at) : m.at);
const isSel = (kind, t, i) => state.sel?.kind === kind && state.sel.t === t && (i === undefined || state.sel.i === i);
const clipText = (k) => (k.go !== undefined ? `${k.as === "run" ? "rabbit" : "footprints"} ${typeof k.go === "string" ? k.go : "there"}` : `${k.act || "idle"}${k.pose && k.pose !== "stand" ? ` (${k.pose})` : ""}`);

function addTrack(e) {
  const v = e.target.value;
  e.target.value = "";
  if (!v) return;
  const [target, prop] = v.split("|");
  A.addTrack(target, prop);
}
const PROPS = Object.entries(TIMELINE_PROPS);
</script>

<template>
  <section class="panel timeline">
    <div class="head">
      <span class="tabs">
        <button class="on"><Icon name="film" /> {{ isAsset ? "Animation" : "Timeline" }}</button>
      </span>
      <b v-if="isAsset && tl" class="anim">{{ state.anim }}</b>
      <button class="btn close" title="Close the timeline (the Layout workspace): the view goes down to the bottom" aria-label="Close the timeline" @click="state.bottom = 'library'"><Icon name="x" :size="13" /></button>
      <template v-if="tl">
        <!-- the transport: hardware keys -->
        <span class="transport">
          <button class="tk first" title="Back to the start" aria-label="Back to the start" @click="toStart"><Icon name="skip-back" :size="15" /></button>
          <button class="tk last" :class="{ on: state.playing }" :title="state.playing ? 'Pause (it stays there)' : 'Play from the playhead (Space)'" :aria-label="state.playing ? 'Pause' : 'Play'" @click="play"><Icon :name="state.playing ? 'pause' : 'play'" :size="15" /></button>
        </span>
        <button class="tk solo" :class="{ on: !!focus }" :title="focus ? `Focus: Play loops ${focus.from} … ${focus.to} s (drag its band on the ruler; Shift-drag the ruler: a new one). Click: off` : 'Focus: Play loops a part of the timeline while you work on it (the picked keys’ span, else from the playhead; Shift-drag the ruler: draw one). Kept for this file, not in the scene'" aria-label="Focus range" @click="toggleFocus"><Icon name="fold-horizontal" :size="15" /></button>
        <code class="time">{{ now.toFixed(1) }} / {{ L }} s<template v-if="focus"> · {{ focus.from }}–{{ focus.to }}</template></code>
        <Seg class="views" :value="state.tl.view || 'keys'" :options="VIEWS" label="How the timeline is shown" @change="state.tl.view = $event" />
        <label>Length <input type="number" :min="isAsset ? 0.1 : 1" max="600" :step="isAsset ? 0.1 : 1" :value="L" @change="A.setTimeline({ length: Math.max(0.1, Number($event.target.value) || 2) }, 'its length')"> s</label>
        <label title="Off: it plays once"><input type="checkbox" :checked="tl.loop !== false" @change="A.setTimeline({ loop: $event.target.checked ? undefined : false }, 'looping')"> Loop</label>
        <label v-if="tl.loop === false" title="When it's played to its end">then
          <select :value="tl.end || 'hold'" @change="A.setTimeline({ end: $event.target.value === 'still' ? 'still' : undefined }, 'what it does at its end')">
            <option value="hold">stays like that</option>
            <option value="still">goes back to still</option>
          </select>
        </label>
        <label v-if="hasCamera" title="Through the camera that's live (the main one, or the cuts'), as keyed: 0 (Esc: back)"><input :checked="!!state.tl.cam" type="checkbox" @change="state.tl.cam = $event.target.checked"> <Icon name="camera" /> Through the camera</label>
        <select class="add" @change="addTrack">
          <option value="">Track…</option>
          <optgroup v-if="!isAsset && hasPeople()" label="Someone: where they go, what they do">
            <option v-for="x in targets.filter((x) => x.person)" :key="x.target" :value="x.target" :disabled="tl.tracks.some((tr) => tr.target === x.target)">{{ x.label }}</option>
          </optgroup>
          <optgroup v-for="x in targets.filter((x) => !x.person && !x.camera && !x.cuts && !x.look)" :key="x.target" :label="`${x.label}: how it…`">
            <option v-for="[p, P] in PROPS" :key="p" :value="`${x.target}|${p}`">{{ x.label }} · {{ P.label }}</option>
          </optgroup>
          <optgroup v-if="!isAsset" label="The look: sky, HDRI, fog, night">
            <option v-for="(P, p) in LOOK_PROPS" :key="p" :value="`look|${p}`" :disabled="tl.tracks.some((tr) => tr.target === 'look' && tr.prop === p)">The look · {{ P.label }}</option>
          </optgroup>
          <optgroup v-if="!isAsset" label="Cameras: where they are, which one is seen through">
            <option v-for="x in targets.filter((x) => x.camera || x.cuts)" :key="x.target" :value="x.target" :disabled="tl.tracks.some((tr) => tr.target === x.target && !tr.prop)">{{ x.label }}{{ x.cuts ? ": which one, from when" : "" }}</option>
          </optgroup>
        </select>
      </template>
      <span v-else-if="isAsset" class="hint">Still: nothing moves. Pick one of its animations on the right, or make one.</span>
      <span v-else class="hint">A timeline: who goes where and does what, when; things that move; the camera. On top of the living scene.</span>
    </div>

    <div v-if="!tl" class="empty">
      <button v-if="isAsset" class="btn" @click="A.addAnimation()"><Icon name="plus" /> A new animation</button>
      <button v-else class="btn" @click="A.addTimeline()"><Icon name="plus" /> A timeline for this scene</button>
    </div>
    <div v-else-if="state.tl.view === 'graph'" class="graphview">
      <div class="glist">
        <button v-for="r in numberRows" :key="r.t" class="name" :class="{ on: isSel('track', r.t) || graphSel?.track === r.t, off: hidden.has(r.t) }"
          :title="hidden.has(r.t) ? 'Hidden: click to show it' : 'Click: hide it from the graph'" @click="toggleShown(r.t)">
          <i class="chip" :style="{ background: hidden.has(r.t) ? 'transparent' : r.color, borderColor: r.color }" />{{ label(r.tr) }}<small> · {{ propLabel(r.tr) }}</small>
        </button>
        <p v-if="!numberRows.length" class="hint pad">No number tracks yet: a thing's, a light's, the look's or a filter's (Track…). People's clips, cameras and cuts are on the Keys view.</p>
        <Toggle v-else class="fit" :value="fit" label="Each fitted" tip="Each track on its own scale (a light's power and a turn in degrees seen together); off: one scale, its numbers on the left" @change="fit = $event" />
      </div>
      <div :ref="watchGraph" class="gbox">
        <CurveGraph :tracks="graphTracks" :length="L" :now="now" :focus="focus ? [focus.from, focus.to] : null" :marks="markers" :selected="graphSel" :normalize="fit" :height="graphH" label="The timeline's curves"
          @select="G.select" @move="G.move" @ease="G.ease" @add="G.add" @remove="G.remove" @seek="G.seek" />
      </div>
    </div>
    <div v-else ref="lanes" class="lanes" @pointermove="move" @pointerup="up">
      <div class="ruler" title="Click: the playhead · Shift-drag: a focus range · double-click: a marker" @pointerdown="rulerDown" @dblclick="rulerAdd">
        <span class="name" />
        <div ref="ruler" class="lane">
          <span v-for="x in ticks" :key="x" class="tick" :style="{ left: pct(x) }">{{ x }}</span>
          <b v-for="m in markers" :key="'m' + m.i" data-marker class="marker" :class="{ on: markerOn(m) }" :style="{ left: pct(markerAt(m)) }" :title="`${m.name}: ${m.at} s (drag it; click: its name)`" @pointerdown="markerDown($event, m)">{{ m.name }}</b>
          <div v-if="focus" class="focusband" :style="{ left: pct(focus.from), width: `${((focus.to - focus.from) / L) * 100}%` }" title="The focus range: Play loops it. Drag it, or its ends" @pointerdown="focusDown($event, 'move')">
            <i class="fe from" @pointerdown="focusDown($event, 'from')" /><i class="fe to" @pointerdown="focusDown($event, 'to')" />
          </div>
          <div class="head-line" :style="{ left: pct(now) }" />
        </div>
      </div>
      <template v-for="line in lines" :key="line.key">
      <div v-if="line.agg" class="row agg">
        <button class="name" :class="{ on: line.agg.rows.some((r) => isSel('track', r.t)) }" :title="line.agg.open ? 'Fold its numbers into this row' : 'Unfold: a row per number'" :aria-expanded="line.agg.open" @click="toggleFold(line.agg.target)">
          <Icon :name="line.agg.open ? 'chevron-down' : 'chevron-right'" :size="12" />{{ label(line.agg.rows[0].tr) }}<small> · {{ line.agg.rows.length }} numbers</small>
        </button>
        <div class="lane" title="Double-click: a key of each of its numbers there (what they are now)" @pointerdown="laneDown" @dblclick="aggAdd($event, line.agg)">
          <b v-for="(m, j) in line.agg.moments" :key="j" data-key class="key moment" :class="{ on: momentOn(m), many: m.members.length > 1 }" :data-members="memberList(m)" :style="{ left: pct(momentAt(line.agg, m)) }"
            :title="momentTip(line.agg, m)" @pointerdown="momentDown($event, m)" />
          <div class="head-line" :style="{ left: pct(now) }" />
        </div>
      </div>
      <div v-else class="row" :class="{ child: line.child }">
        <button class="name" :class="{ on: isSel('track', line.row.t) }" :title="line.row.tr.target" @click="select({ kind: 'track', t: line.row.t })">
          {{ label(line.row.tr) }}<small v-if="line.row.tr.prop"> · {{ (line.row.tr.target === "look" ? LOOK_PROPS : FILTER_PROPS[line.row.tr.prop] ? FILTER_PROPS : TIMELINE_PROPS)[line.row.tr.prop]?.label }}</small>
        </button>
        <div class="lane" :title="line.row.person ? 'Double-click: a clip there' : 'Double-click: a key there (what it is now)'" @pointerdown="laneDown" @dblclick="laneAdd($event, line.row)">
          <template v-if="line.row.person">
            <div v-for="(k, i) in line.row.tr.clips || []" :key="i" data-clip class="clip" :class="{ go: k.go !== undefined, on: isSel('clip', line.row.t, i) }"
              :style="{ left: pct(atOf('clip', line.row.t, i, k.at)), width: pct(Math.max(0.15, (line.row.spans[i]?.[1] ?? k.at) - (line.row.spans[i]?.[0] ?? k.at))) }"
              :title="`${k.at} s: ${clipText(k)}`" @pointerdown="itemDown($event, 'clip', line.row.t, i, k.at)">{{ clipText(k) }}</div>
          </template>
          <template v-else>
            <b v-for="(k, i) in line.row.tr.keys || []" :key="i" data-key :data-t="line.row.t" :data-i="i" class="key" :class="{ on: keyPicked(line.row.t, i), active: isSel('tkey', line.row.t, i), cut: line.row.tr.target === 'cuts', hold: easeOf(k) === 'hold', eased: easeOf(k) !== 'smooth' && easeOf(k) !== 'hold' }" :style="{ left: pct(atOf('tkey', line.row.t, i, k[0])) }"
              :title="line.row.tr.target === 'cuts' ? `${k[0]} s: cut to ${k[1]}` : `${k[0]} s · leaves: ${easeName(k)}`" @pointerdown="itemDown($event, 'tkey', line.row.t, i, k[0])"><span v-if="line.row.tr.target === 'cuts'">{{ k[1] }}</span></b>
          </template>
          <div class="head-line" :style="{ left: pct(now) }" />
        </div>
      </div>
      </template>
      <div v-if="box" class="boxsel" :style="box" />
      <p v-if="!rows.length && isAsset" class="hint pad">{{ targets.length ? "No keys yet: ＋ Track, then double-click its lane where a key goes (move the part first: the key is how it is then)." : "To move a part, give it a name first (click it: Name), or put it in a group." }}{{ tl.motions?.length ? ` It also has ${tl.motions.length} motion${tl.motions.length > 1 ? "s" : ""} (on the right).` : "" }}</p>
      <p v-else-if="!rows.length" class="hint pad">No tracks yet: ＋ Track (someone, a named thing, the camera).</p>
    </div>
  </section>
</template>

<style scoped>
.timeline { display: flex; flex-direction: column; min-height: 0; }
.head { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 6px 8px; margin-bottom: 4px; flex-wrap: wrap; font-size: 12px; font-weight: 600; background: none; border-bottom: 1px solid var(--line); }
.head .btn { padding: 2px 10px; }
.head input[type=number] { width: 60px; }
.head label { display: flex; gap: 4px; align-items: center; color: var(--ink-2); }
.time { color: var(--ink-2); }
.anim { color: var(--accent); }
.add { width: auto; max-width: 220px; }
.tabs { display: flex; align-self: stretch; flex: none; }
.tabs button { display: flex; align-items: center; gap: 6px; border: 0; background: none; padding: 0 6px; font-weight: 600; font-size: 11.5px; cursor: default; color: var(--ink); white-space: nowrap; }
.empty { padding: 10px 12px; }
.lanes { position: relative; flex: 1; min-height: 0; overflow-y: auto; padding: 0 12px 8px; user-select: none; }
.boxsel { position: absolute; z-index: 5; border: 1px dashed var(--active); background: color-mix(in srgb, var(--active) 12%, transparent); pointer-events: none; }
.key.on.active { outline: 1.5px solid var(--ink); outline-offset: 1px; }
.ruler, .row { display: flex; align-items: stretch; }
.name { width: 150px; flex: none; text-align: left; border: 0; background: none; padding: 2px 6px; font-size: 12px; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-radius: 6px; }
.name small { color: var(--ink-2); }
.name.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.lane { position: relative; flex: 1; height: 24px; border-bottom: 1px solid var(--line); cursor: pointer; touch-action: none; }
.ruler .lane { height: 18px; }
.ruler { margin-bottom: 2px; }
.tick { position: absolute; top: 2px; transform: translateX(-50%); font-size: 10px; color: var(--ink-2); pointer-events: none; }
.head-line { position: absolute; top: 0; bottom: 0; border-left: 2px solid var(--red); pointer-events: none; z-index: 3; }
.clip { position: absolute; top: 3px; bottom: 3px; min-width: 6px; border-radius: 3px; background: #F6E3A6; border: 1px solid #D9B65A; color: #1F2433; font-size: 10px; padding: 1px 4px;
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis; cursor: grab; z-index: 2; }
.clip.go { background: #DCE6F7; border-color: #8FA6D6; }
.clip.on { outline: 2px solid var(--accent); }
.key { position: absolute; top: 6px; width: 11px; height: 11px; margin-left: -5px; background: var(--accent); transform: rotate(45deg); cursor: grab; z-index: 2; }
.key.on { background: var(--red); }
.key.hold { transform: none; border-radius: 1px; }
.key.eased { box-shadow: inset 0 0 0 3px var(--accent); background: var(--panel-3); }
.key.eased.on { box-shadow: inset 0 0 0 3px var(--red); }
.key.cut { transform: none; width: auto; height: 16px; top: 4px; margin-left: 0; padding: 0 5px; border-radius: 3px; background: var(--yellow); color: #1F2433; font: 600 10px/16px system-ui, sans-serif; white-space: nowrap; }
.key.cut.on { background: var(--red); color: #FFF; }   /* (a cut: the camera it cuts to, from there) */
/* an aggregate row: its moments (a bigger ◆ where several numbers are keyed at once); its tracks indented under it */
.agg .name { display: flex; align-items: center; gap: 4px; font-weight: 600; }
.key.moment { background: var(--ink-2); }
.key.moment.many { width: 13px; height: 13px; top: 5px; margin-left: -6px; }
.key.moment.on { background: var(--red); }
.key.moment:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
.row.child .name { padding-left: 22px; }
.row.child .lane { background: color-mix(in srgb, var(--panel-3) 35%, transparent); }
.pad { padding: 4px 0; margin: 0; }
.views { flex: none; }
.tk.solo { border-radius: 10px; }
/* a marker: a flag on the ruler, its name beside it */
.marker { position: absolute; top: 0; z-index: 4; transform: translateX(-1px); padding: 0 4px 0 5px; height: 15px; border-left: 2px solid var(--yellow); border-radius: 0 3px 3px 0; background: color-mix(in srgb, var(--yellow) 25%, var(--panel)); color: var(--ink); font: 600 9.5px/15px system-ui, sans-serif; white-space: nowrap; cursor: grab; }
.marker.on { border-left-color: var(--red); background: color-mix(in srgb, var(--red) 25%, var(--panel)); }
/* the focus range on the ruler: a lit band, its ends to drag */
.focusband { position: absolute; top: 1px; bottom: 1px; z-index: 2; border-radius: 4px; background: color-mix(in srgb, var(--active) 22%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--active) 60%, transparent); cursor: grab; }
.fe { position: absolute; top: -1px; bottom: -1px; width: 6px; background: var(--active); cursor: ew-resize; }
.fe.from { left: -3px; border-radius: 3px 0 0 3px; }
.fe.to { right: -3px; border-radius: 0 3px 3px 0; }
.graphview { flex: 1; min-height: 0; display: flex; gap: 10px; padding: 0 12px 8px; }
.glist { width: 190px; flex: none; display: flex; flex-direction: column; gap: 2px; overflow-y: auto; }
.glist .name { width: auto; display: flex; align-items: center; gap: 6px; padding: 4px 6px; }
.glist .name.off { color: var(--ink-3); }
.glist .fit { margin: 6px 6px 0; }
.chip { flex: none; width: 10px; height: 10px; border-radius: 3px; border: 2px solid; }
.gbox { flex: 1 1 0; min-width: 0; min-height: 0; }
/* (narrow: the list a row of chips over the graph, which gets the width) */
.timeline { container-type: inline-size; }
@container (max-width: 640px) {
  .graphview { flex-direction: column; gap: 4px; }
  .glist { width: auto; flex-direction: row; flex-wrap: wrap; align-items: center; overflow: visible; }
  .glist .fit { margin: 0 6px; }
}
.transport { display: flex; gap: 3px; }
.tk { display: grid; place-items: center; width: 40px; height: 28px; border: 0; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; border-radius: 4px; }
.tk.first { border-radius: 10px 4px 4px 10px; }
.tk.last { border-radius: 4px 10px 10px 4px; }
.tk.on { background: var(--key-down); box-shadow: var(--key-down-shadow); color: var(--active); }
.close { order: 99; margin-left: auto; width: 28px; height: 26px; padding: 0; border-radius: 50%; }
</style>
