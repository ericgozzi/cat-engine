// A focus range (roadmap phase 16): a part of the timeline that Play loops while working on it. Kept per file (and per
// animation of an asset) in this browser, never in the scene: a page plays the whole timeline. Plain numbers here (no
// Vue): the timeline panel draws it, the viewport loops it (test/focus.test.mjs).

const MIN = 0.1;   // (s: the shortest a range can be)
const r2 = (x) => Math.round(x * 100) / 100;

/** Where it's kept: one per file (an asset's: per animation). */
export const focusKey = (file, anim = null) => `editor-focus:${file}${anim ? `#${anim}` : ""}`;

/** A range made sound in a timeline L long: { from, to } in 0 … L, at least MIN long; else null. */
export function cleanFocus(f, L = Infinity) {
  if (!f || !Number.isFinite(f.from) || !Number.isFinite(f.to)) return null;
  let from = Math.max(0, Math.min(f.from, f.to)), to = Math.min(L, Math.max(f.from, f.to));
  if (to - from < MIN) { if (from + MIN <= L) to = from + MIN; else if (to - MIN >= 0) from = to - MIN; else return null; }
  return { from: r2(from), to: r2(to) };
}
export function loadFocus(storage, file, anim = null) {
  try { return cleanFocus(JSON.parse(storage.getItem(focusKey(file, anim)))); } catch { return null; }
}
export function saveFocus(storage, file, anim, f) {
  try { if (f) storage.setItem(focusKey(file, anim), JSON.stringify(f)); else storage.removeItem(focusKey(file, anim)); } catch {}
}
/** Where Play starts: the playhead if it's in the range, else the range's start. */
export const startIn = (f, t) => (f && (t < f.from || t >= f.to) ? f.from : t);
/** Has the timeline (at tt) left the range, so Play goes back to its start? */
export const pastFocus = (f, tt) => !!f && (tt >= f.to || tt < f.from - 0.05);
/** A new range: the picked keys' span (two or more apart), else from the playhead, a quarter of the timeline. */
export function focusFor(times, t, L) {
  const ts = times.filter(Number.isFinite);
  if (ts.length > 1 && Math.max(...ts) - Math.min(...ts) >= MIN) return cleanFocus({ from: Math.min(...ts), to: Math.max(...ts) }, L);
  return cleanFocus({ from: t, to: Math.min(L, t + Math.max(MIN, L / 4)) }, L);
}
/** A range dragged: its start or end ("from", "to"), or all of it ("move"), by dt seconds from how it was (f0). */
export function dragFocus(f0, which, dt, L) {
  if (which === "move") { const w = f0.to - f0.from, from = Math.min(L - w, Math.max(0, f0.from + dt)); return cleanFocus({ from, to: from + w }, L); }
  if (which === "from") return cleanFocus({ from: Math.min(f0.from + dt, f0.to - MIN), to: f0.to }, L);
  return cleanFocus({ from: f0.from, to: Math.max(f0.to + dt, f0.from + MIN) }, L);
}
