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
import { MATERIALS } from "../registry.js";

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

/** A material's finish as a part's settings ({ finish, rough, metal, opacity, emissive, bright }: what it says). */
export const finishOf = (m) => Object.fromEntries(["finish", "rough", "metal", "opacity", "emissive", "bright"].filter((k) => m?.[k] !== undefined).map((k) => [k, m[k]]));

/**
 * A three.js material for a material on its own (a room's floor, a wall, an island's ground): tint = another colour
 * for it; extra: more three.js settings (a floor's evening glow). Not shared: whoever asks may change it.
 */
export function standardMaterial(m, { tint, ...extra } = {}) {
  const color = tint || m.color || "#C8B8A0";
  const f = m.finish || "matte";
  const o = { roughness: 0.82, metalness: 0, ...{ shiny: { roughness: 0.35 }, metal: { roughness: 0.3, metalness: 0.7 }, glass: { roughness: 0.1, transparent: true, opacity: 0.45 } }[f] };
  if (m.rough != null) o.roughness = m.rough;
  if (m.metal != null) o.metalness = m.metal;
  if (m.opacity != null) Object.assign(o, { transparent: true, opacity: m.opacity });
  if (f === "glow") Object.assign(o, { emissive: m.emissive || color, emissiveIntensity: 0.6 });
  return new THREE.MeshStandardMaterial(hasPattern(m) ? { color: "#FFFFFF", map: patternTexture(m.pattern, color), ...o, ...extra } : { color, ...o, ...extra });
}

/** A little picture of a material (a data: URL, for a palette): its colour and pattern, shaded like a ball. */
export function materialSwatch(m, px = 64, tint) {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const x = c.getContext("2d");
  const t = document.createElement("canvas");
  t.width = t.height = 256;
  drawPattern(t.getContext("2d"), hasPattern(m) ? m.pattern : null, tint || m?.color || "#C8B8A0");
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
