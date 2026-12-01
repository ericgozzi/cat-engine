// Materials: what a part is made of (oak, linen, brass, bathroom tiles…), one file each in engine/content/materials/,
// made in the scene editor (🎨 Materials). A part says `material: "@oak"` (or the name of one of its asset's settings
// of type "material": each placed copy picks its own) and gets the material's colour, finish and pattern; a colour of
// its own on top (`color`, or a colour setting like a sofa's "Fabric") tints it: one linen for every sofa.
// A material: { id, emoji, label, group, color, finish, rough, metal, opacity, emissive, bright, pattern }; the
// finish and the exact numbers are a part's (engine/core/parts.js), the pattern is drawn on a canvas:
//   pattern: { kind, size (metres one repeat covers), color2 (the lines, the other squares…; default: a bit darker),
//              turn: 90 (the other way round) }
// Patterns are laid on in metres (a box projection), so a big table and a small stool have the same grain.
// Guide: engine/content/materials/README.md
import * as THREE from "three";
import { MATERIALS, SETTINGS } from "../registry.js";
import { nodeMaterial, hasNodes } from "./nodes.js";

export const PATTERNS = {
  none: "— plain", grain: ":rectangle-horizontal: Wood grain", planks: ":rows-3: Planks", tiles: ":grid-2x2: Tiles", bricks: ":brick-wall: Bricks", stripes: ":equal: Stripes",
  checks: ":grid-3x3: Checks", dots: ":circle-dot: Dots", weave: ":spool: Woven", speckle: ":sparkles: Speckled",
};
export const MATERIAL_GROUPS = { wood: ":rectangle-horizontal: Wood", fabric: ":spool: Fabric", metal: ":wrench: Metal", stone: ":mountain: Stone & tiles", glass: ":glass-water: Glass & glaze", nature: ":leaf: Nature", paint: ":palette: Paint", made: ":puzzle: Made" };

/**
 * The material a part is made of (its definition, or null): part.material is "@oak" (the scene's own materials, then
 * the library's) or the name of one of the model's settings (p, else its default: "@oak" again).
 */
export function materialOf(model, part, p = {}, own = null) {
  let v = part?.material;
  if (typeof v !== "string" || !v) return null;
  if (!v.startsWith("@")) v = p[v] ?? model?.params?.[v]?.default;
  return typeof v === "string" && v.startsWith("@") ? findMaterial(v.slice(1), own) : null;
}
/** A material by id: the scene's own (own: { id: material }) first, then the library's. */
export const findMaterial = (id, own = null) => own?.[id] ?? MATERIALS[id] ?? null;

// ── Patterns, drawn on a canvas (a tile that repeats) ──
const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;   // (the same speckles every time)
/** A colour a bit darker (k < 0) or lighter (k > 0). */
export function shadeOf(hex, k) {
  const c = new THREE.Color(hex);
  return `#${(k < 0 ? c.lerp(new THREE.Color("#000000"), -k) : c.lerp(new THREE.Color("#FFFFFF"), k)).getHexString().toUpperCase()}`;
}
/** A pattern's second colour unless it has its own: a bit darker than its colour (it follows a tint). */
export const darkerOf = (base, kind) => shadeOf(base, kind === "speckle" || kind === "grain" ? -0.28 : -0.18);
/** Draw a pattern on a 2D canvas context, size px square, on base (the material's colour). */
export function drawPattern(x, pattern, base, px = 256) {
  const k = pattern?.kind || "none", c2 = pattern?.color2 || darkerOf(base, k), u = px / 256;
  x.fillStyle = base;
  x.fillRect(0, 0, px, px);
  x.fillStyle = x.strokeStyle = c2;
  const r = rnd(7);
  if (k === "grain") {   // long wavy lines (along x), some wide, a knot now and then
    for (let i = 0; i < 14; i++) {
      const y0 = (i + r() * 0.6) * 18.3 * u, a = (2 + r() * 5) * u, f = 1 + Math.floor(r() * 2);
      x.lineWidth = (1.5 + r() * 4) * u;
      x.globalAlpha = 0.45 + r() * 0.55;
      x.beginPath();
      for (let s = 0; s <= 32; s++) { const X = (s / 32) * px; x.lineTo(X, y0 + Math.sin((s / 32) * Math.PI * 2 * f + i) * a); }
      x.stroke();
    }
    x.globalAlpha = 0.6;
    x.beginPath(); x.ellipse(170 * u, 90 * u, 9 * u, 4 * u, 0, 0, Math.PI * 2); x.stroke();
  } else if (k === "planks") {   // 4 boards, each a bit lighter or darker, their ends staggered
    for (let i = 0; i < 4; i++) {
      x.globalAlpha = 0.08 + r() * 0.12;
      x.fillStyle = r() > 0.5 ? "#FFFFFF" : "#000000";
      x.fillRect(0, i * 64 * u, px, 64 * u);
      x.globalAlpha = 1;
      x.fillStyle = c2;
      x.fillRect(0, i * 64 * u, px, 3 * u);
      x.fillRect(((i * 97) % 256) * u, i * 64 * u, 3 * u, 64 * u);
    }
  } else if (k === "tiles") {   // one tile, its grout round it
    x.fillRect(0, 0, px, 6 * u); x.fillRect(0, 0, 6 * u, px);
    x.globalAlpha = 0.12; x.fillStyle = "#FFFFFF"; x.fillRect(14 * u, 14 * u, 90 * u, 40 * u);
  } else if (k === "bricks") {   // 4 rows, every other one shifted by half
    const g = 6 * u;
    for (let i = 0; i < 4; i++) {
      x.fillRect(0, i * 64 * u, px, g);
      const off = i % 2 ? 64 : 0;
      for (const bx of [off, off + 128]) x.fillRect(bx * u, i * 64 * u, g, 64 * u);
    }
  } else if (k === "stripes") {
    x.fillRect(0, 0, px, px / 2);
  } else if (k === "checks") {
    x.fillRect(0, 0, px / 2, px / 2); x.fillRect(px / 2, px / 2, px / 2, px / 2);
  } else if (k === "dots") {
    for (const [cx, cy] of [[64, 64], [192, 192]]) { x.beginPath(); x.arc(cx * u, cy * u, 30 * u, 0, Math.PI * 2); x.fill(); }
  } else if (k === "weave") {   // threads over and under
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
      x.globalAlpha = (i + j) % 2 ? 0.55 : 0.2;
      if ((i + j) % 2) x.fillRect(i * 16 * u, j * 16 * u + 3 * u, 16 * u, 10 * u); else x.fillRect(i * 16 * u + 3 * u, j * 16 * u, 10 * u, 16 * u);
    }
  } else if (k === "speckle") {   // flecks (terrazzo, stone, sand, a meadow)
    for (let i = 0; i < 160; i++) {
      x.globalAlpha = 0.4 + r() * 0.6;
      x.beginPath(); x.arc(r() * px, r() * px, (1 + r() * 4) * u, 0, Math.PI * 2); x.fill();
    }
  }
  x.globalAlpha = 1;
}
const textures = new Map();
/** The pattern's texture on base (shared: the same pattern and colour, the same texture). */
export function patternTexture(pattern, base) {
  const key = JSON.stringify([pattern.kind, pattern.size, pattern.color2, pattern.turn, base]);
  if (!textures.has(key)) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    drawPattern(c.getContext("2d"), pattern, base);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    const s = 1 / Math.max(0.01, pattern.size || 0.5);   // (the UVs are in metres)
    tex.repeat.set(s, s);
    if (pattern.turn) tex.rotation = THREE.MathUtils.degToRad(pattern.turn);
    tex.userData.shared = true;   // (core/kit.js disposeTree leaves it)
    textures.set(key, tex);
  }
  return textures.get(key);
}
export const hasPattern = (m) => !!m?.pattern?.kind && m.pattern.kind !== "none";

/**
 * Lay a pattern on in metres: each point's UV from where it is (scale: the mesh's, at: its place, so pieces side by
 * side line up), seen along the way its face points (a box projection). Changes geo, or a copy if it's shared: use what it returns.
 */
export function metreUVs(geo, scale = [1, 1, 1], at = [0, 0, 0]) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  if (!pos || !nor) return geo;
  if (geo.userData.shared) { geo = geo.clone(); geo.userData = { ...geo.userData, shared: false }; }   // (core/kit.js: never changed in place; a clone's userData is the same object)
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const X = pos.getX(i) * scale[0] + at[0], Y = pos.getY(i) * scale[1] + at[1], Z = pos.getZ(i) * scale[2] + at[2];
    const nx = Math.abs(nor.getX(i) / scale[0]), ny = Math.abs(nor.getY(i) / scale[1]), nz = Math.abs(nor.getZ(i) / scale[2]);
    const [a, b] = ny >= nx && ny >= nz ? [X, Z] : nx >= nz ? [Z, Y] : [X, Y];
    uv[i * 2] = a; uv[i * 2 + 1] = b;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

// ── Finishes (docs/roadmap.md phase 9): the first five as they always were; the others three's physical material
//    (velvet: sheen, glazed: a clear coat, clear: glass light goes through, bent, bubble: a soap film's colours,
//    brushed: steel's long highlights) and a cartoon one (toon: shaded in a few flat bands) ──
export const FINISHES = ["matte", "shiny", "metal", "glass", "glow", "velvet", "glazed", "clear", "bubble", "brushed", "toon"];
export const FINISH_INFO = {
  matte: { label: "Matte", note: "paint, wood, fabric" },
  shiny: { label: "Shiny", note: "plastic, varnish" },
  metal: { label: "Metal", note: "brass, chrome" },
  glass: { label: "Glass", note: "see-through, simply" },
  glow: { label: "Glow", note: "lights up in the evening" },
  velvet: { label: "Velvet", note: "a soft sheen: wool, fur, velvet", keys: { sheen: { label: "Sheen", min: 0, max: 1, d: 1 } } },
  glazed: { label: "Glazed", note: "a clear coat on top: ceramic, car paint", keys: { coat: { label: "Coat", min: 0, max: 1, d: 1 } } },
  clear: { label: "Clear glass", note: "real glass: what's behind it bent", keys: { ior: { label: "Bends", min: 1, max: 2.4, d: 1.5 }, thickness: { label: "Thick", min: 0, max: 0.5, d: 0.05, unit: "m" } } },
  bubble: { label: "Bubble", note: "a soap film's colours", keys: { shimmer: { label: "Shimmer", min: 0, max: 1, d: 1 } } },
  brushed: { label: "Brushed", note: "steel's long highlights", keys: { brush: { label: "Brush", min: 0, max: 1, d: 0.8 } } },
  toon: { label: "Toon", note: "cartoon: a few flat bands of shade", keys: { steps: { label: "Bands", min: 2, max: 6, d: 3, step: 1 } } },
};
/** What a material (or a part) can say about its finish: these keys. */
export const FINISH_KEYS = ["finish", "rough", "metal", "opacity", "emissive", "sheen", "coat", "ior", "thickness", "shimmer", "brush", "steps"];
/** A material's finish as a part's settings (what it says of FINISH_KEYS, and bright). */
export const finishOf = (m) => Object.fromEntries([...FINISH_KEYS, "bright"].filter((k) => m?.[k] !== undefined).map((k) => [k, m[k]]));
/** Is the finish one light goes through (no shadow cast, drawn after the solid things)? */
export const seeThrough = (f) => f === "glass" || f === "clear" || f === "bubble";

const toonMaps = new Map();
/** A toon finish's bands: a little picture of n steps of shade, from dark to light. */
function toonMap(n) {
  if (!toonMaps.has(n)) {
    const data = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { const v = Math.round(40 + (215 * i) / (n - 1)); data.set([v, v, v, 255], i * 4); }
    const t = new THREE.DataTexture(data, n, 1);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    t.userData.shared = true;
    toonMaps.set(n, t);
  }
  return toonMaps.get(n);
}

/**
 * A finish (p: a part's or a material's: finish, rough, metal, opacity, emissive, sheen, coat…) on colour color →
 * { type: "standard" | "physical" | "toon", o: three.js settings }. The first five finishes as they always were.
 */
export function finishLook(p = {}, color = "#C8B8A0") {
  const f = FINISHES.includes(p.finish) ? p.finish : "matte";
  const K = (k) => p[k] ?? FINISH_INFO[f].keys?.[k]?.d;
  const o = { roughness: 0.82, metalness: 0, ...{
    shiny: { roughness: 0.35 }, metal: { roughness: 0.3, metalness: 0.7 }, glass: { roughness: 0.1, transparent: true, opacity: 0.45 },
    velvet: { roughness: 0.92 }, glazed: { roughness: 0.5 }, clear: { roughness: 0.04 }, bubble: { roughness: 0.03 }, brushed: { roughness: 0.38, metalness: 0.8 },
  }[f] };
  let type = "standard";
  if (f === "velvet") { type = "physical"; Object.assign(o, { sheen: K("sheen"), sheenRoughness: 0.45, sheenColor: shadeOf(color, 0.45) }); }
  if (f === "glazed") { type = "physical"; Object.assign(o, { clearcoat: K("coat"), clearcoatRoughness: 0.06 }); }
  if (f === "clear") { type = "physical"; Object.assign(o, { transmission: 1, ior: K("ior"), thickness: K("thickness"), specularIntensity: 1 }); }
  if (f === "bubble") { type = "physical"; Object.assign(o, { transmission: 1, thickness: 0.001, ior: 1.1, iridescence: K("shimmer"), iridescenceIOR: 1.33, iridescenceThicknessRange: [120, 480] }); }
  if (f === "brushed") { type = "physical"; Object.assign(o, { anisotropy: K("brush") }); }
  if (p.rough != null) o.roughness = p.rough;
  if (p.metal != null) o.metalness = p.metal;
  if (p.opacity != null) Object.assign(o, { transparent: true, opacity: p.opacity });
  if (f === "toon") {
    type = "toon";
    delete o.roughness; delete o.metalness;
    o.gradientMap = toonMap(Math.round(Math.min(6, Math.max(2, K("steps")))));
  }
  if (f === "glow") Object.assign(o, { emissive: p.emissive || color, emissiveIntensity: 0.6 });
  return { type, o };
}
const CLASSES = { standard: THREE.MeshStandardMaterial, physical: THREE.MeshPhysicalMaterial, toon: THREE.MeshToonMaterial };
/** A three.js material of a type (finishLook's) with these settings (a toon one leaves out what it hasn't). */
export function makeMaterial(type, o) {
  const C = CLASSES[type] || THREE.MeshStandardMaterial;
  if (type === "toon") { o = { ...o }; for (const k of ["roughness", "metalness", "roughnessMap", "sheen", "clearcoat", "envMapIntensity"]) delete o[k]; }
  return new C(o);
}

// ── Relief (phase 9): the pattern's lines, grout and flecks a little lower, rougher: a normal and a roughness map ──
/** How deep its pattern is: 0 (flat, as before) … 1. */
export const reliefOf = (m) => (hasPattern(m) ? Math.min(1, Math.max(0, m?.relief ?? 0)) : 0);
const reliefMaps = new Map();
/**
 * A pattern's relief as two textures, { normalMap, roughnessMap } (shared): its height is the pattern drawn white on
 * black (the lines, the grout, the flecks low), its slopes the normal map; the low parts rougher.
 */
export function reliefTextures(pattern, relief) {
  const key = JSON.stringify([pattern.kind, pattern.size, pattern.turn, Math.round(relief * 20)]);
  if (reliefMaps.has(key)) return reliefMaps.get(key);
  const N = 256, c = document.createElement("canvas");
  c.width = c.height = N;
  const x = c.getContext("2d");
  drawPattern(x, { ...pattern, color2: "#000000" }, "#FFFFFF", N);
  const hgt = x.getImageData(0, 0, N, N).data, H = (i, j) => hgt[((((j % N) + N) % N) * N + (((i % N) + N) % N)) * 4] / 255;
  const nor = new Uint8Array(N * N * 4), rough = new Uint8Array(N * N * 4), k = 3 * relief;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    // (the canvas's rows go down, a texture's up: row j is stored at N - 1 - j, as the colour picture comes out)
    const dx = (H(i + 1, j) - H(i - 1, j)) * k, dy = (H(i, j + 1) - H(i, j - 1)) * k, l = Math.hypot(dx, dy, 1), p = ((N - 1 - j) * N + i) * 4;
    nor[p] = Math.round((-dx / l * 0.5 + 0.5) * 255); nor[p + 1] = Math.round((dy / l * 0.5 + 0.5) * 255); nor[p + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); nor[p + 3] = 255;
    const r = Math.round(255 * (1 - 0.35 * relief * H(i, j)));
    rough[p] = rough[p + 1] = rough[p + 2] = r; rough[p + 3] = 255;
  }
  const tex = (data) => {
    const t = new THREE.DataTexture(data, N, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    const s = 1 / Math.max(0.01, pattern.size || 0.5);
    t.repeat.set(s, s);
    if (pattern.turn) t.rotation = THREE.MathUtils.degToRad(pattern.turn);
    t.userData.shared = true; t.needsUpdate = true;
    return t;
  };
  const out = { normalMap: tex(nor), roughnessMap: tex(rough), normalScale: new THREE.Vector2(1, 1) };
  reliefMaps.set(key, out);
  return out;
}

// ── Pictures (phase 9): a material's colour, normal and roughness from image files (content/textures/) ──
//   image: { color: "content/textures/oak.jpg", normal: "…_normal.png", rough: "…_rough.jpg", size: 1 (metres one covers) }
/** Where a material's picture is: "engine/…" the engine's, else from the project's root. */
// (import.meta.url through a name: Vite would take new URL("../", import.meta.url) for an asset)
const HERE = import.meta.url;
export const textureURL = (src) => (src.startsWith("engine/") ? new URL(src.slice(7), new URL("../", HERE)).href : new URL(src, SETTINGS.root).href);
const images = new Map();
function imageTexture(src, size, linear) {
  const key = `${src}|${size}|${linear}`;
  if (!images.has(key)) {
    const t = new THREE.Texture();
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    t.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    const s = 1 / Math.max(0.01, size || 1);
    t.repeat.set(s, s);
    t.userData.shared = true;
    t.userData.src = src;
    if (typeof Image !== "undefined") {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => { t.image = img; t.needsUpdate = true; globalThis.dispatchEvent?.(new Event("cat-engine:picture")); };   // (a swatch can be drawn again)
      img.onerror = () => console.warn(`materials: the picture ${src} couldn't be loaded (${textureURL(src)})`);
      img.src = textureURL(src);
    }
    images.set(key, t);
  }
  return images.get(key);
}
/** Does it have pictures of its own (image.color, .normal, .rough)? */
export const hasImage = (m) => !!(m?.image && (m.image.color || m.image.normal || m.image.rough));
/** Is it laid on in metres (a pattern or a picture: its UVs from where each point is)? */
export const needsUVs = (m) => hasPattern(m) || hasImage(m);
/** The material's pictures as three.js settings: { map, normalMap, roughnessMap } (what it has; shared, loading). */
export function imageMaps(m) {
  const I = m.image, o = {};
  if (I.color) o.map = imageTexture(I.color, I.size, false);
  if (I.normal) o.normalMap = imageTexture(I.normal, I.size, true);
  if (I.rough) o.roughnessMap = imageTexture(I.rough, I.size, true);
  return o;
}

/**
 * Everything a material (with a finish, maybe a pattern, relief, pictures) sets on colour color → { type, o, tint }:
 * three.js settings (maps and all), and the colour the three.js material itself takes (white under a pattern).
 */
export function materialLook(m, color, p = m) {
  const { type, o } = finishLook(p, color);
  let tint = color;
  if (hasPattern(m)) { o.map = patternTexture(m.pattern, color); tint = "#FFFFFF"; }
  const relief = reliefOf(m);
  if (relief > 0 && typeof document !== "undefined") Object.assign(o, reliefTextures(m.pattern, relief));
  if (hasImage(m)) Object.assign(o, imageMaps(m));
  return { type, o, tint };
}

/**
 * A three.js material for a material on its own (a room's floor, a wall, an island's ground): tint = another colour
 * for it; extra: more three.js settings (a floor's evening glow). Not shared: whoever asks may change it.
 */
export function standardMaterial(m, { tint, ...extra } = {}) {
  const color = tint || m.color || "#C8B8A0";
  const L = materialLook(m, color);
  // (a graph of its own: a node material, where they can be drawn; else as it is without it)
  return (hasNodes(m) && nodeMaterial(m, L.type, { color: L.tint, ...L.o, ...extra })) || makeMaterial(L.type, { color: L.tint, ...L.o, ...extra });
}

/** A little picture of a material (a data: URL, for a palette): its colour and pattern, shaded like a ball. */
export function materialSwatch(m, px = 64, tint) {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const x = c.getContext("2d");
  const t = document.createElement("canvas");
  t.width = t.height = 256;
  drawPattern(t.getContext("2d"), hasPattern(m) ? m.pattern : null, tint || m?.color || "#C8B8A0");
  // (a picture of its own, once it's in: drawn instead, tinted by its colour)
  const pic = m?.image?.color && [...images.values()].find((x) => x.userData.src === m.image.color && x.image?.complete)?.image;
  if (pic) {
    const tx = t.getContext("2d");
    tx.drawImage(pic, 0, 0, 256, 256);
    const col = tint || m.color;
    if (col && col.toUpperCase() !== "#FFFFFF") { tx.globalCompositeOperation = "multiply"; tx.fillStyle = col; tx.fillRect(0, 0, 256, 256); tx.globalCompositeOperation = "source-over"; }
  }
  x.save();
  x.beginPath(); x.arc(px / 2, px / 2, px / 2 - 1, 0, Math.PI * 2); x.clip();
  // (the pattern as big as on something 25 cm across)
  const s = Math.min(4, Math.max(0.5, 0.25 / Math.max(0.02, m?.pattern?.size || 0.25)));
  x.globalAlpha = m?.opacity != null ? Math.max(0.35, m.opacity) : m?.finish === "glass" ? 0.5 : 1;
  for (let i = 0; i < Math.ceil(s); i++) for (let j = 0; j < Math.ceil(s); j++) x.drawImage(t, (i * px) / s, (j * px) / s, px / s, px / s);
  x.globalAlpha = 1;
  const shiny = m?.finish === "shiny" || m?.finish === "metal" || m?.finish === "glass" || (m?.rough ?? 1) < 0.5;
  const g = x.createRadialGradient(px * 0.35, px * 0.32, px * 0.04, px / 2, px / 2, px / 2);
  g.addColorStop(0, `rgba(255,255,255,${shiny ? 0.75 : 0.28})`);
  g.addColorStop(shiny ? 0.25 : 0.5, "rgba(255,255,255,0)");
  g.addColorStop(1, `rgba(0,0,0,${m?.finish === "glow" ? 0 : 0.35})`);
  x.fillStyle = g;
  x.fillRect(0, 0, px, px);
  x.restore();
  return c.toDataURL();
}
