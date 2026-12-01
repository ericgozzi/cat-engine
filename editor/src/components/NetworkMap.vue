<script setup>
// The paths' map, big (opened from the small one, PathScope.vue): the scene's whole walking network from above, lines
// on black, and how it's made, right there. Three tools (keys at the top, or M, L, A):
//   Move: drag any mark to move it; click one to pick it; drag the empty map to look round it (the wheel: closer).
//   Link: drag from a walking point to another: linked (again: unlinked); from a spot to a walking point: where people
//   come to it from.
//   Add: click on the map: a new walking point, linked to the one picked before it (a path, click by click).
// A link: click it to pick it; its bar says which way people go along it (both, one way, the other way), who goes
// along it (walking, running, cycling, driving) and unlinks it. Del takes out what's picked, Esc closes the map.
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { state, select } from "../store.js";
import * as A from "../actions.js";
import { resolveScene } from "@engine/index.js";
import { sender, drag } from "../controls.js";

const data = computed(() => (state.version, resolveScene(state.scene)));
const r3 = (v) => Math.round(v * 1000) / 1000;
const tool = ref("move");
const link = ref(null);   // a picked link: [a, b]
const box = ref(null), size = ref({ w: 900, h: 600 });
let ro = null;
onMounted(() => {
  ro = new ResizeObserver(([e]) => { size.value = { w: e.contentRect.width, h: e.contentRect.height }; });
  ro.observe(box.value);
  window.addEventListener("keydown", onKey, true);
});
onBeforeUnmount(() => { ro?.disconnect(); window.removeEventListener("keydown", onKey, true); });
const close = () => { state.netMap = false; };

// all of it, fitted; then the user's pan and zoom
const bounds = computed(() => {
  const d = data.value, pts = [...Object.values(d.nodes).map((n) => [n[0], n[1]]), ...Object.values(d.spots).map((s) => [s.x, s.z]), ...Object.values(d.places).flatMap((p) => (p.points?.length ? p.points.map((q) => [q.x, q.z]) : [[p.x, p.z]]))];
  if (!pts.length) return { cx: 0, cz: 0, r: 5 };
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: Math.max(2, x1 - x0), d: Math.max(2, z1 - z0) };
});
const view = ref(null);   // { cx, cz, s } once moved
const fitView = () => { const b = bounds.value; return { cx: b.cx, cz: b.cz, s: Math.min(size.value.w / (b.w * 1.3), size.value.h / (b.d * 1.3)) }; };
const V = computed(() => view.value || fitView());
const sx = (x) => size.value.w / 2 + (x - V.value.cx) * V.value.s;
const sz = (z) => size.value.h / 2 + (z - V.value.cz) * V.value.s;
const world = (px, py) => [V.value.cx + (px - size.value.w / 2) / V.value.s, V.value.cz + (py - size.value.h / 2) / V.value.s];
const local = (e) => { const r = box.value.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function wheel(e) {
  e.preventDefault();
  const [px, py] = local(e), [wx, wz] = world(px, py), v = V.value, s = Math.min(400, Math.max(4, v.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
  view.value = { s, cx: wx - (px - size.value.w / 2) / s, cz: wz - (py - size.value.h / 2) / s };
}

// what's on it
const edges = computed(() => (data.value.edges || []).map(([a, b, m]) => {
  const p = data.value.nodes[a], q = data.value.nodes[b];
  if (!p || !q) return null;
  const x1 = sx(p[0]), y1 = sz(p[1]), x2 = sx(q[0]), y2 = sz(q[1]);
  const on = link.value && ((link.value[0] === a && link.value[1] === b) || (link.value[0] === b && link.value[1] === a));
  const near = selNode.value && (a === selNode.value || b === selNode.value);
  return { a, b, m: m || {}, x1, y1, x2, y2, mx: (x1 + x2) / 2, my: (y1 + y2) / 2, ang: (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI, on, near };
}).filter(Boolean));
const nodes = computed(() => Object.entries(data.value.nodes).map(([name, n]) => ({ name, x: sx(n[0]), y: sz(n[1]), place: data.value.placeNodes?.includes(name), thing: A.nodeOwner(name) !== null && A.nodeOwner(name) !== undefined })));
const spots = computed(() => Object.entries(data.value.spots).map(([name, p]) => { const n = p.node && data.value.nodes[p.node]; return { name, x: sx(p.x), y: sz(p.z), rot: ((p.rot || 0) * 180) / Math.PI, from: n ? [sx(n[0]), sz(n[1])] : null }; }));
const places = computed(() => Object.entries(data.value.places).flatMap(([name, p]) => (p.points?.length ? p.points.map((q, k) => ({ key: `${name}${k}`, name, x: sx(q.x), y: sz(q.z), point: true })) : [{ key: name, name, x: sx(p.x), y: sz(p.z) }])));
const selNode = computed(() => (state.sel?.kind === "node" || (state.sel?.kind === "place" && data.value.nodes[state.sel.name]) ? state.sel.name : null));
const isSel = (kind, name) => state.sel?.kind === kind && state.sel?.name === name && state.sel?.k === undefined;
const nodeAt = (px, py, not) => nodes.value.filter((n) => n.name !== not).find((n) => Math.hypot(n.x - px, n.y - py) < 12)?.name || null;
const pickNode = (name) => select({ kind: data.value.placeNodes?.includes(name) ? "place" : "node", name });

// moving a mark (a drag: one undo step)
let pending = null;
const { send, later } = sender((_, p) => p && p(), () => pending);
function moveMark(kind, name, e) {
  if (tool.value === "link") return linkFrom(kind, name, e);
  link.value = null;
  if (kind === "node") pickNode(name); else select({ kind, name });
  view.value = { ...V.value };
  const [px0, py0] = local(e), d = data.value;
  const at0 = kind === "node" ? { x: d.nodes[name][0], z: d.nodes[name][1], y: d.nodes[name][2] } : kind === "spot" ? { x: d.spots[name].x, z: d.spots[name].z, y: d.spots[name].y } : { x: d.places[name].x, z: d.places[name].z, y: d.places[name].y, turn: d.places[name].turn };
  let moved = false;
  const set = (ev) => {
    const [px, py] = local(ev); if (!moved && Math.hypot(px - px0, py - py0) < 3) return; moved = true;
    const x = r3(at0.x + (px - px0) / V.value.s), z = r3(at0.z + (py - py0) / V.value.s);
    pending = kind === "node" ? () => A.moveNode(name, { x, y: at0.y, z }) : kind === "spot" ? () => A.moveSpot(name, { x, y: at0.y, z }) : () => A.movePlace(name, { x, y: at0.y || 0, z, turn: at0.turn || 0 });
    later();
  };
  drag(e, set, () => send());
}
// the link tool: a line from it to where the mouse is
const rubber = ref(null);   // { x1, y1, x2, y2, ok }
function linkFrom(kind, name, e) {
  if (kind === "place" && !data.value.nodes[name]) return;
  const from = kind === "spot" ? data.value.spots[name] : null, n = data.value.nodes[name];
  const x1 = from ? sx(from.x) : sx(n[0]), y1 = from ? sz(from.z) : sz(n[1]);
  e.currentTarget.setPointerCapture?.(e.pointerId);
  const el = e.currentTarget;
  const move = (ev) => { const [px, py] = local(ev), to = nodeAt(px, py, name); rubber.value = { x1, y1, x2: px, y2: py, ok: !!to }; };
  const up = (ev) => {
    el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up);
    const [px, py] = local(ev), to = nodeAt(px, py, name); rubber.value = null;
    if (!to) return;
    if (kind === "spot") { A.setSpot(name, { node: to }); return; }
    const on = (state.scene.paths?.edges || []).some(([a, b]) => (a === name && b === to) || (a === to && b === name));
    if (on) A.unlinkNodes(name, to); else A.linkNodes(name, to);
    link.value = on ? null : [name, to];
  };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up);
  move(e);
}
// the empty map: look round it (move), a new point (add)
function downEmpty(e) {
  if (e.button !== 0) return;
  const [px, py] = local(e);
  if (tool.value === "add") {
    const [x, z] = world(px, py), from = selNode.value;
    const name = A.addNodeFrom([r3(x), r3(z)], from);
    pickNode(name);
    return;
  }
  link.value = null;
  const v0 = { ...V.value };
  let moved = false;
  const el = e.currentTarget; el.setPointerCapture(e.pointerId);
  const move = (ev) => { const [qx, qy] = local(ev); if (Math.hypot(qx - px, qy - py) > 3) moved = true; view.value = { ...v0, cx: v0.cx - (qx - px) / v0.s, cz: v0.cz - (qy - py) / v0.s }; };
  const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); if (!moved) select(null); };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up);
}

// a picked link's bar
const linkInfo = computed(() => {
  if (!link.value) return null;
  const [a, b] = link.value, e = edges.value.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  if (!e) return null;
  return { a: e.a, b: e.b, x: e.mx, y: e.my, ang: e.ang, way: A.linkWay(state.scene.paths?.edges, e.a, e.b), use: A.linkUse(state.scene.paths?.edges, e.a, e.b) };
});
const USES = [{ id: "walk", icon: "footprints" }, { id: "run", icon: "wind" }, { id: "cycle", icon: "bike" }, { id: "drive", icon: "car" }];
const toggleUse = (u) => { const L = linkInfo.value, now = L.use.includes(u) ? L.use.filter((x) => x !== u) : [...L.use, u]; A.setLinkUse(L.a, L.b, now); };
const pickLink = (e, l) => { e.stopPropagation(); if (tool.value === "link") return; link.value = [l.a, l.b]; select(null); };

function onKey(e) {
  if (e.target.closest?.("input, select, textarea")) return;
  if (e.key === "Escape") { e.stopPropagation(); if (link.value) link.value = null; else close(); return; }
  const t = { m: "move", l: "link", a: "add" }[e.key.toLowerCase()];
  if (t && !e.ctrlKey && !e.metaKey) { e.stopPropagation(); tool.value = t; link.value = null; return; }
  if (e.key === "Delete" || e.key === "Backspace") {
    e.stopPropagation(); e.preventDefault();
    if (linkInfo.value) { A.unlinkNodes(linkInfo.value.a, linkInfo.value.b); link.value = null; }
    else if (state.sel?.kind === "node") A.removeNode(state.sel.name);
    else if (state.sel?.kind === "spot") A.removeSpot(state.sel.name);
  }
}
const TOOLS = [{ id: "move", icon: "move", label: "Move", key: "M" }, { id: "link", icon: "link", label: "Link", key: "L" }, { id: "add", icon: "plus", label: "Add", key: "A" }];
const counts = computed(() => ({ n: Object.keys(data.value.nodes).length, e: (data.value.edges || []).length, s: Object.keys(data.value.spots).length, p: Object.keys(data.value.places).length }));
</script>

<template>
  <Teleport to="body">
    <div class="netmap-back" @pointerdown.self="close">
      <section class="netmap" role="dialog" aria-label="The paths' map">
        <header>
          <Icon name="route" :size="15" /> <b>The paths</b>
          <small>{{ counts.n }} walking points · {{ counts.e }} links · {{ counts.s }} spots · {{ counts.p }} places</small>
          <span class="tools" role="group" aria-label="Tool">
            <button v-for="t in TOOLS" :key="t.id" :class="{ on: tool === t.id }" :aria-pressed="tool === t.id" :title="`${t.label} (${t.key})`" @click="tool = t.id; link = null"><Icon :name="t.icon" :size="14" /> {{ t.label }}</button>
          </span>
          <button class="ib" title="All of it" aria-label="Fit" @click="view = null"><Icon name="maximize" :size="14" /></button>
          <button class="ib" title="Close (Esc)" aria-label="Close" @click="close"><Icon name="x" :size="15" /></button>
        </header>
        <div ref="box" class="map" :class="tool" @wheel="wheel">
          <svg :viewBox="`0 0 ${size.w} ${size.h}`" @pointerdown="downEmpty">
            <defs>
              <pattern id="nm-grid" :width="V.s" :height="V.s" patternUnits="userSpaceOnUse" :x="sx(0)" :y="sz(0)"><circle cx="0" cy="0" r="1" fill="#202023" /></pattern>
            </defs>
            <rect :width="size.w" :height="size.h" fill="url(#nm-grid)" />
            <!-- links -->
            <g v-for="l in edges" :key="`${l.a}-${l.b}`" class="lk" @pointerdown="pickLink($event, l)">
              <line :x1="l.x1" :y1="l.y1" :x2="l.x2" :y2="l.y2" stroke="transparent" stroke-width="12" />
              <line :x1="l.x1" :y1="l.y1" :x2="l.x2" :y2="l.y2" :stroke="l.on ? '#FF7A45' : l.near ? '#5ED4E8' : '#5A5A5F'" :stroke-width="l.on ? 3 : l.near ? 2 : 1.5" :stroke-dasharray="l.m.use && !l.m.use.includes('walk') ? '6 4' : null" />
              <path v-if="l.m.oneWay" :transform="`translate(${l.mx} ${l.my}) rotate(${l.ang})`" d="M-6 -6 L5 0 L-6 6" fill="none" :stroke="l.on ? '#FF7A45' : '#BDBDC2'" stroke-width="2" />
            </g>
            <!-- spots, from their walking point -->
            <g v-for="p in spots" :key="`s${p.name}`" class="mk" @pointerdown.stop="moveMark('spot', p.name, $event)">
              <line v-if="p.from" :x1="p.from[0]" :y1="p.from[1]" :x2="p.x" :y2="p.y" stroke="#FF5C85" stroke-width="1" stroke-dasharray="3 4" opacity=".7" />
              <circle :cx="p.x" :cy="p.y" r="13" fill="transparent" />
              <g :transform="`translate(${p.x} ${p.y}) rotate(${-p.rot})`">
                <rect x="-8" y="-8" width="16" height="16" rx="3" :fill="isSel('spot', p.name) ? 'rgba(255,122,69,.25)' : '#000'" :stroke="isSel('spot', p.name) ? '#FF7A45' : '#FF5C85'" stroke-width="1.8" />
                <line x1="0" y1="3" x2="0" y2="14" :stroke="isSel('spot', p.name) ? '#FF7A45' : '#FF5C85'" stroke-width="1.8" />
              </g>
              <text :x="p.x + 12" :y="p.y + 18" class="nm sp">{{ p.name }}</text>
            </g>
            <!-- places -->
            <g v-for="p in places" :key="`p${p.key}`" class="mk" @pointerdown.stop="p.point ? select({ kind: 'place', name: p.name }) : moveMark('place', p.name, $event)">
              <path v-if="p.point" :transform="`translate(${p.x} ${p.y})`" d="M0 -6 L6 0 L0 6 L-6 0 Z" fill="#000" stroke="#FFD23F" stroke-width="1.6" />
              <g v-else :transform="`translate(${p.x} ${p.y})`"><path d="M0 0 L-6 -10 A6.5 6.5 0 1 1 6 -10 Z" :fill="isSel('place', p.name) ? '#FF7A45' : '#FFD23F'" /><circle cy="-12" r="2.2" fill="#000" /></g>
              <text :x="p.x + 9" :y="p.y - 10" class="nm pl">{{ p.name }}</text>
            </g>
            <!-- walking points -->
            <g v-for="n in nodes" :key="`n${n.name}`" class="mk" @pointerdown.stop="moveMark(n.place ? 'place' : 'node', n.name, $event)">
              <circle :cx="n.x" :cy="n.y" r="13" fill="transparent" />
              <template v-if="!n.place">
                <circle v-if="selNode === n.name" :cx="n.x" :cy="n.y" r="11" fill="none" stroke="#FF7A45" stroke-width="1.6" />
                <circle :cx="n.x" :cy="n.y" :r="selNode === n.name ? 6 : 4.5" :fill="selNode === n.name ? '#FF7A45' : n.thing ? '#B98CFF' : '#ECECEE'" />
              </template>
              <text :x="n.x + 9" :y="n.y - 8" class="nm">{{ n.name }}</text>
            </g>
            <!-- the link being drawn -->
            <line v-if="rubber" :x1="rubber.x1" :y1="rubber.y1" :x2="rubber.x2" :y2="rubber.y2" :stroke="rubber.ok ? '#2BE38B' : '#8A8A90'" stroke-width="2" stroke-dasharray="5 4" />
          </svg>
          <!-- a picked link's bar -->
          <div v-if="linkInfo" class="linkbar" :style="{ left: `${linkInfo.x}px`, top: `${linkInfo.y}px` }" @pointerdown.stop>
            <span class="lbl">{{ linkInfo.a }} – {{ linkInfo.b }}</span>
            <span class="seg">
              <!-- (the arrows turned as the link lies on the map: from a to b) -->
              <button :class="{ on: linkInfo.way === 'both' }" :aria-pressed="linkInfo.way === 'both'" title="Both ways" @click="A.setLinkWay(linkInfo.a, linkInfo.b, 'both')"><Icon name="arrow-left-right" :size="13" :style="{ transform: `rotate(${linkInfo.ang}deg)` }" /></button>
              <button :class="{ on: linkInfo.way === 'out' }" :aria-pressed="linkInfo.way === 'out'" :title="`One way: ${linkInfo.a} to ${linkInfo.b}`" @click="A.setLinkWay(linkInfo.a, linkInfo.b, 'out')"><Icon name="arrow-right" :size="13" :style="{ transform: `rotate(${linkInfo.ang}deg)` }" /></button>
              <button :class="{ on: linkInfo.way === 'in' }" :aria-pressed="linkInfo.way === 'in'" :title="`One way: ${linkInfo.b} to ${linkInfo.a}`" @click="A.setLinkWay(linkInfo.a, linkInfo.b, 'in')"><Icon name="arrow-left" :size="13" :style="{ transform: `rotate(${linkInfo.ang}deg)` }" /></button>
            </span>
            <span class="seg">
              <button v-for="u in USES" :key="u.id" :class="{ on: linkInfo.use.includes(u.id) }" :aria-pressed="linkInfo.use.includes(u.id)" :title="`${u.id[0].toUpperCase() + u.id.slice(1)} along it`" @click="toggleUse(u.id)"><Icon :name="u.icon" :size="13" /></button>
            </span>
            <button class="x" title="Unlink (Del)" aria-label="Unlink" @click="A.unlinkNodes(linkInfo.a, linkInfo.b); link = null"><Icon name="unlink" :size="13" /></button>
          </div>
          <p class="foot">{{ tool === "move" ? "Drag a mark to move it · click a link to set its way · drag the map to look round, the wheel to get closer" : tool === "link" ? "Drag from a walking point to another: linked (again: unlinked) · from a spot to a walking point: where people come from" : "Click on the map: a new walking point, linked to the one picked" }}</p>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.netmap-back { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; background: rgba(0,0,0,.45); }
.netmap { width: min(1400px, 92vw); height: min(900px, 88vh); display: flex; flex-direction: column; border-radius: 16px; background: var(--module); box-shadow: var(--module-shadow), var(--shadow); overflow: hidden; }
header { display: flex; align-items: center; gap: 8px; padding: 10px 12px; color: var(--ink); font-size: 12px; }
header small { color: var(--ink-3); font-size: 11px; }
.tools { margin-left: auto; display: flex; gap: 3px; padding: 3px; border-radius: 9px; background: var(--groove); box-shadow: var(--groove-shadow); }
.tools button { display: flex; align-items: center; gap: 5px; height: 28px; padding: 0 10px; border: 0; border-radius: 6px; background: none; color: var(--ink-2); font-size: 11px; font-weight: 600; cursor: pointer; }
.tools button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.ib { display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 8px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.map { position: relative; flex: 1; margin: 0 12px 12px; border-radius: 12px; background: #000; box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #18181A; overflow: hidden; user-select: none; touch-action: none; }
.map > svg { position: absolute; inset: 0; width: 100%; height: 100%; cursor: grab; }
.map.add > svg { cursor: crosshair; }
.map.link .mk { cursor: alias; }
.mk { cursor: move; }
.lk { cursor: pointer; }
.nm { font: 500 10px var(--mono); fill: #8A8A90; pointer-events: none; }
.nm.sp { fill: #FF5C85; } .nm.pl { fill: #FFD23F; }
.linkbar { position: absolute; transform: translate(-50%, 14px); display: flex; align-items: center; gap: 6px; padding: 5px 6px; border-radius: 10px; background: rgba(24,24,26,.96); box-shadow: 0 6px 18px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.07); white-space: nowrap; }
.linkbar .lbl { font: 600 10px var(--mono); color: #FF7A45; padding: 0 4px; }
.seg { display: flex; gap: 2px; padding: 2px; border-radius: 7px; background: #0C0C0D; }
.seg button, .linkbar .x { display: grid; place-items: center; width: 26px; height: 24px; padding: 0; border: 0; border-radius: 5px; background: none; color: #A1A1A6; cursor: pointer; }
.seg button.on { color: #FF7A45; background: #1E1E20; box-shadow: inset 0 2px 4px rgba(0,0,0,.8); }
.linkbar .x { color: #FF6B4D; }
.foot { position: absolute; left: 12px; bottom: 8px; margin: 0; font: 500 10px var(--mono); color: #6E6E73; pointer-events: none; }
</style>
