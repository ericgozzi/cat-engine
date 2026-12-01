<script setup>
// The architecture's screen (the picked wall, room, roof, stairs, floor, column, beam, terrace, pool, garden bed, fence
// or road): lines on black, as the other screens. Each element is drawn the way it's best understood, from above (the
// plan, with the walls round it faint) and/or from the side (an elevation, a section), with its numbers, and handles
// (orange) on what you'd want to change by hand:
//   a wall: its elevation, its doors, windows and arches; drag its end (length), its top (height, its own), an opening's
//   sides, a window's sill;
//   a room, a floor (no room): the plan; drag the far corner (how big: a rectangle's);
//   a roof: its footprint and its section across; drag the ridge (how high, or how steep), the eave (the overhang);
//   stairs: their plan and their section, step by step (how high, how deep, are they comfortable); drag the top (how
//   high: their own), the end (how long);
//   a column: plan and side (drag its top: how high; its side: how thick); a beam: plan and section (its depth);
//   a terrace, a garden bed: plan and side (drag the top: how high); a pool: the plan; a fence: plan and side (how high);
//   a road: its line and how wide, and across it, its lanes.
// One drag, one undo step (the sends in between join it).
import { ref, computed } from "vue";
import { state, select } from "../store.js";
import * as A from "../actions.js";
import { wallHeight, wallThickness, stairsRise, stairsSteps, stairsLayout, floorHeight, roomPoints, polygonArea, roadKind, roadLanes, ROAD_KINDS } from "@engine/scene/data.js";
import { roofOutline } from "@engine/scene/roofs.js";
import { FENCE_KINDS } from "@engine/scene/fences.js";
import { sender, drag } from "../controls.js";

const props = defineProps({ sel: { type: Object, required: true } });
const S = computed(() => (state.version, state.scene));
const r2 = (v) => Math.round(v * 100) / 100;
const KEY = { wall: "walls", roof: "roofs", stairs: "stairs", slab: "slabs", column: "columns", beam: "beams", terrace: "terraces", pool: "pools", bed: "beds", fence: "fences", road: "roads" };
const el = computed(() => (props.sel.kind === "room" ? S.value?.rooms?.[props.sel.id] : S.value?.[KEY[props.sel.kind]]?.[props.sel.i]) || null);
const kind = computed(() => props.sel.kind);
const level = computed(() => el.value?.level ?? null);
const levelH = computed(() => floorHeight(S.value, el.value?.level));

// ── the walls round it (same floor), faint: where it is ──
const ctxWalls = computed(() => (S.value?.walls || []).map((w, i) => ({ i, a: w.a, b: w.b, ext: w.kind === "ext", lv: w.level ?? null })).filter((w) => w.lv === level.value));

// ── what to draw, in metres: plan ({ main: [[x, z]…], closed, ctx: true }) and side ({ ... per kind }) ──
const plan = computed(() => {
  const e = el.value, k = kind.value;
  if (!e) return null;
  if (k === "room") return { poly: roomPoints(e), closed: true, fill: e.floor || "#D8B48A" };
  if (k === "slab") { const [x, z, w, d] = e.rect; return { poly: [[x, z], [x + w, z], [x + w, z + d], [x, z + d]], closed: true, fill: e.color || "#D2C6B6" }; }
  if (k === "roof") { const pts = roofOutline(S.value, e); return pts ? { poly: pts, closed: true, fill: e.color || "#A9483B" } : null; }
  if (["terrace", "pool", "bed"].includes(k)) return { poly: e.points, closed: true, fill: k === "pool" ? e.color || "#3FA7D6" : e.color || "#B98A5E" };
  if (k === "fence") return { poly: e.points, closed: false, gates: e.gates || [] };
  if (k === "road") return { poly: e.points.map((p) => [p[0], p[1]]), closed: false, width: e.width ?? roadKind(e).width };
  if (k === "column") { const s = e.size ?? 0.3; return { dot: { at: e.at, r: s / 2, square: e.shape === "square" } }; }
  if (k === "beam") return { poly: [e.a, e.b], closed: false, width: (e.size || [0.2, 0.25])[0] };
  if (k === "stairs") {
    const L = stairsLayout(S.value, e), t = e.turn || 0, c = Math.cos(t), s = Math.sin(t), [ax, az] = e.at;
    const W = (x, z) => [ax + x * c + z * s, az - x * s + z * c];
    return { treads: L.treads.map((q) => [W(q.x0, q.z0), W(q.x1, q.z0), W(q.x1, q.z1), W(q.x0, q.z1)]), wedges: L.wedges.length ? L.wedges.map((q) => { const at = (a, r) => W(Math.sin(a) * r, Math.cos(a) * r); return [at(q.a0, q.r0), at(q.a0, q.r1), at(q.a1, q.r1), at(q.a1, q.r0)]; }) : [], foot: W(0, 0), up: W(0, 0.6) };
  }
  return null;
});
const layout = computed(() => {
  const k = kind.value;
  if (k === "wall") return "side";
  if (["room", "slab", "pool"].includes(k)) return "plan";
  return "split";
});

// ── the screen's panels: plan on the left (or all of it), side on the right (or all of it) ──
const W = 300, H = 180;
const panels = computed(() => (layout.value === "plan" ? { plan: [0, 0, W, H] } : layout.value === "side" ? { side: [0, 0, W, H] } : { plan: [0, 0, 168, H], side: [174, 0, W - 174, H] }));
const frozen = ref(null);   // (the transforms, kept while dragging)
function fit(box, pts, pad = 22) {
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const s = Math.min((box[2] - pad * 2) / Math.max(0.3, x1 - x0), (box[3] - pad * 2 - 10) / Math.max(0.3, z1 - z0));
  return { s, ox: box[0] + box[2] / 2 - ((x0 + x1) / 2) * s, oy: box[1] + box[3] / 2 + 4 - ((z0 + z1) / 2) * s };
}
const planPts = computed(() => {
  const p = plan.value;
  if (!p) return [[0, 0]];
  if (p.dot) return [[p.dot.at[0] - 1.2, p.dot.at[1] - 1.2], [p.dot.at[0] + 1.2, p.dot.at[1] + 1.2]];
  if (p.treads) return [...p.treads.flat(), ...p.wedges.flat()];
  const pts = p.poly;
  if (p.width) { const pad = p.width / 2 + 0.3; const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]); return [[Math.min(...xs) - pad, Math.min(...zs) - pad], [Math.max(...xs) + pad, Math.max(...zs) + pad]]; }
  return pts;
});
const PT = computed(() => frozen.value?.plan || (panels.value.plan ? fit(panels.value.plan, planPts.value) : null));
const px = (p) => [PT.value.ox + p[0] * PT.value.s, PT.value.oy + p[1] * PT.value.s];
const path = (pts, closed) => pts.map((p, i) => { const [x, y] = px(p); return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; }).join(" ") + (closed ? " Z" : "");
const ctxPaths = computed(() => (PT.value ? ctxWalls.value.filter((w) => !(kind.value === "wall" && w.i === props.sel.i)).map((w) => ({ d: path([w.a, w.b], false), ext: w.ext })) : []));

// ── side views, per kind, in metres (x across, y up), fitted to the side panel ──
const side = computed(() => {
  const e = el.value, k = kind.value;
  if (!e) return null;
  if (k === "wall") {
    const L = A.wallLength(e), h = wallHeight(S.value, e);
    return { w: L, h, wall: { L, h, t: wallThickness(e), openings: e.openings || [] } };
  }
  if (k === "roof") {
    const pts = roofOutline(S.value, e) || [[0, 0], [4, 0], [4, 4], [0, 4]], xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    const span = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)), over = e.over ?? 0.3, style = e.style || (e.auto ? "hip" : "gable");
    const byH = e.rect && !e.points && !e.auto && style !== "flat" && style !== "shed";
    const pitch = e.pitch ?? 30, h = style === "flat" ? 0.15 : byH ? e.h ?? Math.round(span * 33) / 100 : style === "shed" ? span * Math.tan((pitch * Math.PI) / 180) : (span / 2) * Math.tan((pitch * Math.PI) / 180);
    return { w: span + over * 2 + 0.6, h: h + 1.2, roof: { span, over, h, style, byH, pitch } };
  }
  if (k === "stairs") {
    const n = stairsSteps(S.value, e), rise = stairsRise(S.value, e), Lay = stairsLayout(S.value, e);
    let run = 0; const P = Lay.path; for (let q = 2; q < P.length - 1; q++) run += Math.hypot(P[q][0] - P[q - 1][0], P[q][1] - P[q - 1][1]);
    run = Math.max(run, e.length || 3);
    return { w: run + 0.6, h: rise + 0.4, stairs: { n, rise, run, step: rise / n, tread: run / n } };
  }
  if (k === "column") { const h = e.h ?? levelH.value; return { w: 1.6, h: h + 0.3, col: { h, s: e.size ?? 0.3 } }; }
  if (k === "beam") { const [bw, bd] = e.size || [0.2, 0.25], top = e.y ?? levelH.value; return { w: 1.6, h: top + 0.3, beam: { bw, bd, top } }; }
  if (k === "terrace" || k === "bed") { const h = e.height ?? (k === "bed" ? 0.4 : 0.6); return { w: 2.4, h: Math.max(1.2, h + 0.6), block: { h, color: e.color || (k === "bed" ? "#8A6A4A" : "#B98A5E"), plants: k === "bed" && e.plants !== false, railing: k === "terrace" && e.railing !== false } }; }
  if (k === "fence") { const fk = FENCE_KINDS[e.kind || "railing"], h = e.height ?? fk.height; return { w: 2.4, h: Math.max(1.4, h + 0.5), fence: { h, color: e.color || fk.color } }; }
  if (k === "road") { const lanes = roadLanes(e, S.value.driveOn), wid = e.width ?? roadKind(e).width; return { w: wid + 2.4, h: 1.2, road: { wid, lanes } }; }
  return null;
});
const ST = computed(() => {
  if (frozen.value?.side) return frozen.value.side;
  const box = panels.value.side, sd = side.value;
  if (!box || !sd) return null;
  const pad = 20, s = Math.min((box[2] - pad * 2) / Math.max(0.3, sd.w), (box[3] - pad * 2 - 14) / Math.max(0.3, sd.h));
  return { s, ox: box[0] + box[2] / 2 - (sd.w / 2) * s, gy: box[1] + box[3] - pad };   // (x from the left of what's drawn; the ground at gy)
});
const sx = (x) => ST.value.ox + x * ST.value.s;
const sy = (y) => ST.value.gy - y * ST.value.s;

// ── the status line ──
const readout = computed(() => {
  const e = el.value, k = kind.value, sd = side.value;
  if (!e) return "";
  if (k === "wall") return `${e.kind === "ext" ? "OUTSIDE" : "INSIDE"} · ${r2(sd.wall.L)} × ${r2(sd.wall.h)} M · ${r2(sd.wall.t * 100)} CM THICK`;
  if (k === "room") { const pts = roomPoints(e); return `${(e.label || props.sel.id).toUpperCase()} · ${r2(polygonArea(pts))} M²`; }
  if (k === "slab") return `FLOOR · ${e.rect[2]} × ${e.rect[3]} M · ${r2(e.rect[2] * e.rect[3])} M²`;
  if (k === "roof") return `${sd.roof.style.toUpperCase()} · ${sd.roof.byH ? `${r2(sd.roof.h)} M` : `${sd.roof.pitch}°`} · +${sd.roof.over} M`;
  if (k === "stairs") return `${sd.stairs.n} STEPS · ${Math.round(sd.stairs.step * 100)}/${Math.round(sd.stairs.tread * 100)} CM`;
  if (k === "column") return `COLUMN · ${e.shape === "square" ? "SQUARE" : "ROUND"} · ${r2((e.size ?? 0.3) * 100)} CM · ${r2(sd.col.h)} M`;
  if (k === "beam") return `BEAM · ${r2(Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]))} M · ${Math.round(sd.beam.bw * 100)} × ${Math.round(sd.beam.bd * 100)} CM`;
  if (k === "terrace" || k === "bed" || k === "pool") return `${k.toUpperCase()} · ${r2(polygonArea(e.points))} M²${sd?.block ? ` · ${r2(sd.block.h)} M HIGH` : ""}`;
  if (k === "fence") { let n = 0; for (let q = 1; q < e.points.length; q++) n += Math.hypot(e.points[q][0] - e.points[q - 1][0], e.points[q][1] - e.points[q - 1][1]); return `${(FENCE_KINDS[e.kind || "railing"].label || "FENCE").toUpperCase()} · ${r2(n)} M · ${r2(sd.fence.h)} M HIGH`; }
  if (k === "road") return `${(roadKind(e).label || "ROAD").toUpperCase()} · ${r2(sd.road.wid)} M WIDE · ${sd.road.lanes.length} LANES`;
  return k.toUpperCase();
});
// a stair's comfort: two risers and a tread make about 63 cm (60 … 65), a riser 15 … 19 cm
const comfort = computed(() => {
  const st = side.value?.stairs;
  if (!st) return null;
  const r = st.step * 100, t = st.tread * 100, step = 2 * r + t;
  if (r > 21 || t < 20) return { ok: false, text: "STEEP" };
  if (r < 13 || step > 70) return { ok: false, text: "SHALLOW" };
  return step >= 58 && step <= 66 && r >= 15 && r <= 19 ? { ok: true, text: "COMFORTABLE" } : { ok: null, text: "OK" };
});

// ── handles: drag them; each says what it changes ──
let pending = null;
const { send, later } = sender((_, p) => p && p(), () => pending);
const svg = ref(null);
const toSvg = (e) => { const r = svg.value.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
const planM = (e) => { const [x, y] = toSvg(e); return [(x - PT.value.ox) / PT.value.s, (y - PT.value.oy) / PT.value.s]; };
const sideM = (e) => { const [x, y] = toSvg(e); return [(x - ST.value.ox) / ST.value.s, (ST.value.gy - y) / ST.value.s]; };
function grab(e, set) {
  frozen.value = { plan: PT.value, side: ST.value };
  drag(e, (ev) => { pending = set(ev); later(); }, () => { send(); frozen.value = null; });
}
const i = () => props.sel.i;
const sideHandles = computed(() => {
  const e = el.value, sd = side.value, k = kind.value, out = [];
  if (!e || !sd || !ST.value) return out;
  if (k === "wall") {
    const { L, h, openings } = sd.wall;
    out.push({ id: "len", x: sx(L), y: sy(h / 2), cur: "ew-resize", tip: "Its length (b moves along it)", set: (ev) => { const [x] = sideM(ev), n = Math.max(0.3, r2(x)), w = el.value, l0 = A.wallLength(w), ux = (w.b[0] - w.a[0]) / l0, uz = (w.b[1] - w.a[1]) / l0; return () => A.moveWallEnd(i(), "b", [r2(w.a[0] + ux * n), r2(w.a[1] + uz * n)]); } });
    out.push({ id: "h", x: sx(L / 2), y: sy(h), cur: "ns-resize", tip: "Its height (its own)", set: (ev) => { const [, y] = sideM(ev); return () => A.setWallHeight(i(), "own", Math.max(0.3, r2(y))); } });
    openings.forEach((o, j) => {
      const top = o.type === "window" ? (o.style === "french" ? 0 : o.sill ?? 0.9) : 0;
      const oh = o.type === "window" ? Math.min(h - 0.2, (o.style === "french" ? 2.1 : (o.sill ?? 0.9) + 1.2)) : o.type === "arch" ? o.top ?? 2.25 : 2.1;
      const mid = (top + oh) / 2;
      out.push({ id: `of${j}`, x: sx(o.from), y: sy(mid), cur: "ew-resize", small: true, tip: "Where it starts", set: (ev) => { const [x] = sideM(ev); return () => A.setOpening(i(), j, { from: Math.max(0, Math.min(r2(x), o.to - 0.3)) }); } });
      out.push({ id: `ot${j}`, x: sx(o.to), y: sy(mid), cur: "ew-resize", small: true, tip: "Where it ends", set: (ev) => { const [x] = sideM(ev); return () => A.setOpening(i(), j, { to: Math.min(L, Math.max(r2(x), o.from + 0.3)) }); } });
      if (o.type === "window" && o.style !== "french") out.push({ id: `os${j}`, x: sx((o.from + o.to) / 2), y: sy(o.sill ?? 0.9), cur: "ns-resize", small: true, tip: "Its sill", set: (ev) => { const [, y] = sideM(ev); return () => A.setOpening(i(), j, { sill: Math.max(0, Math.min(r2(y), h - 0.4)) }); } });
    });
  }
  if (k === "roof") {
    const { span, over, h, byH } = sd.roof, mid = sd.w / 2;
    if (sd.roof.style !== "flat") out.push({ id: "ridge", x: sx(sd.roof.style === "shed" ? mid + span / 2 : mid), y: sy(1 + h), cur: "ns-resize", tip: byH ? "How high its ridge is" : "How steep it is", set: (ev) => {
      const [, y] = sideM(ev), hh = Math.max(0.1, y - 1);
      if (byH) return () => A.setRoof(i(), { h: r2(hh) }, "the roof: how high");
      const run = sd.roof.style === "shed" ? span : span / 2;
      return () => A.setRoof(i(), { pitch: Math.max(1, Math.min(79, Math.round((Math.atan(hh / run) * 180) / Math.PI))) }, "the roof: how steep");
    } });
    out.push({ id: "over", x: sx(mid - span / 2 - over), y: sy(1), cur: "ew-resize", tip: "How far past the walls", set: (ev) => { const [x] = sideM(ev); return () => A.setRoof(i(), { over: Math.max(0, r2(mid - span / 2 - x)) }, "the roof: its overhang"); } });
  }
  if (k === "stairs") {
    const { rise, run } = sd.stairs, x0 = 0.3;
    out.push({ id: "rise", x: sx(x0 + run), y: sy(rise), cur: "ns-resize", tip: "How high they go (their own)", set: (ev) => { const [, y] = sideM(ev); return () => A.setStairs(i(), { rise: Math.max(0.3, r2(y)), to: undefined }, "the stairs: how high"); } });
    if (!e.shape || e.shape === "straight") out.push({ id: "run", x: sx(x0 + run), y: sy(0), cur: "ew-resize", tip: "How long they are", set: (ev) => { const [x] = sideM(ev); return () => A.setStairs(i(), { length: Math.max(0.5, r2(x - x0)) }, "the stairs: how long"); } });
  }
  if (k === "column") {
    const { h, s } = sd.col, mid = sd.w / 2;
    out.push({ id: "ch", x: sx(mid), y: sy(h), cur: "ns-resize", tip: "How high (its own: not up to the floor above)", set: (ev) => { const [, y] = sideM(ev); return () => A.setArch("column", i(), { h: Math.max(0.2, r2(y)) }); } });
    out.push({ id: "cs", x: sx(mid + s / 2), y: sy(h / 2), cur: "ew-resize", tip: "How thick", set: (ev) => { const [x] = sideM(ev); return () => A.setArch("column", i(), { size: Math.max(0.05, r2((x - mid) * 2)) }); } });
  }
  if (k === "beam") {
    const { bw, bd, top } = sd.beam, mid = sd.w / 2;
    out.push({ id: "bd", x: sx(mid), y: sy(top - bd), cur: "ns-resize", tip: "How deep", set: (ev) => { const [, y] = sideM(ev); return () => A.setArch("beam", i(), { size: [bw, Math.max(0.05, r2(top - y))] }); } });
    out.push({ id: "bw", x: sx(mid + bw / 2), y: sy(top - bd / 2), cur: "ew-resize", tip: "How wide", set: (ev) => { const [x] = sideM(ev); return () => A.setArch("beam", i(), { size: [Math.max(0.05, r2((x - mid) * 2)), bd] }); } });
  }
  if (k === "terrace" || k === "bed") out.push({ id: "bh", x: sx(sd.w / 2), y: sy(sd.block.h), cur: "ns-resize", tip: "How high", set: (ev) => { const [, y] = sideM(ev); return () => A.setArch(k, i(), { height: Math.max(0.05, r2(y)) }); } });
  if (k === "fence") out.push({ id: "fh", x: sx(sd.w / 2), y: sy(sd.fence.h), cur: "ns-resize", tip: "How high", set: (ev) => { const [, y] = sideM(ev); return () => A.setFence(i(), { height: Math.max(0.2, r2(y)) }); } });
  return out;
});
const planHandles = computed(() => {
  const e = el.value, k = kind.value, out = [];
  if (!e || !PT.value) return out;
  if (k === "room" && e.rect && !(Array.isArray(e.points) && e.points.length >= 3)) {
    const [x, z, w, d] = e.rect, [hx, hy] = px([x + w, z + d]);
    out.push({ id: "rc", x: hx, y: hy, cur: "nwse-resize", tip: "How big (the far corner)", set: (ev) => { const [mx, mz] = planM(ev); return () => A.setRoom(props.sel.id, { rect: [x, z, Math.max(0.5, r2(mx - x)), Math.max(0.5, r2(mz - z))] }, `${props.sel.id}: how big`); } });
  }
  if (k === "slab") {
    const [x, z, w, d] = e.rect, [hx, hy] = px([x + w, z + d]);
    out.push({ id: "sc", x: hx, y: hy, cur: "nwse-resize", tip: "How big (the far corner)", set: (ev) => { const [mx, mz] = planM(ev); return () => A.setSlab(i(), { rect: [x, z, Math.max(0.2, r2(mx - x)), Math.max(0.2, r2(mz - z))] }); } });
  }
  if (k === "beam") for (const end of ["a", "b"]) {
    const [hx, hy] = px(e[end]);
    out.push({ id: `be${end}`, x: hx, y: hy, cur: "move", tip: `Its end ${end}`, set: (ev) => { const p = planM(ev); return () => A.setArch("beam", i(), { [end]: [r2(p[0]), r2(p[1])] }); } });
  }
  return out;
});
const shown = (h) => [...planHandles.value, ...sideHandles.value].find((x) => x.id === h);
// a click on an opening (in the wall's elevation): pick it
const pickOpening = (j) => select({ kind: "wall", i: props.sel.i, opening: j });
const OPEN_COL = { door: "#FFD23F", window: "#5ED4E8", arch: "#B98CFF" };
const openingShape = (o) => {
  const L = side.value.wall.L, h = side.value.wall.h;
  if (o.type === "window") { const b = o.style === "french" ? 0 : o.sill ?? 0.9, t = Math.min(h - 0.15, o.style === "french" ? 2.1 : b + 1.2); return { x0: o.from, x1: Math.min(L, o.to), y0: b, y1: t, round: o.style === "round" }; }
  if (o.type === "arch") return { x0: o.from, x1: Math.min(L, o.to), y0: 0, y1: Math.min(h - 0.1, o.top ?? 2.25), arch: true };
  return { x0: o.from, x1: Math.min(L, o.to), y0: 0, y1: Math.min(h - 0.1, 2.1) };
};
</script>

<template>
  <div v-if="el" class="archscope">
    <div class="screen">
      <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="readout.toLowerCase()">
        <!-- ── the plan ── -->
        <template v-if="PT && plan">
          <rect v-if="panels.plan" :x="panels.plan[0] + 2" :y="panels.plan[1] + 2" :width="panels.plan[2] - 4" :height="panels.plan[3] - 4" rx="6" fill="none" stroke="#141416" />
          <path v-for="(w, k) in ctxPaths" :key="`c${k}`" :d="w.d" fill="none" stroke="#3A3A3E" :stroke-width="w.ext ? 3 : 2" stroke-linecap="round" />
          <template v-if="plan.poly">
            <path v-if="plan.width" :d="path(plan.poly, false)" fill="none" :stroke="kind === 'road' ? '#3A3A3E' : '#5A5A5E'" :stroke-width="Math.max(2, plan.width * PT.s)" stroke-linejoin="round" stroke-linecap="round" />
            <path :d="path(plan.poly, plan.closed)" :fill="plan.closed ? plan.fill : 'none'" :fill-opacity="plan.closed ? 0.16 : 0" stroke="#FF7A45" stroke-width="1.6" stroke-linejoin="round" />
            <circle v-for="(p, k) in plan.poly" :key="`v${k}`" :cx="px(p)[0]" :cy="px(p)[1]" r="2.2" fill="#FF7A45" />
          </template>
          <template v-if="plan.dot">
            <rect v-if="plan.dot.square" :x="px(plan.dot.at)[0] - plan.dot.r * PT.s" :y="px(plan.dot.at)[1] - plan.dot.r * PT.s" :width="plan.dot.r * 2 * PT.s" :height="plan.dot.r * 2 * PT.s" fill="rgba(255,122,69,.18)" stroke="#FF7A45" stroke-width="1.6" />
            <circle v-else :cx="px(plan.dot.at)[0]" :cy="px(plan.dot.at)[1]" :r="plan.dot.r * PT.s" fill="rgba(255,122,69,.18)" stroke="#FF7A45" stroke-width="1.6" />
          </template>
          <template v-if="plan.treads">
            <path v-for="(q, k) in [...plan.treads, ...plan.wedges]" :key="`t${k}`" :d="path(q, true)" fill="rgba(255,122,69,.08)" stroke="#FF7A45" stroke-width="1" />
            <line :x1="px(plan.foot)[0]" :y1="px(plan.foot)[1]" :x2="px(plan.up)[0]" :y2="px(plan.up)[1]" stroke="#2BE38B" stroke-width="1.6" />
            <circle :cx="px(plan.foot)[0]" :cy="px(plan.foot)[1]" r="3" fill="#2BE38B" />
          </template>
          <template v-if="kind === 'fence'">
            <circle v-for="(g, k) in plan.gates" :key="`g${k}`" r="3.5" fill="#FFD23F" :cx="0" :cy="0" :transform="`translate(${(() => { const P = plan.poly; let n = 0; for (let q = 1; q < P.length; q++) { const l = Math.hypot(P[q][0] - P[q - 1][0], P[q][1] - P[q - 1][1]); if (n + l >= g.at) { const f = (g.at - n) / l; return px([P[q - 1][0] + (P[q][0] - P[q - 1][0]) * f, P[q - 1][1] + (P[q][1] - P[q - 1][1]) * f]).join(' '); } n += l; } return px(P.at(-1)).join(' '); })()})`" />
          </template>
          <text v-if="panels.plan" :x="panels.plan[0] + panels.plan[2] - 8" :y="panels.plan[3] - 8" class="t end dim">PLAN</text>
        </template>

        <!-- ── the side ── -->
        <template v-if="ST && side">
          <rect v-if="layout === 'split'" :x="panels.side[0]" :y="panels.side[1] + 2" :width="panels.side[2] - 2" :height="panels.side[3] - 4" rx="6" fill="#050506" stroke="#141416" />
          <line :x1="(panels.side[0]) + 6" :y1="ST.gy" :x2="panels.side[0] + panels.side[2] - 6" :y2="ST.gy" stroke="#5A5A5E" />
          <!-- a wall, from the front: its openings -->
          <template v-if="side.wall">
            <rect :x="sx(0)" :y="sy(side.wall.h)" :width="side.wall.L * ST.s" :height="side.wall.h * ST.s" fill="rgba(236,236,238,.06)" stroke="#ECECEE" stroke-width="1.4" />
            <g v-for="(o, j) in side.wall.openings" :key="`o${j}`" class="op" @click="pickOpening(j)">
              <path v-if="openingShape(o).arch" :d="`M${sx(openingShape(o).x0)} ${sy(0)} L${sx(openingShape(o).x0)} ${sy(openingShape(o).y1 - (openingShape(o).x1 - openingShape(o).x0) / 2)} A${((openingShape(o).x1 - openingShape(o).x0) / 2) * ST.s} ${((openingShape(o).x1 - openingShape(o).x0) / 2) * ST.s} 0 0 1 ${sx(openingShape(o).x1)} ${sy(openingShape(o).y1 - (openingShape(o).x1 - openingShape(o).x0) / 2)} L${sx(openingShape(o).x1)} ${sy(0)}`" fill="#000" :stroke="OPEN_COL.arch" :stroke-width="sel.opening === j ? 2.4 : 1.4" />
              <ellipse v-else-if="openingShape(o).round" :cx="sx((openingShape(o).x0 + openingShape(o).x1) / 2)" :cy="sy((openingShape(o).y0 + openingShape(o).y1) / 2)" :rx="((openingShape(o).x1 - openingShape(o).x0) / 2) * ST.s" :ry="((openingShape(o).y1 - openingShape(o).y0) / 2) * ST.s" fill="#000" :stroke="OPEN_COL.window" :stroke-width="sel.opening === j ? 2.4 : 1.4" />
              <rect v-else :x="sx(openingShape(o).x0)" :y="sy(openingShape(o).y1)" :width="(openingShape(o).x1 - openingShape(o).x0) * ST.s" :height="(openingShape(o).y1 - openingShape(o).y0) * ST.s" fill="#000" :stroke="OPEN_COL[o.type] || '#FFD23F'" :stroke-width="sel.opening === j ? 2.4 : 1.4" />
              <text :x="sx((o.from + o.to) / 2)" :y="sy(openingShape(o).y1) - 4" class="t mid" :fill="OPEN_COL[o.type] || '#FFD23F'">{{ r2(o.to - o.from) }}</text>
            </g>
            <text :x="sx(side.wall.L / 2)" :y="ST.gy + 12" class="t mid" fill="#ECECEE">{{ r2(side.wall.L) }} m</text>
            <text :x="sx(0) - 4" :y="sy(side.wall.h / 2)" class="t end" fill="#ECECEE">{{ r2(side.wall.h) }}</text>
            <text :x="sx(0)" :y="ST.gy + 12" class="t" fill="#2BE38B">a</text><text :x="sx(side.wall.L)" :y="ST.gy + 12" class="t end" fill="#FF6B4D">b</text>
          </template>
          <!-- a roof, across -->
          <template v-if="side.roof">
            <rect :x="sx(side.w / 2 - side.roof.span / 2)" :y="sy(1)" :width="0.15 * ST.s" :height="1 * ST.s" fill="#3A3A3E" />
            <rect :x="sx(side.w / 2 + side.roof.span / 2) - 0.15 * ST.s" :y="sy(1)" :width="0.15 * ST.s" :height="1 * ST.s" fill="#3A3A3E" />
            <path v-if="side.roof.style === 'flat'" :d="`M${sx(side.w / 2 - side.roof.span / 2 - side.roof.over)} ${sy(1)} L${sx(side.w / 2 + side.roof.span / 2 + side.roof.over)} ${sy(1)} L${sx(side.w / 2 + side.roof.span / 2 + side.roof.over)} ${sy(1.15)} L${sx(side.w / 2 - side.roof.span / 2 - side.roof.over)} ${sy(1.15)} Z`" fill="rgba(169,72,59,.25)" stroke="#FF7A45" stroke-width="1.6" />
            <path v-else-if="side.roof.style === 'shed'" :d="`M${sx(side.w / 2 - side.roof.span / 2 - side.roof.over)} ${sy(1 - side.roof.over * side.roof.h / side.roof.span)} L${sx(side.w / 2 + side.roof.span / 2)} ${sy(1 + side.roof.h)}`" fill="none" stroke="#FF7A45" stroke-width="2" />
            <path v-else :d="`M${sx(side.w / 2 - side.roof.span / 2 - side.roof.over)} ${sy(1 - side.roof.over * side.roof.h / (side.roof.span / 2))} L${sx(side.w / 2)} ${sy(1 + side.roof.h)} L${sx(side.w / 2 + side.roof.span / 2 + side.roof.over)} ${sy(1 - side.roof.over * side.roof.h / (side.roof.span / 2))}`" fill="rgba(169,72,59,.15)" stroke="#FF7A45" stroke-width="2" stroke-linejoin="round" />
            <line :x1="sx(side.w / 2)" :y1="sy(1)" :x2="sx(side.w / 2)" :y2="sy(1 + side.roof.h)" stroke="#5A5A5E" stroke-dasharray="2 3" />
            <text :x="sx(side.w / 2) + 4" :y="sy(1 + side.roof.h / 2)" class="t" fill="#ECECEE">{{ r2(side.roof.h) }} m</text>
          </template>
          <!-- stairs, step by step -->
          <template v-if="side.stairs">
            <path :d="Array.from({ length: side.stairs.n }, (_, k) => `L${sx(0.3 + k * side.stairs.tread)} ${sy((k + 1) * side.stairs.step)} L${sx(0.3 + (k + 1) * side.stairs.tread)} ${sy((k + 1) * side.stairs.step)}`).join(' ').replace(/^L/, `M${sx(0.3)} ${sy(0)} L`)" fill="none" stroke="#FF7A45" stroke-width="1.6" stroke-linejoin="round" />
            <line :x1="sx(0.3)" :y1="sy(0)" :x2="sx(0.3 + side.stairs.run)" :y2="sy(side.stairs.rise)" stroke="#2BE38B" stroke-width=".8" stroke-dasharray="3 3" />
            <text :x="sx(0.3 + side.stairs.run) + 4" :y="sy(side.stairs.rise / 2)" class="t" fill="#ECECEE">{{ r2(side.stairs.rise) }} m</text>
            <text :x="sx(0.3 + side.stairs.run / 2)" :y="ST.gy + 12" class="t mid" fill="#ECECEE">{{ r2(side.stairs.run) }} m</text>
          </template>
          <!-- a column, a beam -->
          <template v-if="side.col">
            <rect :x="sx(side.w / 2 - side.col.s / 2)" :y="sy(side.col.h)" :width="side.col.s * ST.s" :height="side.col.h * ST.s" fill="rgba(236,231,222,.15)" stroke="#FF7A45" stroke-width="1.6" />
            <text :x="sx(side.w / 2) + side.col.s * ST.s / 2 + 4" :y="sy(side.col.h) + 10" class="t" fill="#ECECEE">{{ r2(side.col.h) }} m</text>
          </template>
          <template v-if="side.beam">
            <line :x1="sx(0.1)" :y1="sy(side.beam.top)" :x2="sx(side.w - 0.1)" :y2="sy(side.beam.top)" stroke="#3A3A3E" stroke-width="2" />
            <rect :x="sx(side.w / 2 - side.beam.bw / 2)" :y="sy(side.beam.top)" :width="side.beam.bw * ST.s" :height="side.beam.bd * ST.s" fill="rgba(138,106,74,.4)" stroke="#FF7A45" stroke-width="1.6" />
            <text :x="sx(side.w / 2)" :y="sy(side.beam.top - side.beam.bd) + 12" class="t mid" fill="#ECECEE">{{ Math.round(side.beam.bw * 100) }} × {{ Math.round(side.beam.bd * 100) }}</text>
          </template>
          <!-- a terrace, a bed, a fence -->
          <template v-if="side.block">
            <rect :x="sx(0.4)" :y="sy(side.block.h)" :width="(side.w - 0.8) * ST.s" :height="side.block.h * ST.s" :fill="side.block.color" fill-opacity=".25" stroke="#FF7A45" stroke-width="1.6" />
            <path v-if="side.block.railing" :d="`M${sx(0.4)} ${sy(side.block.h + 0.9)} L${sx(side.w - 0.4)} ${sy(side.block.h + 0.9)}`" stroke="#8A8A90" stroke-width="1" />
            <g v-if="side.block.plants" fill="#2BE38B"><circle v-for="k in 5" :key="k" :cx="sx(0.4 + (k * (side.w - 0.8)) / 6)" :cy="sy(side.block.h + 0.12)" r="4" /></g>
            <text :x="sx(side.w - 0.4) + 4" :y="sy(side.block.h / 2)" class="t" fill="#ECECEE">{{ r2(side.block.h) }} m</text>
          </template>
          <template v-if="side.fence">
            <g :stroke="side.fence.color" stroke-width="1.4"><line v-for="k in 9" :key="k" :x1="sx(0.2 + (k * (side.w - 0.4)) / 10)" :y1="sy(0)" :x2="sx(0.2 + (k * (side.w - 0.4)) / 10)" :y2="sy(side.fence.h)" /></g>
            <line :x1="sx(0.2)" :y1="sy(side.fence.h)" :x2="sx(side.w - 0.2)" :y2="sy(side.fence.h)" stroke="#FF7A45" stroke-width="1.8" />
            <text :x="sx(side.w - 0.2) + 4" :y="sy(side.fence.h / 2)" class="t" fill="#ECECEE">{{ r2(side.fence.h) }} m</text>
          </template>
          <!-- a road, across: its lanes -->
          <template v-if="side.road">
            <rect :x="sx(1.2)" :y="sy(0.12)" :width="side.road.wid * ST.s" :height="0.12 * ST.s" fill="#3A3A3E" stroke="#FF7A45" stroke-width="1.2" />
            <g v-for="(l, k) in side.road.lanes" :key="`l${k}`">
              <line :x1="sx(1.2 + side.road.wid / 2 + ((l.at ?? 0) * side.road.wid) / 2 + (l.kerb ? Math.sign(l.at || 1) * 0.6 : 0))" :y1="sy(0.12)" :x2="sx(1.2 + side.road.wid / 2 + ((l.at ?? 0) * side.road.wid) / 2 + (l.kerb ? Math.sign(l.at || 1) * 0.6 : 0))" :y2="sy(0.8)" :stroke="(l.use || []).includes('drive') ? '#FFD23F' : '#2BE38B'" stroke-width="1.6" />
              <path v-if="l.way" :transform="`translate(${sx(1.2 + side.road.wid / 2 + ((l.at ?? 0) * side.road.wid) / 2)} ${sy(0.9)}) rotate(${l.way === 'on' ? -90 : 90})`" d="M-3 -3 L3 0 L-3 3" fill="none" stroke="#ECECEE" stroke-width="1.2" />
            </g>
            <text :x="sx(1.2 + side.road.wid / 2)" :y="ST.gy + 12" class="t mid" fill="#ECECEE">{{ r2(side.road.wid) }} m</text>
          </template>
          <text v-if="layout === 'split'" :x="panels.side[0] + panels.side[2] - 8" :y="panels.side[3] - 8" class="t end dim">{{ kind === "wall" ? "FRONT" : kind === "road" ? "ACROSS" : "SIDE" }}</text>
        </template>

        <!-- ── handles ── -->
        <g v-for="h in [...planHandles, ...sideHandles]" :key="h.id" class="hd" :style="{ cursor: h.cur }" @pointerdown.stop="grab($event, h.set)">
          <title>{{ h.tip }}</title>
          <circle :cx="h.x" :cy="h.y" r="11" fill="transparent" />
          <rect :x="h.x - (h.small ? 3.5 : 4.5)" :y="h.y - (h.small ? 3.5 : 4.5)" :width="h.small ? 7 : 9" :height="h.small ? 7 : 9" rx="1.5" fill="#FF7A45" stroke="#000" stroke-width="1.4" />
        </g>
      </svg>
      <span class="ro tl" :class="{ room: !!comfort }">{{ readout }}</span>
      <span v-if="comfort" class="ro tr" :class="{ ok: comfort.ok === true, no: comfort.ok === false }">{{ comfort.text }}</span>
    </div>
  </div>
</template>

<style scoped>
.archscope { padding: 4px 12px 10px; }
.screen { position: relative; aspect-ratio: 300 / 180; border-radius: 12px; background: #000; box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #18181A, 0 1px 0 4px rgba(255,255,255,.05); overflow: hidden; user-select: none; touch-action: none; }
:root:not([data-theme="dark"]) .screen { box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #E6DCC8; }
.screen > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.t { font: 500 8px var(--mono); }
.t.end { text-anchor: end; } .t.mid { text-anchor: middle; }
.t.dim { fill: #5A5A5E; }
.op { cursor: pointer; }
.hd rect { transition: transform .1s; }
.ro { position: absolute; top: 7px; font: 500 9px var(--mono); letter-spacing: .05em; pointer-events: none; }
.ro.tl { left: 10px; right: 10px; color: #FF7A45; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ro.tl.room { right: 90px; }
.ro.tr { right: 10px; color: #BDBDC2; }
.ro.tr.ok { color: #2BE38B; } .ro.tr.no { color: #FF5C85; }
</style>
