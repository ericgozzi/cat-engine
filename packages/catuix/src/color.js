// Colour, the way it looks: OKLab / OKLCH (Björn Ottosson's), the sRGB gamut in it, how a colour looks lit and
// tone-mapped, how much light it reflects. Plain numbers (no three.js): the colour picker's (ColorPicker.vue).
// L: lightness 0 … 1 (as it looks), C: chroma 0 … ~0.37 (how vivid), H: hue in degrees (0 pink-red, 90 yellow,
// 145 green, 265 blue). Linear sRGB is light as the renderer adds it; sRGB (gamma) is what files and screens keep.
const D = Math.PI / 180;

/** sRGB 0 … 1 to linear light, and back. */
export const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

/** OKLCH → linear sRGB [r, g, b] (out of 0 … 1: not on the screen). */
export function oklchToLinear(L, C, H) {
  const a = C * Math.cos(H * D), b = C * Math.sin(H * D);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b, m_ = L - 0.1055613458 * a - 0.0638541728 * b, s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
/** Linear sRGB → OKLab [L, a, b]. */
export function linearToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** Is it on an sRGB screen? */
export const inGamut = (v) => v.every((x) => x >= -1e-4 && x <= 1 + 1e-4);
/** "#RRGGBB" to linear sRGB, and back. */
export const hexToLinear = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(String(hex).slice(i, i + 2), 16) / 255 || 0));
export const linearToHex = (v) => "#" + v.map((x) => Math.round(Math.min(1, Math.max(0, toGamma(Math.max(0, x)))) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
/** "#RRGGBB" to { L, C, H }. */
export function hexToOklch(hex) {
  const [L, a, b] = linearToOklab(hexToLinear(hex)), C = Math.hypot(a, b);
  return { L, C, H: C < 1e-4 ? 0 : ((Math.atan2(b, a) / D) + 360) % 360 };
}
export const oklchToHex = (L, C, H) => linearToHex(oklchToLinear(L, C, H));
/** The most chroma a hue has at a lightness on an sRGB screen. */
export function maxChroma(L, H) {
  let lo = 0, hi = 0.4;
  for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (inGamut(oklchToLinear(L, m, H))) lo = m; else hi = m; }
  return lo;
}
/** The colour on the screen: its chroma brought in until it's there (the same lightness and hue). */
export const clampToGamut = (L, C, H) => Math.min(C, maxChroma(L, H));
/** How far apart two colours look (OKLab: ~0.02 hardly, 0.1 clearly). */
export function difference(hexA, hexB) {
  const p = linearToOklab(hexToLinear(hexA)), q = linearToOklab(hexToLinear(hexB));
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
/** How much light it reflects (its albedo: the linear luminance), 0 … 1. Real paints: ~0.04 (charcoal) … 0.9 (snow). */
export const albedo = (hex) => { const [r, g, b] = hexToLinear(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

/** Tone mapping, as the renderer's: ACES (Narkowicz's fit), or an AgX-like curve (softer, keeps hue in bright light). */
export const TONE = {
  aces: (x) => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))),
  agx: (x) => { const t = Math.log2(Math.max(x, 1e-6) / 0.18); const u = Math.min(1, Math.max(0, (t + 10) / 16.5)); return u * u * (3 - 2 * u) * 0.98; },
};
/** The colour lit (a light's colour [r, g, b] × its power) and tone-mapped, as "#RRGGBB". */
export function litHex(hex, light, power, tone = "aces") {
  const v = hexToLinear(hex), f = TONE[tone] || TONE.aces;
  return "#" + v.map((c, i) => Math.round(toGamma(f(c * light[i] * power)) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Harmonies: hue offsets (degrees) from the picked one. */
export const HARMONIES = {
  complement: { label: "Complement", offsets: [0, 180] },
  split: { label: "Split", offsets: [0, 150, 210] },
  triad: { label: "Triad", offsets: [0, 120, 240] },
  analogous: { label: "Analogous", offsets: [-30, 0, 30] },
  tints: { label: "Tints", offsets: [0], tints: true },
};
/** A scheme of colours that go with { L, C, H }: the harmony's hues at its lightness (each kept on the screen), or its tints. */
export function scheme({ L, C, H }, kind = "triad") {
  const h = HARMONIES[kind] || HARMONIES.triad;
  if (h.tints) return [0.28, 0.14, 0, -0.14, -0.28].map((d) => { const l = Math.min(0.97, Math.max(0.12, L + d)); return oklchToHex(l, clampToGamut(l, C, H), H); });
  return h.offsets.map((o) => { const hh = (((H + o) % 360) + 360) % 360; return oklchToHex(L, clampToGamut(L, C, hh), hh); });
}

/** Every "#RRGGBB" in a scene file, the most used first: [{ hex, n }]. */
export function sceneColors(json, max = 24) {
  const n = new Map();
  const walk = (v) => {
    if (typeof v === "string") { if (/^#[0-9a-f]{6}$/i.test(v)) n.set(v.toUpperCase(), (n.get(v.toUpperCase()) || 0) + 1); }
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(json);
  return [...n.entries()].map(([hex, k]) => ({ hex, n: k })).sort((a, b) => b.n - a.n).slice(0, max);
}

/** A light's colour at a colour temperature (kelvin: 1900 a candle … 6500 daylight … 10000 a blue sky), as "#RRGGBB". */
export function kelvinHex(k) {
  const t = k / 100, c = (x) => Math.round(Math.min(255, Math.max(0, x)));
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return "#" + [r, g, b].map((x) => c(x).toString(16).padStart(2, "0")).join("").toUpperCase();
}
/** A light's moods: a colour temperature each. */
export const MOODS = [
  { id: "candle", label: "Candle", icon: "flame", k: 1900 },
  { id: "warm", label: "Warm", icon: "lamp", k: 2700 },
  { id: "neutral", label: "Neutral", icon: "lightbulb", k: 4000 },
  { id: "daylight", label: "Daylight", icon: "sun", k: 5500 },
  { id: "cool", label: "Cool", icon: "snowflake", k: 7500 },
];
