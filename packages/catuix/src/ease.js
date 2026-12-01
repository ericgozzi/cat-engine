// Eases between two keys, as the graph draws them (CurveGraph.vue): the Cat engine's timeline has the same ones
// (engine/scene/keys.js; catUIX doesn't import the engine, so the dozen lines are here too, and test/ease.test.js
// checks them). An ease: "smooth" (the default) | "linear" | "in" | "out" | "hold" | [x1, y1, x2, y2] (CSS's
// cubic-bezier(): x1, x2 in 0 … 1; y past 0 … 1 overshoots). f: 0 … 1 in time → 0 … 1 in value.

export const EASES = {
  smooth: (f) => f * f * (3 - 2 * f),
  linear: (f) => f,
  in: (f) => f * f,
  out: (f) => 1 - (1 - f) * (1 - f),
  hold: () => 0,
};
/** Each named ease as the very same bezier (a handle dragged starts from the curve it was): exact, not a fit. */
export const BEZIER_OF = {
  smooth: [1 / 3, 0, 2 / 3, 1],
  linear: [1 / 3, 1 / 3, 2 / 3, 2 / 3],
  in: [1 / 3, 0, 2 / 3, 1 / 3],
  out: [1 / 3, 2 / 3, 2 / 3, 1],
};

/** CSS's cubic-bezier(x1, y1, x2, y2) at f: the curve's y where its x is f. */
export function cubicBezier(x1, y1, x2, y2, f) {
  if (f <= 0) return 0;
  if (f >= 1) return 1;
  const X1 = Math.min(1, Math.max(0, x1)), X2 = Math.min(1, Math.max(0, x2));
  const bx = (u) => 3 * (1 - u) * (1 - u) * u * X1 + 3 * (1 - u) * u * u * X2 + u * u * u;
  let lo = 0, hi = 1, u = f;
  for (let n = 0; n < 32; n++) { if (bx(u) < f) lo = u; else hi = u; u = (lo + hi) / 2; }
  return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
}
export const isBezier = (e) => Array.isArray(e) && e.length === 4 && e.every(Number.isFinite);
/** An ease at f (one it doesn't know: smooth). */
export const eased = (e, f) => (isBezier(e) ? cubicBezier(e[0], e[1], e[2], e[3], f) : (EASES[e] || EASES.smooth)(f));
/** An ease as a bezier [x1, y1, x2, y2] (hold: none, null). */
export const toBezier = (e) => (isBezier(e) ? [...e] : e === "hold" ? null : [...(BEZIER_OF[e] || BEZIER_OF.smooth)]);

/** The curves' colours, a track each in turn (CurveGraph's; an app's list of the tracks can show the same). */
export const CURVE_COLORS = ["#FF8A3D", "#5BB4FF", "#7ED67E", "#F2C94C", "#D98CFF", "#FF6B8B", "#4FD1C5", "#C0A080"];
