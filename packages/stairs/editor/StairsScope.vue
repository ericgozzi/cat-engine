<script setup>
// The picked stairs on a screen (lines on black, as the editor's other screens): their plan on the left (each step, the
// walls of their floor faint, their foot and the way up in green) and their side on the right, step by step (how high,
// how deep), with how comfortable they are. Handles (orange): drag the top (how high: their own), the end (how long: a
// straight flight). One drag, one undo step (the sends in between join it).
import { ref, computed } from "vue";
import { sender, drag } from "catuix";
import { useEditor } from "@cat-engine/editor-api";
import { stairsLayout, stairsRise, stairsSteps } from "../index.js";

const props = defineProps({ i: { type: Number, required: true } });
const ed = useEditor();
const S = computed(() => (ed.version, ed.scene));
const st = computed(() => S.value?.stairs?.[props.i] || null);
const r2 = (v) => Math.round(v * 100) / 100;
const set = (patch, what) => ed.change(what, (s) => { const x = s.stairs[props.i]; for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete x[k]; else x[k] = v; } });

// ── the plan: their steps (a spiral's wedges), in the scene's metres, and the walls of their floor round them ──
const plan = computed(() => {
  const e = st.value;
  if (!e || !Array.isArray(e.at)) return null;
  const L = stairsLayout(S.value, e), t = e.turn || 0, c = Math.cos(t), s = Math.sin(t), [ax, az] = e.at;
  const W = (x, z) => [ax + x * c + z * s, az - x * s + z * c], sg = e.side === "left" ? 1 : -1;
  const at = (a, r) => W(Math.sin(sg * a) * r, Math.cos(sg * a) * r);
  return {
    steps: [...L.treads.map((q) => [W(q.x0, q.z0), W(q.x1, q.z0), W(q.x1, q.z1), W(q.x0, q.z1)]), ...L.wedges.map((q) => [at(q.a0, q.r0), at(q.a0, q.r1), at(q.a1, q.r1), at(q.a1, q.r0)])],
    foot: W(0, 0), up: W(0, 0.6),
  };
});
const walls = computed(() => (S.value?.walls || []).filter((w) => (w.level ?? null) === (st.value?.level ?? null)).map((w) => ({ a: w.a, b: w.b, ext: w.kind === "ext" })));

const W = 300, H = 180, PLAN = [0, 0, 168, H], SIDE = [174, 0, W - 174, H];
const frozen = ref(null);   // (the transforms, kept while dragging)
const PT = computed(() => {
  if (frozen.value) return frozen.value.plan;
  const pts = plan.value?.steps.flat() || [[0, 0]], pad = 22, xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const s = Math.min((PLAN[2] - pad * 2) / Math.max(0.3, x1 - x0), (PLAN[3] - pad * 2 - 10) / Math.max(0.3, z1 - z0));
  return { s, ox: PLAN[0] + PLAN[2] / 2 - ((x0 + x1) / 2) * s, oy: PLAN[1] + PLAN[3] / 2 + 4 - ((z0 + z1) / 2) * s };
});
const px = (p) => [PT.value.ox + p[0] * PT.value.s, PT.value.oy + p[1] * PT.value.s];
const path = (pts, closed) => pts.map((p, k) => { const [x, y] = px(p); return `${k ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; }).join(" ") + (closed ? " Z" : "");

// ── the side: step by step, the way up unrolled (how long along their middle) ──
const side = computed(() => {
  const e = st.value;
  if (!e || !Array.isArray(e.at)) return null;
  const n = stairsSteps(S.value, e), rise = stairsRise(S.value, e), P = stairsLayout(S.value, e).path;
  let run = 0;
  for (let q = 2; q < P.length - 1; q++) run += Math.hypot(P[q][0] - P[q - 1][0], P[q][1] - P[q - 1][1]);
  run = Math.max(run, e.length || 3);
  return { w: run + 0.6, h: rise + 0.4, n, rise, run, step: rise / n, tread: run / n };
});
const ST = computed(() => {
  if (frozen.value) return frozen.value.side;
  const sd = side.value;
  if (!sd) return null;
  const pad = 20, s = Math.min((SIDE[2] - pad * 2) / Math.max(0.3, sd.w), (SIDE[3] - pad * 2 - 14) / Math.max(0.3, sd.h));
  return { s, ox: SIDE[0] + SIDE[2] / 2 - (sd.w / 2) * s, gy: SIDE[1] + SIDE[3] - pad };
});
const sx = (x) => ST.value.ox + x * ST.value.s;
const sy = (y) => ST.value.gy - y * ST.value.s;
const X0 = 0.3;   // (where the first step starts on the side)
const profile = computed(() => {
  const sd = side.value;
  if (!sd || !ST.value) return "";
  let d = `M${sx(X0)} ${sy(0)}`;
  for (let k = 0; k < sd.n; k++) d += ` L${sx(X0 + k * sd.tread)} ${sy((k + 1) * sd.step)} L${sx(X0 + (k + 1) * sd.tread)} ${sy((k + 1) * sd.step)}`;
  return d;
});

const readout = computed(() => (side.value ? `${side.value.n} STEPS · ${Math.round(side.value.step * 100)}/${Math.round(side.value.tread * 100)} CM` : ""));
// how comfortable: two risers and a tread make about 63 cm (60 … 65), a riser 15 … 19 cm
const comfort = computed(() => {
  const sd = side.value;
  if (!sd) return null;
  const r = sd.step * 100, t = sd.tread * 100, pace = 2 * r + t;
  if (r > 21 || t < 20) return { ok: false, text: "STEEP" };
  if (r < 13 || pace > 70) return { ok: false, text: "SHALLOW" };
  return pace >= 58 && pace <= 66 && r >= 15 && r <= 19 ? { ok: true, text: "COMFORTABLE" } : { ok: null, text: "OK" };
});

// ── handles: drag them; each says what it changes ──
let pending = null;
const { send, later } = sender((_, p) => p && p(), () => pending);
const svg = ref(null);
const sideM = (e) => { const r = svg.value.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H; return [(x - ST.value.ox) / ST.value.s, (ST.value.gy - y) / ST.value.s]; };
function grab(e, h) {
  frozen.value = { plan: PT.value, side: ST.value };
  drag(e, (ev) => { pending = h.set(ev); later(); }, () => { send(); frozen.value = null; });
}
const handles = computed(() => {
  const sd = side.value, e = st.value, out = [];
  if (!sd || !ST.value) return out;
  out.push({ id: "rise", x: sx(X0 + sd.run), y: sy(sd.rise), cur: "ns-resize", tip: "How high they go (their own)", set: (ev) => { const [, y] = sideM(ev); return () => set({ rise: Math.max(0.3, r2(y)), to: undefined }, "the stairs: how high"); } });
  if (!e.shape || e.shape === "straight") out.push({ id: "run", x: sx(X0 + sd.run), y: sy(0), cur: "ew-resize", tip: "How long they are", set: (ev) => { const [x] = sideM(ev); return () => set({ length: Math.max(0.5, r2(x - X0)) }, "the stairs: how long"); } });
  return out;
});
</script>

<template>
  <div v-if="plan && side" class="scope">
    <div class="screen">
      <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="readout.toLowerCase()">
        <!-- the plan -->
        <rect :x="PLAN[0] + 2" :y="PLAN[1] + 2" :width="PLAN[2] - 4" :height="PLAN[3] - 4" rx="6" fill="none" stroke="#141416" />
        <path v-for="(w, k) in walls" :key="`w${k}`" :d="path([w.a, w.b], false)" fill="none" stroke="#3A3A3E" :stroke-width="w.ext ? 3 : 2" stroke-linecap="round" />
        <path v-for="(q, k) in plan.steps" :key="`t${k}`" :d="path(q, true)" fill="rgba(255,122,69,.08)" stroke="#FF7A45" stroke-width="1" />
        <line :x1="px(plan.foot)[0]" :y1="px(plan.foot)[1]" :x2="px(plan.up)[0]" :y2="px(plan.up)[1]" stroke="#2BE38B" stroke-width="1.6" />
        <circle :cx="px(plan.foot)[0]" :cy="px(plan.foot)[1]" r="3" fill="#2BE38B" />
        <text :x="PLAN[0] + PLAN[2] - 8" :y="PLAN[3] - 8" class="t end dim">PLAN</text>
        <!-- the side, step by step -->
        <rect :x="SIDE[0]" :y="SIDE[1] + 2" :width="SIDE[2] - 2" :height="SIDE[3] - 4" rx="6" fill="#050506" stroke="#141416" />
        <line :x1="SIDE[0] + 6" :y1="ST.gy" :x2="SIDE[0] + SIDE[2] - 6" :y2="ST.gy" stroke="#5A5A5E" />
        <path :d="profile" fill="none" stroke="#FF7A45" stroke-width="1.6" stroke-linejoin="round" />
        <line :x1="sx(X0)" :y1="sy(0)" :x2="sx(X0 + side.run)" :y2="sy(side.rise)" stroke="#2BE38B" stroke-width=".8" stroke-dasharray="3 3" />
        <text :x="sx(X0 + side.run) + 4" :y="sy(side.rise / 2)" class="t" fill="#ECECEE">{{ r2(side.rise) }} m</text>
        <text :x="sx(X0 + side.run / 2)" :y="ST.gy + 12" class="t mid" fill="#ECECEE">{{ r2(side.run) }} m</text>
        <text :x="SIDE[0] + SIDE[2] - 8" :y="SIDE[3] - 8" class="t end dim">SIDE</text>
        <!-- handles -->
        <g v-for="h in handles" :key="h.id" class="hd" :style="{ cursor: h.cur }" @pointerdown.stop="grab($event, h)">
          <title>{{ h.tip }}</title>
          <circle :cx="h.x" :cy="h.y" r="11" fill="transparent" />
          <rect :x="h.x - 4.5" :y="h.y - 4.5" width="9" height="9" rx="1.5" fill="#FF7A45" stroke="#000" stroke-width="1.4" />
        </g>
      </svg>
      <span class="ro tl">{{ readout }}</span>
      <span v-if="comfort" class="ro tr" :class="{ ok: comfort.ok === true, no: comfort.ok === false }">{{ comfort.text }}</span>
    </div>
  </div>
</template>

<style scoped>
.scope { padding: 4px 12px 10px; }
.screen { position: relative; aspect-ratio: 300 / 180; border-radius: 12px; background: #000; box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #18181A, 0 1px 0 4px rgba(255,255,255,.05); overflow: hidden; user-select: none; touch-action: none; }
:root:not([data-theme="dark"]) .screen { box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #E6DCC8; }
.screen > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.t { font: 500 8px var(--mono); }
.t.end { text-anchor: end; } .t.mid { text-anchor: middle; }
.t.dim { fill: #5A5A5E; }
.ro { position: absolute; top: 7px; font: 500 9px var(--mono); letter-spacing: .05em; pointer-events: none; }
.ro.tl { left: 10px; right: 90px; color: #FF7A45; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ro.tr { right: 10px; color: #BDBDC2; }
.ro.tr.ok { color: #2BE38B; } .ro.tr.no { color: #FF5C85; }
</style>
