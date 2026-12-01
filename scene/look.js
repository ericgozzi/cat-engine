// A scene's look (docs/roadmap.md, phase 6): its sky, the light all round it (an HDRI), its fog and its night. The
// file's `look` block, with what it leaves out as usual; its numbers keyed on the timeline (a track "look", prop
// "fog.far"…); the sky painted as a picture (paintSky). No three.js here: Node tests read it, the editor's panels too.
//
//   "look": {
//     "sky": { "kind": "painted", "top": "#7FB2E5", "horizon": "#DCEBF2", "ground": "#9DBBD6", "clouds": 0.4 },
//            { "kind": "physical", "haze": 0.3, "clouds": 0.2 }   (three's Sky: the sun where the scene's sun is)
//            { "kind": "color", "color": "#FBF6EA" }
//     "environment": { "hdri": "park", "power": 1, "background": false, "blur": 0 },
//     "fog": { "near": 20, "far": 80 } | { "density": 0.02 }   (+ "color": else the sky's horizon)
//     "night": { "stars": 0.6, "moon": true, "fireflies": 20 }
//     "shadows": { "soft": 0.3, "contact": 0.5, "wide": "auto" }   (phase 7: soft edges, dark spots under the
//                characters, the sun's shadows sharp across a big island: two cascades)
//     "lamps": { "power": 1.4, "color": "#FFB25C" }   (every lamp of the scene: its power times this, its colour halfway to it)
//     "dark": 1        (how dark it is when it opens: 0 day … 1 night; a page's time of day, the editor's preview after)
//     "quality": "auto" | "low" | "medium" | "high"   (the most a page draws it at)
//     "preset": "golden-hour"   (the look it was made from: LOOK_PRESETS, or the project's content/looks/)
//   }
// No look (or a part of it left out): as before (no sky drawn: the page's own background; no fog…).

// (as scene/timeline.js has them, for numbers: that file loads three.js, and this one is read where there's none)
const timelineTime = (tl, t) => { const L = tl?.length || 10; return tl?.loop === false ? Math.min(Math.max(t, 0), L) : ((t % L) + L) % L; };
function valueAt(keys, t) {
  const ks = [...keys].sort((a, b) => a[0] - b[0]);
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    if (t <= ks[i][0]) { const [t0, v0] = ks[i - 1], [t1, v1] = ks[i], f = t1 > t0 ? (t - t0) / (t1 - t0) : 1; return v0 + (v1 - v0) * f * f * (3 - 2 * f); }
  }
  return ks.at(-1)[1];
}

export const SKY_KINDS = [
  { id: "color", label: "One colour", icon: "square" },
  { id: "painted", label: "Painted", icon: "palette" },
  { id: "physical", label: "Physical", icon: "sun" },
];
/** The HDRIs the engine ships (content/hdri/<id>.hdr): small ones, made by content/hdri/make.mjs. */
export const HDRIS = [
  { id: "studio", label: "Studio", icon: "lamp-ceiling" },
  { id: "park", label: "Park", icon: "trees" },
  { id: "sunset", label: "Sunset", icon: "sunset" },
  { id: "overcast", label: "Overcast", icon: "cloud" },
  { id: "night", label: "Night", icon: "moon" },
];
export const SKY_DEFAULTS = {
  color: { color: "#FBF6EA" },
  painted: { top: "#7FB2E5", horizon: "#DCEBF2", ground: "#9DBBD6", clouds: 0.4 },   // (below: the sky goes on, a floating scene sees it there)
  physical: { haze: 0.3, clouds: 0 },
};
export const ENVIRONMENT_DEFAULTS = { power: 1, background: false, blur: 0 };
export const FOG_DEFAULTS = { near: 20, far: 80, density: 0.02 };
export const NIGHT_DEFAULTS = { stars: 0.6, moon: true, fireflies: 0 };
/**
 * The weather (the editor's weather dial: look.weather says which, the rest it wrote into the scene): its clouds, a fog
 * (null: none), the sun's and the sky's power and colours. (Rain and snow falling: with particles, roadmap phase 13.)
 */
export const WEATHERS = [
  { id: "clear", label: "Clear", icon: "sun", clouds: 0, fog: null, sun: { power: 2.4 }, sky: { power: 1.6, color: "#FFFFFF" } },
  { id: "cloudy", label: "Cloudy", icon: "cloud-sun", clouds: 0.45, fog: { near: 60, far: 260, color: "#DCE3EA" }, sun: { power: 1.7 }, sky: { power: 1.6, color: "#EEF2F6" } },
  { id: "overcast", label: "Overcast", icon: "cloud", clouds: 0.9, fog: { near: 30, far: 160, color: "#C9CED3" }, sun: { power: 0.6 }, sky: { power: 1.9, color: "#C8D2DC" } },
  { id: "rain", label: "Rain", icon: "cloud-rain", clouds: 1, fog: { near: 12, far: 90, color: "#9AA3AB" }, sun: { power: 0.3 }, sky: { power: 1.3, color: "#9FA8B2" } },
  { id: "storm", label: "Storm", icon: "cloud-lightning", clouds: 1, fog: { near: 6, far: 55, color: "#5E6670" }, sun: { power: 0.12 }, sky: { power: 0.7, color: "#6B7480" } },
];
export const SHADOW_DEFAULTS = { soft: 0.25, contact: 0, wide: "auto" };
export const LAMPS_DEFAULTS = { power: 1 };
export const QUALITIES = ["auto", "low", "medium", "high"];
/** shadows.wide "auto": the sun's shadows in two cascades for a scene this wide (m) or more. */
export const WIDE_FROM = 40;

/** The numbers of a look that can be keyed on the timeline (a track { target: "look", prop, keys }). */
export const LOOK_PROPS = {
  "sky.clouds": { label: "clouds (0 … 1)", min: 0, max: 1 },
  "sky.haze": { label: "haze (0 … 1)", min: 0, max: 1 },
  "environment.power": { label: "HDRI power", min: 0, max: 4 },
  "environment.blur": { label: "HDRI blur (0 … 1)", min: 0, max: 1 },
  "fog.near": { label: "fog from (m)", min: 0, max: 500 },
  "fog.far": { label: "fog thick at (m)", min: 0, max: 1000 },
  "fog.density": { label: "fog density", min: 0, max: 0.5 },
  "night.stars": { label: "stars (0 … 1)", min: 0, max: 1 },
  "night.fireflies": { label: "fireflies", min: 0, max: 200 },
  "shadows.soft": { label: "shadows soft (0 … 1)", min: 0, max: 1 },
  "shadows.contact": { label: "shadows under people (0 … 1)", min: 0, max: 1 },
  "lamps.power": { label: "lamps' power (×)", min: 0, max: 4 },
  "dark": { label: "dark (0 day … 1 night)", min: 0, max: 1 },
};

const isHex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/**
 * A scene's look, whole: { sky, environment, fog, night } (each null when the file has none of it; night: when there's a
 * sky or an HDRI to have it in). Colours as "#RRGGBB"; numbers with their defaults.
 */
export function lookOf(json) {
  const L = json?.look;
  if (!L || typeof L !== "object") return { sky: null, environment: null, fog: null, night: null, shadows: null, lamps: null, dark: null, quality: null, preset: null, weather: null };
  const kind = SKY_KINDS.some((k) => k.id === L.sky?.kind) ? L.sky.kind : null;
  const sky = kind ? { kind, ...SKY_DEFAULTS[kind], ...L.sky } : null;
  const env = L.environment?.hdri ? { ...ENVIRONMENT_DEFAULTS, ...L.environment } : null;
  let fog = null;
  if (L.fog && typeof L.fog === "object") {
    fog = L.fog.density !== undefined ? { density: num(L.fog.density, FOG_DEFAULTS.density) } : { near: num(L.fog.near, FOG_DEFAULTS.near), far: num(L.fog.far, FOG_DEFAULTS.far) };
    if (isHex(L.fog.color)) fog.color = L.fog.color;
  }
  const night = sky || env || L.night ? { ...NIGHT_DEFAULTS, ...L.night } : null;
  const shadows = L.shadows && typeof L.shadows === "object" ? { ...SHADOW_DEFAULTS, ...L.shadows } : null;
  const lamps = L.lamps && typeof L.lamps === "object" ? { ...LAMPS_DEFAULTS, ...L.lamps } : null;
  if (lamps && !isHex(lamps.color)) delete lamps.color;
  return {
    sky, environment: env, fog, night, shadows, lamps,
    dark: typeof L.dark === "number" ? Math.min(1, Math.max(0, L.dark)) : null,
    quality: QUALITIES.includes(L.quality) ? L.quality : null,
    preset: typeof L.preset === "string" && L.preset ? L.preset : null,
    weather: WEATHERS.some((w) => w.id === L.weather) ? L.weather : null,
  };
}

/** The lamps' power (×) and colour (or null) as a scene's look has them: { power, color }. */
export function lampsOf(json) {
  const l = lookOf(json).lamps;
  return { power: l?.power ?? 1, color: l?.color || null };
}

/** The look's tracks on the scene's timeline: [{ prop, keys }]. */
export const lookTracks = (json) => (json?.timeline?.tracks || []).filter((tr) => tr.target === "look" && LOOK_PROPS[tr.prop] && tr.keys?.length);

/** A number of the look, by its path ("fog.far"): what the file says, else its default (undefined: that part isn't there). */
export function lookValue(look, prop) {
  const [part, key] = prop.split(".");
  return key === undefined ? (look?.[part] ?? undefined) : look?.[part]?.[key];
}

/** The look at the scene's time t: lookOf, with its keyed numbers as the timeline has them then. */
export function lookAt(json, t = 0) {
  const look = lookOf(json), tracks = lookTracks(json);
  if (!tracks.length) return look;
  const tt = timelineTime(json.timeline, t);
  for (const tr of tracks) {
    const [part, key] = tr.prop.split("."), v = valueAt(tr.keys, tt), P = LOOK_PROPS[tr.prop];
    if (typeof v !== "number") continue;
    const at = Math.min(P.max, Math.max(P.min, v));
    if (key === undefined) { look[part] = at; continue; }   // (a number of the look itself: dark)
    // (only what this look has: a painted sky has no haze, a fog by distance no density)
    if (look[part]?.[key] === undefined) continue;
    look[part] = { ...look[part], [key]: at };
  }
  return look;
}

/** Problems with a look block (validateScene's): err(path, message). */
export function lookProblems(L, err) {
  if (L === undefined || L === null) return;
  if (typeof L !== "object" || Array.isArray(L)) return err("look", "should be { sky, environment, fog, night, shadows, lamps, dark, quality, preset }");
  if (L.sky !== undefined) {
    if (!SKY_KINDS.some((k) => k.id === L.sky?.kind)) err("look.sky.kind", `one of ${SKY_KINDS.map((k) => k.id).join(", ")}`);
    for (const k of ["color", "top", "horizon", "ground"]) if (L.sky?.[k] !== undefined && !isHex(L.sky[k])) err(`look.sky.${k}`, "a colour: \"#RRGGBB\"");
    for (const k of ["clouds", "haze"]) if (L.sky?.[k] !== undefined && !(L.sky[k] >= 0 && L.sky[k] <= 1)) err(`look.sky.${k}`, "a number from 0 to 1");
  }
  if (L.weather !== undefined && !WEATHERS.some((w) => w.id === L.weather)) err("look.weather", `one of ${WEATHERS.map((w) => w.id).join(", ")}`);
  if (L.environment !== undefined) {
    if (typeof L.environment?.hdri !== "string" || !L.environment.hdri) err("look.environment.hdri", `one of ${HDRIS.map((h) => h.id).join(", ")}, or a file's path (.hdr, .exr)`);
    if (L.environment?.power !== undefined && !(L.environment.power >= 0)) err("look.environment.power", "a number, 0 or more");
    if (L.environment?.blur !== undefined && !(L.environment.blur >= 0 && L.environment.blur <= 1)) err("look.environment.blur", "a number from 0 to 1");
  }
  if (L.fog !== undefined) {
    const f = L.fog;
    if (!f || typeof f !== "object") err("look.fog", "{ near, far } or { density }");
    else {
      if (f.density !== undefined && !(f.density >= 0)) err("look.fog.density", "a number, 0 or more");
      if (f.near !== undefined && !(f.near >= 0)) err("look.fog.near", "metres, 0 or more");
      if (f.far !== undefined && !(f.far > (f.near ?? FOG_DEFAULTS.near))) err("look.fog.far", "metres, more than near");
      if (f.color !== undefined && !isHex(f.color)) err("look.fog.color", "a colour: \"#RRGGBB\"");
    }
  }
  if (L.night !== undefined) {
    const n = L.night;
    if (!n || typeof n !== "object") err("look.night", "{ stars, moon, fireflies }");
    else {
      if (n.stars !== undefined && !(n.stars >= 0 && n.stars <= 1)) err("look.night.stars", "a number from 0 to 1");
      if (n.fireflies !== undefined && !(Number.isInteger(n.fireflies) && n.fireflies >= 0)) err("look.night.fireflies", "how many: a whole number");
    }
  }
  if (L.shadows !== undefined) {
    const sh = L.shadows;
    if (!sh || typeof sh !== "object") err("look.shadows", "{ soft, contact, wide }");
    else {
      for (const k of ["soft", "contact"]) if (sh[k] !== undefined && !(sh[k] >= 0 && sh[k] <= 1)) err(`look.shadows.${k}`, "a number from 0 to 1");
      if (sh.wide !== undefined && ![true, false, "auto"].includes(sh.wide)) err("look.shadows.wide", "true, false or \"auto\"");
    }
  }
  if (L.lamps !== undefined) {
    const l = L.lamps;
    if (!l || typeof l !== "object") err("look.lamps", "{ power, color }");
    else {
      if (l.power !== undefined && !(l.power >= 0)) err("look.lamps.power", "a number, 0 or more (times each lamp's own)");
      if (l.color !== undefined && !isHex(l.color)) err("look.lamps.color", "a colour: \"#RRGGBB\"");
    }
  }
  if (L.dark !== undefined && !(L.dark >= 0 && L.dark <= 1)) err("look.dark", "a number from 0 (day) to 1 (night)");
  if (L.quality !== undefined && !QUALITIES.includes(L.quality)) err("look.quality", QUALITIES.join(", "));
  if (L.preset !== undefined && (typeof L.preset !== "string" || !L.preset)) err("look.preset", "the name of a look");
}

// ── Looks to start from (presets): each bundles a sky, the sun and the sky's light, fog, shadows and the lamps ──
// Applying one writes them into the scene (presetPatch), so a scene file always says all of its look: it opens the same
// anywhere, without the preset. A project's own are content/looks/<id>.json: { label, icon, look, lighting }.
export const LOOK_PRESETS = [
  { id: "golden-hour", label: "Golden hour", icon: "sunset",
    lighting: { sun: { at: [-14, 5, 6], look: [0, 0, 0], color: "#FFA54F", power: 2.8 }, sky: { color: "#FFC890", ground: "#7A5240", power: 1.0 } },
    look: { sky: { kind: "physical", haze: 0.6, clouds: 0.15 }, environment: { hdri: "sunset", power: 0.8 }, fog: { near: 25, far: 140, color: "#F2C49A" },
      shadows: { soft: 0.35, contact: 0.4 }, dark: 0 } },
  { id: "rainy-day", label: "Rainy day", icon: "cloud-rain",
    lighting: { sun: { at: [-4, 16, 6], look: [0, 0, 0], color: "#C9D3DD", power: 0.7 }, sky: { color: "#C8D2DC", ground: "#6B7480", power: 1.9 } },
    look: { sky: { kind: "painted", top: "#8C99A6", horizon: "#B9C2CA", ground: "#7F8B97", clouds: 0.9 }, environment: { hdri: "overcast", power: 0.9 },
      fog: { density: 0.025 }, shadows: { soft: 0.9, contact: 0.6 }, dark: 0 } },
  { id: "party-night", label: "Party night", icon: "party-popper",
    lighting: { sun: { at: [6, 12, -4], look: [0, 0, 0], color: "#8FA6FF", power: 0.35 }, sky: { color: "#3A4580", ground: "#1E1A2E", power: 0.55 } },
    look: { sky: { kind: "painted", top: "#0E1030", horizon: "#3B2A66", ground: "#14122A", clouds: 0.15 }, environment: { hdri: "night", power: 0.6 },
      night: { stars: 0.8, fireflies: 30 }, shadows: { soft: 0.3, contact: 0.5 }, lamps: { power: 1.6, color: "#FF7AD9" }, dark: 1 } },
  { id: "candle-dinner", label: "Candle dinner", icon: "flame",
    lighting: { sun: { at: [-6, 14, 8], look: [0, 0, 0], color: "#6D7FBF", power: 0.15 }, sky: { color: "#2A2440", ground: "#1A1414", power: 0.35 } },
    look: { sky: { kind: "color", color: "#140F18" }, night: { stars: 0.3, moon: false }, shadows: { soft: 0.6, contact: 0.5 },
      lamps: { power: 1.4, color: "#FFB25C" }, dark: 1 } },
  { id: "studio", label: "Studio", icon: "lamp-ceiling",
    lighting: { sun: { at: [-5, 10, 7], look: [0, 0, 0], color: "#FFFFFF", power: 1.6 }, sky: { color: "#FFFFFF", ground: "#BDBDBD", power: 1.2 } },
    look: { sky: { kind: "color", color: "#E9E9E9" }, environment: { hdri: "studio", power: 1 }, shadows: { soft: 0.7, contact: 0.5 }, dark: 0 } },
];
/** The parts of a look a preset sets (the others, quality, stay as the scene has them). */
export const PRESET_PARTS = ["sky", "environment", "fog", "night", "shadows", "lamps", "dark"];

/**
 * A scene with a preset applied → { look, lighting }: the scene's look with the preset's parts (each one the preset
 * leaves out: gone), its name in preset; the preset's sun and sky light (undefined: as usual). preset: one of
 * LOOK_PRESETS, or a project's ({ id, look, lighting }).
 */
export function presetPatch(json, preset) {
  const look = { ...(json?.look || {}) };
  for (const k of PRESET_PARTS) { if (preset.look?.[k] !== undefined) look[k] = structuredClone(preset.look[k]); else delete look[k]; }
  look.preset = preset.id;
  return { look, lighting: preset.lighting ? structuredClone(preset.lighting) : undefined };
}
/** A scene's look and light as a preset to save ({ label, icon, look, lighting }: content/looks/<id>.json). */
export function presetFrom(json, { label, icon } = {}) {
  const look = {};
  for (const k of PRESET_PARTS) if (json?.look?.[k] !== undefined) look[k] = structuredClone(json.look[k]);
  return { label: label || "My look", ...(icon ? { icon } : {}), look, ...(json?.lighting ? { lighting: structuredClone(json.lighting) } : {}) };
}

// ── the painted sky: a picture of it (equirectangular, or flat for a flat camera), colours as "#RRGGBB" ──
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mixRGB = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// value noise (a hash on a grid, smoothly mixed), and a few octaves of it
function hash(x, y, seed) { let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function noise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, seed) => noise(x, y, seed) * 0.55 + noise(x * 2.03, y * 2.03, seed + 1) * 0.27 + noise(x * 4.1, y * 4.1, seed + 2) * 0.13 + noise(x * 8.3, y * 8.3, seed + 3) * 0.05;

/**
 * The painted sky's colour seen along a direction [x, y, z] (y up; unit length) → [r, g, b] (0 … 1, as the colours
 * are written: sRGB). A gradient from the horizon up to the top, down to the ground below; clouds drawn round and
 * soft (cartoon ones), more of them with clouds (0 … 1).
 */
export function paintedSkyColor(sky, d, seed = 7) {
  const top = hex(sky.top || SKY_DEFAULTS.painted.top), hor = hex(sky.horizon || SKY_DEFAULTS.painted.horizon), gnd = hex(sky.ground || SKY_DEFAULTS.painted.ground);
  const el = Math.asin(Math.max(-1, Math.min(1, d[1])));
  if (el < 0) return mixRGB(hor, gnd, smooth(0, 0.7, -el));
  let c = mixRGB(hor, top, Math.pow(Math.min(1, el / (Math.PI / 2)), 0.55));
  const amount = sky.clouds ?? 0;
  if (amount > 0 && d[1] > 0.02) {
    // (on a ceiling over the scene: far ones squeezed towards the horizon)
    const k = 1 / (d[1] + 0.12), x = d[0] * k * 1.6, z = d[2] * k * 1.6;
    const n = fbm(x, z, seed), edge = 1 - amount * 0.75;
    const m = smooth(edge, edge + 0.08, n) * smooth(0.02, 0.18, d[1]);
    if (m > 0) {
      const shade = smooth(edge, edge + 0.35, fbm(x + 0.07, z + 0.11, seed));   // (their bellies a little darker)
      const cloud = mixRGB(mixRGB(hor, [1, 1, 1], 0.55), [1, 1, 1], shade);
      c = mixRGB(c, cloud, m);
    }
  }
  return c;
}

/**
 * The painted sky as a picture, w × h: → Float32Array of [r, g, b, a] rows from the bottom up. flat: false → all round
 * it (equirectangular: across, all the way round; up, from straight down to straight up); true → what a flat camera
 * sees behind the scene (from a little under the horizon to high up, a quarter of the way round). out(rgb): each
 * colour as it's stored (the renderer's: through the tone mapping's inverse), default as it is.
 */
export function paintSky(sky, w, h, { flat = false, out = (c) => c, seed = 7 } = {}) {
  const data = new Float32Array(w * h * 4);
  const d = [0, 0, 0];
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const el = flat ? -0.08 + v * 1.0 : (v - 0.5) * Math.PI;
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w, az = flat ? (u - 0.5) * (Math.PI / 2) : (u - 0.5) * 2 * Math.PI;
      d[0] = Math.cos(el) * Math.sin(az); d[1] = Math.sin(el); d[2] = -Math.cos(el) * Math.cos(az);
      const c = out(paintedSkyColor(sky, d, seed)), i = (y * w + x) * 4;
      data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 1;
    }
  }
  return data;
}

/** A physical sky's colours, near enough (for a flat camera, and its fog): { top, horizon } at the sun's height el (rad). */
export function physicalSkyColors(el, haze = 0.3) {
  const day = smooth(-0.05, 0.35, el), low = 1 - smooth(0.02, 0.4, Math.abs(el));
  const lerp = (a, b, k) => `#${hex(a).map((x, i) => Math.round((x + (hex(b)[i] - x) * k) * 255).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  let top = lerp("#0B1026", "#3F7FD0", day), horizon = lerp("#1A2240", "#CFE0EE", day);
  horizon = lerp(horizon, "#F0A46A", low * day * 0.9 + low * (1 - day) * 0.4);
  top = lerp(top, "#C7CED6", haze * 0.5);
  horizon = lerp(horizon, "#E6E6E2", haze * 0.35 * day);
  return { top, horizon };
}
