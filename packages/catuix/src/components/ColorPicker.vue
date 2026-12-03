<script setup>
// The colour picker (colorpick.js opens it, beside the colour field clicked): colour in OKLCH (color.js), five ways to
// find it, the same top and bottom on each.
//   Top: before | now (click "before" to go back), the hex and oklch(), "?" (the colour page), close.
//   Mountain: the colours a screen can show, in 3D (drag: spin it; the wheel: move the slice); under it the slice at
//     its lightness (hue across, chroma up; black: past the screen's edge): click or drag on it.
//   Planet: a globe, hue round it, light at the top (drag: turn it; click: pick), the depth fader towards grey.
//   Light: it on a ball in the sun, the shade, a night, a lamp, tone-mapped as the view does (the scene's own light, or
//     the usual), and how much light it reflects (real paints: charcoal … snow).
//   Palette: the scene's colours by how they look (OKLab; drag: turn), the two most alike joined; a click uses one.
//   Harmony: the hues at its lightness, a harmony marked, its colours to use.
//   Bottom: L C H on ring knobs, the hex to type, the eyedropper (any colour on the screen), the recent ones.
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from "vue";
import { picker, setPicked, closePicker, dragOn, dragOff } from "../colorpick.js";
import { hooks } from "../hooks.js";
import Fader from "./Fader.vue";
import Help from "./Help.vue";
import Icon from "./Icon.vue";
import RingKnob from "./RingKnob.vue";
import Seg from "./Seg.vue";
import Toggle from "./Toggle.vue";
import { hexToOklch, oklchToHex, oklchToLinear, inGamut, maxChroma, clampToGamut, albedo as albedoOf, litHex, HARMONIES, scheme, hexToLinear, linearToOklab, difference } from "../color.js";

const W = 380;
const TABS = [{ id: "mountain", icon: "mountain", label: "Mountain" }, { id: "planet", icon: "earth", label: "Planet" }, { id: "light", icon: "sun", label: "Light" }, { id: "palette", icon: "sparkles", label: "Palette" }, { id: "harmony", icon: "aperture", label: "Harmony" }];
const TAB_TIP = {
  mountain: "The colours a screen can show, in 3D. Drag to spin it, the wheel moves the slice; pick on the slice below.",
  planet: "A globe of colour: hue round it, light at the top, dark below. Drag to turn it, click to pick; Depth goes towards grey.",
  light: "The colour as the view will show it: lit, then tone-mapped. And how much light it reflects, as real materials do.",
  palette: "The scene's colours, placed by how they look. The two most alike are joined. Click one to use it.",
  harmony: "Colours that go with it, at the same lightness. Click the ring for a hue, a colour below to use it.",
};
const tab = ref((() => { try { return localStorage.getItem("editor-color-tab") || "mountain"; } catch { return "mountain"; } })());
watch(tab, (t) => { try { localStorage.setItem("editor-color-tab", t); } catch {} nextTick(draw); });

// the colour now, as L C H (kept as picked: hue stays when it's grey)
const lch = ref(hexToOklch(picker.hex));
watch(() => picker.open, (o) => { if (o) { lch.value = hexToOklch(picker.hex); nextTick(draw); } });
const hex = computed(() => picker.hex);
const r3 = (v) => Math.round(v * 1000) / 1000;
function pick({ L = lch.value.L, C = lch.value.C, H = lch.value.H } = {}, live = false) {
  L = Math.min(1, Math.max(0, L)); H = ((H % 360) + 360) % 360;
  const c = clampToGamut(L, Math.max(0, C), H);
  lch.value = { L, C: c, H, wanted: C };
  setPicked(oklchToHex(L, c, H), live);
}
const outOfGamut = computed(() => lch.value.wanted !== undefined && lch.value.wanted - lch.value.C > 0.005);
const oklchText = computed(() => `oklch(${r3(lch.value.L)} ${r3(lch.value.C)} ${Math.round(lch.value.H)})`);

// where it opens: beside the field, kept on the screen
const pos = computed(() => {
  const a = picker.at, H = 600, x = a.x + a.w + 10 + W < innerWidth ? a.x + a.w + 10 : Math.max(8, a.x - W - 10);
  return { left: `${x}px`, top: `${Math.max(8, Math.min(innerHeight - H - 8, a.y - 40))}px` };
});
const box = ref(null);
const away = (e) => { if (picker.open && box.value && !box.value.contains(e.target) && !(e.target instanceof HTMLInputElement && e.target.type === "color") && !e.target.closest?.(".helppop, .hp-back, .bubble")) closePicker(true); };
const key = (e) => { if (!picker.open) return; if (e.key === "Escape") { e.stopPropagation(); closePicker(false); } else if (e.key === "Enter" && !e.target.matches?.("input")) closePicker(true); };
onMounted(() => { addEventListener("pointerdown", away, true); addEventListener("keydown", key, true); });
onBeforeUnmount(() => { removeEventListener("pointerdown", away, true); removeEventListener("keydown", key, true); });

// ── a table of the screen's edge (max chroma by L and H), to draw fast ──
const TL = 50, TH = 180, table = new Float32Array((TL + 1) * TH);
for (let i = 0; i <= TL; i++) for (let j = 0; j < TH; j++) table[i * TH + j] = maxChroma(i / TL, j * 2);
const maxC = (L, H) => { const i = Math.min(TL, Math.max(0, Math.round(L * TL))), j = Math.round((((H % 360) + 360) % 360) / 2) % TH; return table[i * TH + j]; };
const rgbOf = (L, C, H) => { const v = oklchToLinear(L, C, H); return v.map((x) => Math.round(Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055)) * 255)); };

// ── drawing (the tab's canvases) ──
const cv = ref(null), cv2 = ref(null);
const view = ref({ yaw: -30, pitch: 18 });
function draw() {
  if (!picker.open) return;
  if (tab.value === "mountain") drawMountain();
  else if (tab.value === "planet") drawPlanet();
  else if (tab.value === "palette") drawPalette();
  else if (tab.value === "harmony") drawHarmony();
}
watch(() => [lch.value, view.value.yaw, view.value.pitch], () => requestAnimationFrame(draw), { deep: true });

function ctxOf(c) { const x = c.getContext("2d"); x.clearRect(0, 0, c.width, c.height); return x; }
// the mountain: dots of the screen's edge, ring by ring of lightness, spun by yaw; the slice ring; the picked one
function drawMountain() {
  const c = cv.value, c2 = cv2.value;
  if (!c || !c2) return;
  const g = ctxOf(c), w = c.width, h = c.height, S = 330, cx = w / 2, base = h - 18, top = h - 40;
  const pts = [];
  for (let i = 2; i <= TL - 1; i += 2) for (let j = 0; j < TH; j += 3) {
    const L = i / TL, H = j * 2, C = table[i * TH + j], a = (H + view.value.yaw) * Math.PI / 180;
    pts.push({ x: cx + Math.cos(a) * C * S, y: base - L * top + Math.sin(a) * C * S * 0.34, z: Math.sin(a), L, C, H });
  }
  pts.sort((p, q) => p.z - q.z);
  for (const p of pts) { const [r, gg, b] = rgbOf(p.L, p.C, p.H); g.globalAlpha = p.z < 0 ? 0.35 : 1; g.fillStyle = `rgb(${r},${gg},${b})`; g.beginPath(); g.arc(p.x, p.y, 2.4, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  const { L, C, H } = lch.value, sy = base - L * top;
  g.strokeStyle = "rgba(255,255,255,.7)"; g.setLineDash([3, 4]); g.beginPath(); g.ellipse(cx, sy, 0.3 * S, 0.3 * S * 0.34, 0, 0, 7); g.stroke(); g.setLineDash([]);
  g.strokeStyle = "#5A5A5E"; g.beginPath(); g.moveTo(cx, base + 4); g.lineTo(cx, base - top - 6); g.stroke();
  const a = (H + view.value.yaw) * Math.PI / 180;
  g.strokeStyle = "#FFFFFF"; g.lineWidth = 2; g.beginPath(); g.arc(cx + Math.cos(a) * C * S, sy + Math.sin(a) * C * S * 0.34, 7, 0, 7); g.stroke(); g.lineWidth = 1;
  // the slice: hue across, chroma up (0 … 0.37), black where the screen can't
  const g2 = c2.getContext("2d"), W2 = c2.width, H2 = c2.height, img = g2.createImageData(W2, H2);
  for (let x = 0; x < W2; x++) {
    const hh = (x / W2) * 360, edge = maxC(L, hh);
    for (let y = 0; y < H2; y++) {
      const cc = (1 - y / H2) * 0.37, k = (y * W2 + x) * 4;
      if (cc > edge) { img.data[k] = img.data[k + 1] = img.data[k + 2] = 0; }
      else { const [r, gg, b] = rgbOf(L, cc, hh); img.data[k] = r; img.data[k + 1] = gg; img.data[k + 2] = b; }
      img.data[k + 3] = 255;
    }
  }
  g2.putImageData(img, 0, 0);
  g2.strokeStyle = "#FFFFFF"; g2.lineWidth = 2; g2.beginPath(); g2.arc((H / 360) * W2, (1 - C / 0.37) * H2, 5, 0, 7); g2.stroke();
}
// the planet: each pixel of the globe, turned by yaw and pitch; lat → L, lon → H, chroma: depth × the edge
const depth = ref(0.9);
function sphereAt(px, py, R, w, h) {
  const x = (px - w / 2) / R, y = -(py - h / 2) / R, d = x * x + y * y;
  if (d > 1) return null;
  const z = Math.sqrt(1 - d), p = (view.value.pitch * Math.PI) / 180, yw = (view.value.yaw * Math.PI) / 180;
  const y2 = y * Math.cos(p) + z * Math.sin(p), z2 = -y * Math.sin(p) + z * Math.cos(p);
  const lat = Math.asin(Math.max(-1, Math.min(1, y2))), lon = Math.atan2(x, z2) - yw;
  return { L: 0.5 + 0.45 * (lat / (Math.PI / 2)), H: (((lon * 180) / Math.PI) % 360 + 360) % 360, shade: 0.6 + 0.4 * z };
}
function onSphere(L, H, R, w, h) {
  const lat = Math.asin(Math.max(-1, Math.min(1, (L - 0.5) / 0.45))) , lon = (H * Math.PI) / 180 + (view.value.yaw * Math.PI) / 180, p = (view.value.pitch * Math.PI) / 180;
  const x = Math.cos(lat) * Math.sin(lon), y2 = Math.sin(lat), z2 = Math.cos(lat) * Math.cos(lon);
  const y = y2 * Math.cos(p) - z2 * Math.sin(p), z = y2 * Math.sin(p) + z2 * Math.cos(p);
  return { x: w / 2 + x * R, y: h / 2 - y * R, front: z > 0 };
}
function drawPlanet() {
  const c = cv.value;
  if (!c) return;
  const g = ctxOf(c), w = c.width, h = c.height, R = Math.min(w, h) / 2 - 14, img = g.createImageData(w, h);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const s = sphereAt(px, py, R, w, h), k = (py * w + px) * 4;
    if (!s) continue;
    const [r, gg, b] = rgbOf(s.L, maxC(s.L, s.H) * depth.value, s.H);
    img.data[k] = r * s.shade; img.data[k + 1] = gg * s.shade; img.data[k + 2] = b * s.shade; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const me = onSphere(lch.value.L, lch.value.H, R, w, h), op = onSphere(lch.value.L, lch.value.H + 180, R, w, h);
  g.lineWidth = 2; g.strokeStyle = "#FFFFFF";
  if (me.front) { g.beginPath(); g.arc(me.x, me.y, 7, 0, 7); g.stroke(); }
  if (op.front) { g.setLineDash([2, 3]); g.beginPath(); g.arc(op.x, op.y, 6, 0, 7); g.stroke(); g.setLineDash([]); }
  if (me.front && op.front) { g.globalAlpha = 0.6; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(me.x, me.y); g.lineTo(op.x, op.y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  g.lineWidth = 1;
}
// the palette: the scene's colours in OKLab (a, b round; L up), turned by yaw
// (what's being edited: the app says, hooks.colors.palette())
const sceneCols = computed(() => (picker.open ? hooks.colors.palette() || [] : []));
const stars = computed(() => [...sceneCols.value.map((c) => ({ ...c, me: false })), { hex: hex.value, n: 0, me: true }]);
const twins = computed(() => {
  let best = null;
  const s = stars.value;
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) { const d = difference(s[i].hex, s[j].hex); if (d > 0.001 && (!best || d < best.d)) best = { d, a: s[i].hex, b: s[j].hex }; }
  return best && best.d < 0.06 ? best : null;
});
let starPos = [];
function drawPalette() {
  const c = cv.value;
  if (!c) return;
  const g = ctxOf(c), w = c.width, h = c.height, cx = w / 2, gy = h - 40, a = (view.value.yaw * Math.PI) / 180;
  g.strokeStyle = "#2A2A2D"; g.beginPath(); g.ellipse(cx, gy, w * 0.4, 36, 0, 0, 7); g.stroke(); g.beginPath(); g.moveTo(cx, gy + 6); g.lineTo(cx, 18); g.stroke();
  starPos = stars.value.map((s) => {
    const [L, A, B] = linearToOklab(hexToLinear(s.hex)), x = A * Math.cos(a) - B * Math.sin(a), z = A * Math.sin(a) + B * Math.cos(a);
    return { ...s, x: cx + x * 560, gy: gy + z * 120, y: gy + z * 120 - L * (h - 80), z };
  }).sort((p, q) => q.z - p.z);
  if (twins.value) { const p = starPos.find((s) => s.hex === twins.value.a), q = starPos.find((s) => s.hex === twins.value.b); if (p && q) { g.strokeStyle = "#FF5C85"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); g.lineWidth = 1; } }
  for (const s of starPos) {
    g.strokeStyle = "#2A2A2D"; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x, s.gy); g.stroke(); g.setLineDash([]);
    g.fillStyle = s.hex; g.beginPath(); g.arc(s.x, s.y, s.me ? 8 : 4 + Math.min(4, s.n), 0, 7); g.fill();
    g.strokeStyle = s.me ? "#FFFFFF" : "#000000"; g.lineWidth = s.me ? 2 : 1; g.stroke(); g.lineWidth = 1;
  }
}
// harmony: the ring of hues at its lightness, the harmony's marks
const harmony = ref("triad");
const schemeNow = computed(() => scheme(lch.value, harmony.value));
function drawHarmony() {
  const c = cv.value;
  if (!c) return;
  const g = ctxOf(c), w = c.width, h = c.height, cx = w / 2, cy = h / 2, r0 = 62, r1 = Math.min(w, h) / 2 - 10, { L } = lch.value;
  for (let d = 0; d < 360; d += 2) {
    const a0 = ((d - 90) * Math.PI) / 180, a1 = ((d + 2.5 - 90) * Math.PI) / 180, [r, gg, b] = rgbOf(L, maxC(L, d) * 0.95, d);
    g.fillStyle = `rgb(${r},${gg},${b})`; g.beginPath(); g.arc(cx, cy, r1, a0, a1); g.arc(cx, cy, r0, a1, a0, true); g.fill();
  }
  const offs = HARMONIES[harmony.value].offsets;
  offs.forEach((o, k) => {
    const hh = lch.value.H + o, a = ((hh - 90) * Math.PI) / 180, x = cx + Math.cos(a) * (r0 + r1) / 2, y = cy + Math.sin(a) * (r0 + r1) / 2;
    g.strokeStyle = "rgba(255,255,255,.5)"; g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.stroke();
    g.fillStyle = oklchToHex(L, clampToGamut(L, lch.value.C, hh), hh); g.beginPath(); g.arc(x, y, o === 0 ? 9 : 7, 0, 7); g.fill();
    g.strokeStyle = "#FFFFFF"; g.lineWidth = 2; g.stroke(); g.lineWidth = 1;
  });
  g.fillStyle = "#000"; g.beginPath(); g.arc(cx, cy, r0 - 4, 0, 7); g.fill();
  g.fillStyle = "#ECECEE"; g.font = "600 10px 'JetBrains Mono', monospace"; g.textAlign = "center"; g.fillText(HARMONIES[harmony.value].label.toUpperCase(), cx, cy + 3);
}

// ── the canvases' mouse ──
function onMain(e) {
  if (e.button !== 0) return;
  const c = e.currentTarget, r = c.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, v0 = { ...view.value };
  let moved = false;
  c.setPointerCapture(e.pointerId); dragOn();
  const local = (ev) => [((ev.clientX - r.left) / r.width) * c.width, ((ev.clientY - r.top) / r.height) * c.height];
  const move = (ev) => {
    const dx = ev.clientX - x0, dy = ev.clientY - y0;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    if (tab.value === "harmony") return pickRing(local(ev), true);
    view.value = { yaw: v0.yaw + dx * 0.6, pitch: tab.value === "planet" ? Math.max(-80, Math.min(80, v0.pitch + dy * 0.5)) : v0.pitch };
  };
  const up = (ev) => {
    c.removeEventListener("pointermove", move); c.removeEventListener("pointerup", up);
    if (!moved) {
      const [x, y] = local(ev);
      if (tab.value === "planet") { const R = Math.min(c.width, c.height) / 2 - 14, s = sphereAt(x, y, R, c.width, c.height); if (s) pick({ L: s.L, H: s.H, C: maxC(s.L, s.H) * depth.value }); }
      else if (tab.value === "harmony") pickRing([x, y]);
      else if (tab.value === "palette") { const s = [...starPos].reverse().find((p) => Math.hypot(p.x - x, p.y - y) < 10); if (s) { const o = hexToOklch(s.hex); pick(o); } }
    }
    dragOff();
  };
  c.addEventListener("pointermove", move); c.addEventListener("pointerup", up);
}
function pickRing([x, y], live = false) { const c = cv.value, a = Math.atan2(y - c.height / 2, x - c.width / 2); pick({ H: (a * 180) / Math.PI + 90 }, live); }
function onWheel(e) { if (tab.value !== "mountain") return; e.preventDefault(); pick({ L: lch.value.L + (e.deltaY < 0 ? 0.01 : -0.01), C: lch.value.wanted ?? lch.value.C }); }
function onSlice(e) {
  if (e.button !== 0) return;
  const c = e.currentTarget, r = c.getBoundingClientRect();
  const at = (ev) => pick({ H: Math.min(359.9, Math.max(0, ((ev.clientX - r.left) / r.width) * 360)), C: Math.max(0, (1 - (ev.clientY - r.top) / r.height) * 0.37) }, true);
  c.setPointerCapture(e.pointerId); dragOn(); at(e);
  const up = () => { c.removeEventListener("pointermove", at); c.removeEventListener("pointerup", up); dragOff(); };
  c.addEventListener("pointermove", at); c.addEventListener("pointerup", up);
}

// ── light ──
const tone = ref("aces"), sceneLight = ref(false);
const hasLight = computed(() => picker.open && !!hooks.colors.light());
const balls = computed(() => {
  // (the scene's own light, as the app says: hooks.colors.light(); none: the usual one)
  const L = sceneLight.value ? hooks.colors.light() : null, c3 = (h) => hexToLinear(h);
  const sun = L ? c3(L.sun.color) : [1, 0.95, 0.86], sky = L ? c3(L.sky.color) : [0.62, 0.72, 0.95];
  const sp = L ? Number(L.sun.power) : 2.2, kp = L ? Number(L.sky.power) * 0.6 : 0.9;
  const lamp = c3(L?.lamp || "#FFB070");
  return [["Sun", sun, sp, "#FFD23F"], ["Shade", sky, kp, "#5ED4E8"], ["Night", [0.35, 0.42, 0.75], 0.25, "#9DB4FF"], ["Lamp", lamp, 1.4, "#FF7A45"]].map(([n, l, k, ink]) => ({ n, ink, hi: litHex(hex.value, l, k * 1.6, tone.value), mid: litHex(hex.value, l, k, tone.value), lo: litHex(hex.value, l, k * 0.22, tone.value) }));
});
const albedo = computed(() => albedoOf(hex.value));
const albedoX = (a) => `${(Math.log(Math.max(0.02, Math.min(1, a)) / 0.02) / Math.log(50)) * 100}%`;
const albedoNote = computed(() => (albedo.value < 0.035 ? "darker than charcoal: swallows the light" : albedo.value > 0.9 ? "brighter than snow: it will glow" : "as a real material"));

// ── the bottom: the eyedropper ──
const canDrop = typeof window !== "undefined" && "EyeDropper" in window;
async function eyedrop() {
  try { const r = await new window.EyeDropper().open(); if (r?.sRGBHex) { lch.value = hexToOklch(r.sRGBHex); setPicked(r.sRGBHex.toUpperCase()); } } catch {}
}
function typedHex(e) {
  let v = e.target.value.trim();
  if (!v.startsWith("#")) v = `#${v}`;
  if (/^#[0-9a-f]{3}$/i.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  if (!/^#[0-9a-f]{6}$/i.test(v)) { e.target.value = hex.value; return; }
  lch.value = hexToOklch(v); setPicked(v.toUpperCase());
}
const useHex = (h) => { lch.value = hexToOklch(h); setPicked(h); };
watch(() => picker.open, (o) => { if (o) nextTick(draw); });
watch(depth, () => requestAnimationFrame(draw));
watch(harmony, () => requestAnimationFrame(draw));
</script>

<template>
  <Teleport to="body">
    <section v-if="picker.open" ref="box" class="cpick" :style="pos" role="dialog" :aria-label="`Colour${picker.label ? `: ${picker.label}` : ''}`">
      <!-- top -->
      <header>
        <button class="sw before" :style="{ background: picker.before }" :title="`Before: ${picker.before} (click: back to it)`" aria-label="Back to the colour before" @click="useHex(picker.before)" />
        <span class="sw now" :style="{ background: hex }" />
        <span class="nums"><b>{{ hex }}</b><small>{{ oklchText }}</small></span>
        <Help tip="Colour in OKLCH: L how light it looks, C how vivid, H the hue round a circle." title="Colour, the short way" page="color">
          <p>The picker works the way the eye sees: equal steps look equal, harmonies stay balanced, and it shows only colours a screen can make.</p>
        </Help>
        <button class="x" title="Done (Enter) · Esc: as it was" aria-label="Done" @click="closePicker(true)"><Icon name="check" :size="14" /></button>
      </header>
      <nav class="tabs" role="tablist" aria-label="Ways to find a colour">
        <button v-for="t in TABS" :key="t.id" role="tab" :aria-selected="tab === t.id" :class="{ on: tab === t.id }" :title="t.label" @click="tab = t.id"><Icon :name="t.icon" :size="13" /> {{ t.label }}</button>
      </nav>
      <div class="what"><span>{{ TABS.find((t) => t.id === tab).label }}</span><Help :tip="TAB_TIP[tab]" page="color" :size="13" /><span v-if="outOfGamut" class="warn">brought onto the screen</span></div>

      <!-- the tabs -->
      <template v-if="tab === 'mountain'">
        <canvas ref="cv" class="scr" width="356" height="230" @pointerdown="onMain" @wheel="onWheel" />
        <canvas ref="cv2" class="scr slice" width="356" height="84" @pointerdown="onSlice" />
      </template>
      <template v-else-if="tab === 'planet'">
        <canvas ref="cv" class="scr" width="356" height="300" @pointerdown="onMain" />
        <div class="row"><span class="lbl">Depth</span><Fader :value="depth" :min="0" :max="1" :step="0.05" label="Depth: towards grey" @change="(v) => { depth = v; pick({ C: maxC(lch.L, lch.H) * v }); }" /></div>
      </template>
      <template v-else-if="tab === 'light'">
        <div class="balls">
          <div v-for="b in balls" :key="b.n" class="ball scr">
            <span class="orb" :style="{ background: `radial-gradient(circle at 38% 32%, ${b.hi}, ${b.mid} 55%, ${b.lo})` }" />
            <span class="bl" :style="{ color: b.ink }">{{ b.n }}</span><span class="bh">{{ b.mid }}</span>
          </div>
        </div>
        <div class="alb scr">
          <span class="bar"><i class="ok" :style="{ left: albedoX(0.04), width: `calc(${albedoX(0.9)} - ${albedoX(0.04)})` }" /><i class="dot" :style="{ left: albedoX(albedo), background: hex }" /></span>
          <span class="al">reflects {{ Math.round(albedo * 100) }} % · {{ albedoNote }}</span>
          <span class="ends"><small>charcoal 4 %</small><small>snow 90 %</small></span>
        </div>
        <div class="row">
          <Seg :value="tone" :options="[{ id: 'aces', label: 'ACES' }, { id: 'agx', label: 'AgX' }]" label="Tone mapping" @change="(v) => (tone = v)" />
          <Help tip="How the view turns bright light into what a screen can show. ACES: punchy; AgX: softer, keeps the hue in bright light." :size="13" />
          <Toggle v-if="hasLight" :value="sceneLight" label="Scene's light" tip="The scene's own sun and sky (else the usual ones)" @change="(v) => (sceneLight = v)" />
        </div>
      </template>
      <template v-else-if="tab === 'palette'">
        <canvas ref="cv" class="scr" width="356" height="230" @pointerdown="onMain" />
        <div class="chips">
          <button v-for="c in sceneCols" :key="c.hex" class="chip" :style="{ background: c.hex }" :title="`${c.hex} · used ${c.n} ×`" :aria-label="`Use ${c.hex}`" @click="useHex(c.hex)" />
        </div>
        <p v-if="twins" class="twins"><i :style="{ background: twins.a }" /><i :style="{ background: twins.b }" /> look almost the same</p>
      </template>
      <template v-else-if="tab === 'harmony'">
        <canvas ref="cv" class="scr" width="356" height="236" @pointerdown="onMain" />
        <Seg :value="harmony" :options="Object.entries(HARMONIES).map(([id, h]) => ({ id, label: h.label }))" label="Harmony" @change="(v) => (harmony = v)" />
        <div class="scheme"><button v-for="(c, k) in schemeNow" :key="k" :style="{ background: c }" :title="c" :aria-label="`Use ${c}`" @click="useHex(c)" /></div>
      </template>

      <!-- bottom -->
      <div class="knobs">
        <RingKnob :size="58" :value="r3(lch.L)" :min="0" :max="1" :step="0.01" color="#ECECEE" label="L" @change="(v) => pick({ L: v, C: lch.wanted ?? lch.C })" />
        <RingKnob :size="58" :value="r3(lch.C)" :min="0" :max="0.37" :step="0.005" :color="hex" label="C" @change="(v) => pick({ C: v })" />
        <RingKnob :size="58" :value="Math.round(lch.H)" :min="0" :max="360" :step="1" :color="oklchToHex(0.75, Math.min(0.15, maxC(0.75, lch.H)), lch.H)" label="H" @change="(v) => pick({ H: v, C: lch.wanted ?? lch.C })" />
        <div class="side">
          <input class="hexin" :value="hex" aria-label="Hex" spellcheck="false" @change="typedHex">
          <button class="drop" :disabled="!canDrop" :title="canDrop ? 'Pick a colour anywhere on the screen (the 3D view too)' : 'No eyedropper here'" aria-label="Eyedropper" @click="eyedrop"><Icon name="pipette" :size="15" /></button>
        </div>
      </div>
      <div v-if="picker.recent.length" class="recent"><span class="lbl">Recent</span><button v-for="c in picker.recent" :key="c" :style="{ background: c }" :title="c" :aria-label="`Use ${c}`" @click="useHex(c)" /></div>
    </section>
  </Teleport>
</template>

<style scoped>
.cpick { position: fixed; z-index: 120; width: 380px; display: flex; flex-direction: column; gap: 9px; padding: 12px; border-radius: 16px; background: var(--module); box-shadow: var(--module-shadow), var(--shadow); color: var(--ink); }
header { display: flex; align-items: center; gap: 8px; }
.sw { width: 40px; height: 30px; padding: 0; border: 0; box-shadow: inset 0 0 0 1px rgba(255,255,255,.15); }
.sw.before { border-radius: 8px 0 0 8px; cursor: pointer; }
.sw.now { margin-left: -8px; border-radius: 0 8px 8px 0; }
.nums { flex: 1; display: grid; line-height: 1.2; }
.nums b { font: 600 12px var(--mono); }
.nums small { font: 500 9.5px var(--mono); color: var(--ink-3); }
.x { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 8px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.tabs { display: flex; gap: 2px; padding: 3px; border-radius: 9px; background: var(--groove); box-shadow: var(--groove-shadow); }
.tabs button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 4px; height: 28px; padding: 0 4px; border: 0; border-radius: 6px; background: none; color: var(--ink-2); font-size: 10px; font-weight: 600; cursor: pointer; }
.tabs button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.what { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; color: var(--ink-2); }
.warn { margin-left: auto; font: 600 9.5px var(--mono); color: #FF5C85; }
.scr { width: 356px; border-radius: 12px; background: #000; box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 3px #18181A; cursor: grab; touch-action: none; }
.scr.slice { cursor: crosshair; }
.row { display: flex; align-items: center; gap: 8px; }
.row > .grow, .row :deep(.fader) { flex: 1; min-width: 0; }
.lbl { flex: none; font-size: 10.5px; font-weight: 600; color: var(--ink-2); }
.balls { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.ball { position: relative; width: auto; height: 120px; display: grid; place-items: center; cursor: default; }
.orb { width: 74px; height: 74px; border-radius: 50%; box-shadow: 0 10px 14px -8px rgba(0,0,0,.8); }
.bl { position: absolute; left: 10px; top: 7px; font: 600 9px var(--mono); letter-spacing: .06em; text-transform: uppercase; }
.bh { position: absolute; right: 10px; bottom: 6px; font: 500 9px var(--mono); color: #6E6E73; }
.alb { position: relative; width: auto; padding: 10px 12px 8px; display: grid; gap: 5px; cursor: default; }
.alb .bar { position: relative; height: 6px; border-radius: 3px; background: #14181B; }
.alb .ok { position: absolute; top: 0; height: 6px; background: #2BE38B; opacity: .45; }
.alb .dot { position: absolute; top: -4px; width: 14px; height: 14px; margin-left: -7px; border-radius: 50%; box-shadow: 0 0 0 1.5px #FFFFFF; }
.alb .al { font: 600 9.5px var(--mono); color: #BDBDC2; }
.alb .ends { display: flex; justify-content: space-between; font: 500 8px var(--mono); color: #6E6E73; }
.chips { display: flex; flex-wrap: wrap; gap: 5px; }
.chip { width: 26px; height: 20px; padding: 0; border: 0; border-radius: 6px; box-shadow: inset 0 0 0 1px rgba(255,255,255,.15); cursor: pointer; }
.twins { display: flex; align-items: center; gap: 4px; margin: 0; font-size: 11px; color: #FF5C85; }
.twins i { width: 14px; height: 14px; border-radius: 4px; }
.scheme { display: flex; height: 38px; border-radius: 10px; overflow: hidden; }
.scheme button { flex: 1; border: 0; padding: 0; cursor: pointer; }
.scheme button:hover { flex: 1.3; }
.knobs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) 96px; align-items: start; justify-items: center; gap: 4px; border-top: 1px solid var(--line); padding-top: 10px; }
.side { display: grid; gap: 6px; justify-items: stretch; width: 96px; min-width: 0; }
.hexin { width: 100%; min-width: 0; box-sizing: border-box; height: 28px; text-align: center; font: 600 12px var(--mono); text-transform: uppercase; }
.drop { display: grid; place-items: center; height: 32px; padding: 0; border: 0; border-radius: 8px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.drop:active { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.drop:disabled { opacity: .4; cursor: default; }
.recent { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.recent button { width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(255,255,255,.15); cursor: pointer; }
</style>
