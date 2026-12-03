// Keys on a timeline (scene-format.md, "The timeline"): a track's [[t, value, ease?], …], its value at any moment.
// No three.js here: the look (scene/look.js) reads it where there's none.
//   value: a number, or a list / object of numbers (the camera's { at, look }); anything else (a name) jumps half way.
//   ease: how it goes from this key to the next one (the key that leaves says; none: "smooth", as before 2026-12-01):
//     "smooth" slows to a stop at both keys · "linear" steady · "in" starts slow · "out" ends slow ·
//     "hold" stays, then jumps at the next key · [x1, y1, x2, y2] a bezier as CSS's cubic-bezier() (x1, x2 in 0 … 1;
//     y1, y2 may go past 0 … 1: it overshoots).

/** The eases by name: f (0 … 1, how far in time) → how far in value. */
export const EASES = {
  smooth: (f) => f * f * (3 - 2 * f),
  linear: (f) => f,
  in: (f) => f * f,
  out: (f) => 1 - (1 - f) * (1 - f),
  hold: () => 0,
};
/** The eases the editor offers: [id, label, icon]. */
export const EASE_KINDS = [
  ["smooth", "Ease", "spline"], ["linear", "Linear", "slash"], ["in", "Ease in", "trending-up"],
  ["out", "Ease out", "trending-down"], ["hold", "Hold", "rectangle"], ["bezier", "Bézier", "pencil"],
];

/** CSS's cubic-bezier(x1, y1, x2, y2) at time f (0 … 1): the curve's y where its x is f. */
export function cubicBezier(x1, y1, x2, y2, f) {
  if (f <= 0) return 0;
  if (f >= 1) return 1;
  const X1 = Math.min(1, Math.max(0, x1)), X2 = Math.min(1, Math.max(0, x2));
  const bx = (u) => 3 * (1 - u) * (1 - u) * u * X1 + 3 * (1 - u) * u * u * X2 + u * u * u;
  let lo = 0, hi = 1, u = f;
  for (let n = 0; n < 32; n++) { if (bx(u) < f) lo = u; else hi = u; u = (lo + hi) / 2; }
  return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
}
/** Is it an ease a file can say? */
export const isEase = (e) => e == null || (typeof e === "string" && e in EASES) || (Array.isArray(e) && e.length === 4 && e.every(Number.isFinite));
/** The ease a key leaves with ("smooth" when it says none, or one it doesn't know). */
export const easeOf = (key) => (isEase(key?.[2]) && key?.[2] != null ? key[2] : "smooth");
/** An ease at f: by name or a bezier. */
export function eased(ease, f) {
  if (Array.isArray(ease) && isEase(ease)) return cubicBezier(ease[0], ease[1], ease[2], ease[3], f);
  return (EASES[ease] || EASES.smooth)(f);
}

/** The timeline's own time at the scene's time t (looping, or held at its end). */
export function timelineTime(tl, t) {
  const L = tl?.length || 10;
  return tl?.loop === false ? Math.min(Math.max(t, 0), L) : ((t % L) + L) % L;
}

function mix(a, b, f) {
  if (typeof a === "number") return typeof b === "number" ? a + (b - a) * f : a;
  if (Array.isArray(a)) return a.map((x, i) => mix(x, b?.[i] ?? x, f));
  if (a && typeof a === "object") return Object.fromEntries(Object.entries(a).map(([k, x]) => [k, mix(x, b?.[k] ?? x, f)]));
  return f < 0.5 ? a : b;
}
/** A key track's value at time t: [[t, v, ease?], …] (before the first: the first; after the last: the last). */
export function valueAt(keys, t) {
  const ks = [...(keys || [])].sort((a, b) => a[0] - b[0]);
  if (!ks.length) return undefined;
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    const [t0, v0] = ks[i - 1], [t1, v1] = ks[i];
    if (t === t1) return v1;   // (on a key: its value, also after a hold)
    if (t < t1) { const e = easeOf(ks[i - 1]); return e === "hold" ? v0 : mix(v0, v1, eased(e, (t - t0) / (t1 - t0))); }
  }
  return ks.at(-1)[1];
}

// ── markers: named moments of a timeline (timeline.markers: [{ at, name }]), on the editor's ruler, for pages to play
// from, to and wait for (world.timeline: api/playhead.js) ──
/** A timeline's markers, in time order (ones without a name or a moment: left out). */
export function markersOf(tl) {
  return (tl?.markers || []).filter((m) => m && typeof m.name === "string" && m.name && Number.isFinite(m.at)).sort((a, b) => a.at - b.at);
}
/** A moment: seconds as they are, or a marker's name → its seconds; undefined: none; an unknown name: null. */
export function momentOf(tl, x) {
  if (x === undefined || x === null) return undefined;
  if (typeof x === "number") return Number.isFinite(x) ? x : null;
  return markersOf(tl).find((m) => m.name === x)?.at ?? null;
}
/** Problems with a timeline's markers (validateScene's): err(path, message). */
export function markerProblems(tl, err) {
  if (tl?.markers === undefined) return;
  if (!Array.isArray(tl.markers)) return err("timeline.markers", "should be [{ at, name }, …]");
  const seen = new Set();
  tl.markers.forEach((m, j) => {
    const p = `timeline.markers[${j}]`;
    if (!m || typeof m.name !== "string" || !m.name.trim()) err(`${p}.name`, "a marker needs a name");
    else if (seen.has(m.name)) err(`${p}.name`, `"${m.name}" is there twice: a page finds a marker by its name`);
    else seen.add(m.name);
    if (!Number.isFinite(m?.at) || m.at < 0) err(`${p}.at`, "should be seconds (0 or more)");
    else if (tl.length > 0 && m.at > tl.length) err(`${p}.at`, `past the timeline's end (${tl.length} s)`);
  });
}
