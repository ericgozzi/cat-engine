// A camera's filters (docs/roadmap.md, phase 8): what the picture goes through after the scene is drawn, in a list on
// the camera, each on or off, every number keyable. The data only (no three.js, no imports): core/post.js draws them,
// scene/lighting.js's filtersAt gives them at a moment.
//
//   "cameras": [{ "name": "main", …, "filters": [
//     { "kind": "focus", "focus": "fox", "range": 2, "blur": 1 },  a thing kept sharp, else "distance": metres
//     { "kind": "bloom", "power": 0.8 },
//     { "kind": "grade", "warmth": 0.3, "on": false } ] }]          on: false: kept, not drawn
//
// Two stages, whatever the list's order: the light ones (shade, focus, tilt-shift, glow) work on the scene's light
// before it's made into the screen's colours, in that order; then the picture ones (lines, colour, vignette, grain,
// pixels, halftone) on the picture, in the list's order. One of each kind per camera.
// A track keys a number: { target: "<camera's name>", prop: "filter.bloom.power", keys: [[t, v], …] }.

const isHex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

/**
 * The kinds: label (":icon: text"), stage ("light" | "picture"), heavy (half resolution on medium, off on low),
 * tip (one line), keys: { name: { label, min, max, step, value (the default), unit } }, colors: { name: default },
 * thing: it can follow a thing (its "focus": the thing's name).
 */
export const FILTERS = {
  shade: {
    label: ":layers: Shade in corners", stage: "light", heavy: true,
    tip: "Ambient occlusion: corners, creases and where things meet get a soft shade.",
    keys: { power: { label: "Power", min: 0, max: 2, step: 0.05, value: 1 }, reach: { label: "Reach", min: 0.05, max: 2, step: 0.05, value: 0.4, unit: "m" } },
  },
  focus: {
    label: ":focus: Focus", stage: "light", heavy: true, thing: true,
    tip: "Depth of field: sharp at one distance (or on a thing), blurred nearer and further.",
    keys: { distance: { label: "Distance", min: 0.2, max: 100, step: 0.1, value: 6, unit: "m" }, range: { label: "Sharp for", min: 0.1, max: 30, step: 0.1, value: 2, unit: "m" }, blur: { label: "Blur", min: 0, max: 4, step: 0.05, value: 1 } },
  },
  tiltShift: {
    label: ":scan-line: Tilt-shift", stage: "light", heavy: true, thing: true,
    tip: "A sharp band across the picture, blurred above and below: the world looks like a little model.",
    keys: { at: { label: "Band at", min: 0, max: 1, step: 0.01, value: 0.5 }, band: { label: "Band", min: 0, max: 0.8, step: 0.01, value: 0.15 }, blur: { label: "Blur", min: 0, max: 1, step: 0.01, value: 0.6 } },
  },
  bloom: {
    label: ":sparkles: Glow", stage: "light",
    tip: "Bloom: bright things glow into what's round them.",
    keys: { power: { label: "Power", min: 0, max: 3, step: 0.05, value: 0.8 }, reach: { label: "Reach", min: 0, max: 1, step: 0.01, value: 0.4 }, from: { label: "From", min: 0, max: 2, step: 0.01, value: 0.85 } },
  },
  lines: {
    label: ":pen-line: Lines", stage: "picture",
    tip: "Cartoon outlines round things and along their edges.",
    keys: { width: { label: "Width", min: 0.5, max: 4, step: 0.1, value: 1, unit: "px" }, power: { label: "Power", min: 0, max: 1, step: 0.01, value: 0.85 } },
    colors: { color: "#2A2420" },
  },
  grade: {
    label: ":palette: Colour", stage: "picture",
    tip: "Colour grading: contrast, how vivid, warmer or cooler, a green or pink tint, lighter or darker.",
    keys: {
      contrast: { label: "Contrast", min: -1, max: 1, step: 0.01, value: 0 }, vivid: { label: "Vivid", min: -1, max: 1, step: 0.01, value: 0 },
      warmth: { label: "Warmth", min: -1, max: 1, step: 0.01, value: 0 }, tint: { label: "Tint", min: -1, max: 1, step: 0.01, value: 0 },
      light: { label: "Light", min: -1, max: 1, step: 0.01, value: 0 },
    },
  },
  vignette: {
    label: ":aperture: Vignette", stage: "picture",
    tip: "The picture's edges darker (or another colour), as an old lens has them.",
    keys: { power: { label: "Power", min: 0, max: 1, step: 0.01, value: 0.45 }, size: { label: "Size", min: 0, max: 1, step: 0.01, value: 0.55 } },
    colors: { color: "#000000" },
  },
  grain: {
    label: ":sparkle: Grain", stage: "picture",
    tip: "Film grain: a fine noise that moves.",
    keys: { power: { label: "Power", min: 0, max: 1, step: 0.01, value: 0.25 } },
  },
  pixels: {
    label: ":grid-3x3: Pixels", stage: "picture",
    tip: "Pixelate: the picture made of big square pixels.",
    keys: { size: { label: "Size", min: 1, max: 32, step: 1, value: 6, unit: "px" } },
  },
  halftone: {
    label: ":circle-dot: Halftone", stage: "picture",
    tip: "Printed in dots, as a comic book: bigger dots where it's darker.",
    keys: { size: { label: "Size", min: 3, max: 40, step: 1, value: 8, unit: "px" }, angle: { label: "Angle", min: 0, max: 90, step: 1, value: 45, unit: "°" }, power: { label: "Power", min: 0, max: 1, step: 0.01, value: 1 } },
  },
};
export const FILTER_KINDS = Object.keys(FILTERS);
/** The light stage's order (the picture ones keep the list's). */
const LIGHT_ORDER = ["shade", "focus", "tiltShift", "bloom"];
/** What can be keyed, by its track's prop: "filter.bloom.power" → { kind, key, label ("Glow: power"), name (the key's own: "Power"), min, max, step, value, unit }. */
const plain = (label) => label.replace(/^:[\w-]+:\s*/, "");
export const FILTER_PROPS = Object.fromEntries(FILTER_KINDS.flatMap((kind) => Object.entries(FILTERS[kind].keys).map(([key, K]) =>
  [`filter.${kind}.${key}`, { kind, key, ...K, name: K.label, label: `${plain(FILTERS[kind].label)}: ${K.label.toLowerCase()}${K.unit ? ` (${K.unit})` : ""}` }])));

/** A new filter of a kind, as it's added to a camera: just its kind (its numbers: the defaults). */
export const newFilter = (kind) => ({ kind });

/**
 * One filter, whole: { kind, on (true / false), focus (a thing's name, or null), …every key (its value, else the default),
 * …colours }. null: not a kind there is.
 */
export function filterOf(f) {
  const F = FILTERS[f?.kind];
  if (!F) return null;
  const out = { kind: f.kind, on: f.on !== false, focus: F.thing && typeof f.focus === "string" && f.focus ? f.focus : null };
  for (const [k, K] of Object.entries(F.keys)) out[k] = typeof f[k] === "number" && Number.isFinite(f[k]) ? Math.min(K.max, Math.max(K.min, f[k])) : K.value;
  for (const [k, d] of Object.entries(F.colors || {})) out[k] = isHex(f[k]) ? f[k].toUpperCase() : d;
  return out;
}

/** A camera's filters, whole (filterOf each; unknown kinds and repeats left out), in its list's order. */
export function filtersOf(cam) {
  const seen = new Set(), out = [];
  for (const f of Array.isArray(cam?.filters) ? cam.filters : []) {
    const w = filterOf(f);
    if (!w || seen.has(w.kind)) continue;
    seen.add(w.kind);
    out.push(w);
  }
  return out;
}

/** The filters drawn, in the order they're drawn: the ones on, the light stage first (its own order), then the picture's. */
export function drawOrder(filters) {
  const on = (filters || []).filter((f) => f.on);
  return [...LIGHT_ORDER.map((k) => on.find((f) => f.kind === k)).filter(Boolean), ...on.filter((f) => FILTERS[f.kind].stage === "picture")];
}

/** What's drawn at a quality level ("low" | "medium" | "high"): the heavy ones off on low (and at half size on medium). */
export const forQuality = (filters, level) => (level === "low" ? filters.filter((f) => !FILTERS[f.kind].heavy) : filters);

/** A camera's tracks of its filters' numbers (a track { target: its name, prop: "filter.bloom.power" }). */
export const filterTracks = (json, name) => (json?.timeline?.tracks || []).filter((tr) => tr.target === name && FILTER_PROPS[tr.prop] && tr.keys?.length);

/** Is a number of a camera's filter keyed? (camera's name, "filter.bloom.power") */
export const filterKeyed = (json, name, prop) => filterTracks(json, name).some((tr) => tr.prop === prop);
// (a camera's filters at a moment, keys and all: filtersAt, in scene/lighting.js with the cameras' other keys)

/** Problems with a camera's filters (validateScene's): err(path, message). */
export function filterProblems(list, err, at = "filters") {
  if (list === undefined) return;
  if (!Array.isArray(list)) return err(at, "a list of filters: [{ kind, … }]");
  const seen = new Set();
  list.forEach((f, i) => {
    const p = `${at}[${i}]`, F = FILTERS[f?.kind];
    if (!F) return err(`${p}.kind`, `one of ${FILTER_KINDS.join(", ")}`);
    if (seen.has(f.kind)) err(`${p}.kind`, `a second ${f.kind}: one of each kind per camera`);
    seen.add(f.kind);
    if (f.on !== undefined && typeof f.on !== "boolean") err(`${p}.on`, "true or false");
    if (f.focus !== undefined && !(F.thing && typeof f.focus === "string")) err(`${p}.focus`, F.thing ? "a thing's name" : `${f.kind} doesn't follow a thing`);
    for (const [k, K] of Object.entries(F.keys)) if (f[k] !== undefined && !(typeof f[k] === "number" && f[k] >= K.min && f[k] <= K.max)) err(`${p}.${k}`, `a number from ${K.min} to ${K.max}`);
    for (const k of Object.keys(F.colors || {})) if (f[k] !== undefined && !isHex(f[k])) err(`${p}.${k}`, "a colour: \"#RRGGBB\"");
    for (const k of Object.keys(f)) if (k !== "kind" && k !== "on" && !(k === "focus" && F.thing) && !(k in F.keys) && !(k in (F.colors || {}))) err(`${p}.${k}`, `${f.kind} has no ${k}`);
  });
}
