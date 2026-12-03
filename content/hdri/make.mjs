// The engine's own HDRIs (content/hdri/<id>.hdr; scene/look.js HDRIS): small light all round a scene, painted here
// rather than photographed, so they're ours and tiny (256 × 128, Radiance RGBE, run-length packed).
// Run it again after changing one: node content/hdri/make.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const W = 256, H = 128;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
const norm = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// a direction's place in the picture, as three reads an equirectangular one (equirectUv)
const azOf = (d) => Math.atan2(d[2], d[0]);
// the engine's sun (scene/lighting.js LIGHTING: from [-6, 14, 8] to the middle)
const SUN = norm([-6, 14, 8]);

const SCENES = {
  // a grey room with three soft boxes: one big over the front, a key light on the left, a thin rim on the right
  studio(d) {
    const el = Math.asin(d[1]);
    let c = mix([0.06, 0.06, 0.065], [0.16, 0.16, 0.17], smooth(-0.2, 1.2, el));
    if (el < 0) c = [0.05, 0.05, 0.05];
    const box = (dir, w, h, power, tint = [1, 1, 1]) => {
      const f = norm(dir), r = norm([f[2], 0, -f[0]]), u = [-(r[1] * f[2] - r[2] * f[1]), -(r[2] * f[0] - r[0] * f[2]), -(r[0] * f[1] - r[1] * f[0])];
      if (dot(d, f) <= 0) return;
      const x = dot(d, r) / dot(d, f), y = dot(d, u) / dot(d, f);
      const k = smooth(w, w * 0.8, Math.abs(x)) * smooth(h, h * 0.8, Math.abs(y));
      if (k > 0) c = add(c, tint.map((t) => t * power), k);
    };
    box([0, 1, 0.6], 0.6, 0.45, 5);
    box([-1, 0.45, 0.5], 0.35, 0.5, 7, [1, 0.97, 0.92]);
    box([1, 0.3, -0.6], 0.08, 0.45, 3, [0.9, 0.95, 1]);
    return c;
  },
  // a summer park: a blue sky, the sun where the engine's is, a line of trees, grass
  park(d) {
    const el = Math.asin(d[1]);
    if (el < 0) return mix([0.18, 0.22, 0.09], [0.07, 0.1, 0.04], smooth(0, 0.6, -el));
    const az = azOf(d), trees = 0.03 + 0.05 * Math.abs(Math.sin(az * 7) * Math.sin(az * 3.3 + 1)) + 0.02 * hash(Math.floor(az * 40), 1);
    if (el < trees) return [0.05, 0.08, 0.035];
    let c = mix([1.3, 1.45, 1.6], [0.28, 0.5, 1.05], Math.pow(Math.min(1, el / 1.4), 0.6));
    const s = dot(d, SUN);
    c = add(c, [1, 0.9, 0.7], 2.5 * Math.pow(Math.max(0, s), 40));
    if (s > Math.cos(0.035)) c = [60, 55, 45];
    return c;
  },
  // the sun going down in the west: orange at the horizon, violet above, a long dark ground
  sunset(d) {
    const el = Math.asin(d[1]), sun = norm([-1, 0.05, 0.25]);
    if (el < 0) return mix([0.12, 0.07, 0.06], [0.03, 0.025, 0.03], smooth(0, 0.4, -el));
    let c = mix([2.2, 0.95, 0.35], [0.9, 0.45, 0.45], smooth(0, 0.25, el));
    c = mix(c, [0.12, 0.13, 0.35], smooth(0.2, 1.2, el));
    const s = dot(d, sun);
    c = add(c, [2.5, 1.1, 0.4], 3 * Math.pow(Math.max(0, s), 12));
    if (s > Math.cos(0.04)) c = [40, 22, 9];
    return c;
  },
  // a grey day: light from everywhere, most from above
  overcast(d) {
    const el = Math.asin(d[1]);
    if (el < 0) return mix([0.2, 0.2, 0.19], [0.1, 0.1, 0.1], smooth(0, 0.5, -el));
    return mix([1.0, 1.02, 1.05], [1.7, 1.72, 1.78], smooth(0, 1.4, el));
  },
  // a clear night: dark blue, a moon, stars
  night(d, x, y) {
    const el = Math.asin(d[1]);
    if (el < 0) return [0.004, 0.005, 0.008];
    let c = mix([0.03, 0.04, 0.085], [0.004, 0.007, 0.025], smooth(0, 1, el));
    const moon = norm([0.6, 0.55, -0.6]), s = dot(d, moon);
    c = add(c, [0.25, 0.3, 0.45], 0.25 * Math.pow(Math.max(0, s), 30));
    if (s > Math.cos(0.03)) c = [3, 3.1, 3.4];
    if (el > 0.05 && hash(x, y) > 0.992) c = add(c, [1, 1, 1], 0.4 + hash(y, x));
    return c;
  },
};

// Radiance RGBE: a float colour → [r, g, b, e]
function rgbe([r, g, b]) {
  const v = Math.max(r, g, b);
  if (v < 1e-32) return [0, 0, 0, 0];
  const e = Math.ceil(Math.log2(v)), f = 256 / 2 ** e;
  return [Math.min(255, Math.floor(r * f)), Math.min(255, Math.floor(g * f)), Math.min(255, Math.floor(b * f)), e + 128];
}
// one channel of a scanline, run-length packed (runs of the same byte; else plain bytes, 128 at most)
function packed(bytes) {
  const out = [];
  let i = 0;
  while (i < bytes.length) {
    let run = 1;
    while (i + run < bytes.length && run < 127 && bytes[i + run] === bytes[i]) run++;
    if (run >= 3) { out.push(128 + run, bytes[i]); i += run; continue; }
    let j = i;
    const lit = [];
    while (j < bytes.length && lit.length < 128) {
      if (j + 2 < bytes.length && bytes[j] === bytes[j + 1] && bytes[j] === bytes[j + 2]) break;
      lit.push(bytes[j++]);
    }
    out.push(lit.length, ...lit);
    i = j;
  }
  return out;
}
function hdrFile(paint) {
  const head = Buffer.from(`#?RADIANCE\n# cat-engine content/hdri/make.mjs\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`, "ascii");
  const body = [];
  for (let y = 0; y < H; y++) {
    const el = (0.5 - (y + 0.5) / H) * Math.PI;   // (the top row first)
    const row = [];
    for (let x = 0; x < W; x++) {
      const phi = ((x + 0.5) / W - 0.5) * 2 * Math.PI;
      row.push(rgbe(paint([Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)], x, y)));
    }
    body.push(2, 2, W >> 8, W & 255);
    for (let ch = 0; ch < 4; ch++) body.push(...packed(row.map((p) => p[ch])));
  }
  return Buffer.concat([head, Buffer.from(body)]);
}

for (const [id, paint] of Object.entries(SCENES)) {
  const file = hdrFile(paint);
  writeFileSync(join(HERE, `${id}.hdr`), file);
  console.log(`${id}.hdr  ${(file.length / 1024).toFixed(0)} KB`);
}
