// The sun at a time of day, as a scene's lighting (the Sun & sky key's screen, SkyScope.vue and SunPanel.vue): where it is (core/sun.js, at the
// scene's place: its latitude, longitude and north, lighting.place; on a summer's day), its colour (low and warm, high and pale; the moon at night) and how bright it and the sky are,
// the way the API's world.setTime lights a page (api/world.js's setSky). Plain numbers: no three.js here.
import { sunAt, sunDirection, PLACE } from "@engine/core/sun.js";

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lerp = (a, b, k) => `#${hex(a).map((x, i) => Math.round(x + (hex(b)[i] - x) * k).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
const r1 = (x) => Math.round(x * 10) / 10;
const C = { sunLow: "#FF9F5A", sunHigh: "#FFF1DC", moon: "#A9BCFF", skyNight: "#56618F", skyDay: "#FFFFFF", gndNight: "#25232E", gndDay: "#D9CBB8" };
export const FIRST_HOUR = 4, LAST_HOUR = 23;   // (the screen shows this much of the day)

/** A summer's day at that hour (hour in hours, 7.5 = 07:30): a scene has no season, and a long day lights it best
 *  (south of the equator: in December). */
const at = (hour, lat) => new Date(new Date().getFullYear(), lat < 0 ? 11 : 5, 21, Math.floor(hour), Math.round((hour % 1) * 60));
/** Where the sun is at that hour, at a place ({ lat, lon, north }; none: as usual): { el, az } (radians). */
export const sunOf = (hour, place = PLACE) => sunAt(at(hour, place.lat ?? PLACE.lat), place.lat ?? PLACE.lat, place.lon);
/** How high the sun is at that hour (radians; < 0: below the horizon). */
export const elevation = (hour, place) => sunOf(hour, place).el;
/** "07:30" */
export const clock = (hour) => `${String(Math.floor(hour)).padStart(2, "0")}:${String(Math.round((hour % 1) * 60)).padStart(2, "0")}`;

/** The scene's sun and sky at that hour (at its place): { sun: { at, look, color, power }, sky: { color, ground, power }, el }. */
export function lightAt(hour, place = PLACE) {
  const { el, az } = sunOf(hour, place);
  const d = sunDirection(el, az, place.north || 0).map((x) => r1(x * 18));
  const sunI = 2.2 * smooth(-0.02, 0.22, el), moonI = 0.45 * (1 - smooth(-0.2, -0.03, el)), dayK = smooth(-0.15, 0.25, el);
  return {
    el,
    sun: { at: d, look: [0, 0, 0], color: moonI > sunI ? C.moon : lerp(C.sunLow, C.sunHigh, smooth(0, 0.5, el)), power: r1(Math.max(sunI, moonI, 0.3)) },
    sky: { color: lerp(C.skyNight, C.skyDay, dayK), ground: lerp(C.gndNight, C.gndDay, dayK), power: r1(0.9 + 0.7 * dayK) },
  };
}
/** The hour whose sun is nearest to where this one is ([x, y, z] from what it shines at): to show it on the screen. */
export function hourOf(sunAtPos, look = [0, 0, 0], color = "", place = PLACE) {
  if (String(color).toUpperCase() === C.moon) return LAST_HOUR;   // (the moon: it's night)
  const v = sunAtPos.map((x, i) => x - look[i]), n = Math.hypot(...v) || 1;
  let best = 12, score = -2;
  for (let h = FIRST_HOUR; h <= LAST_HOUR; h += 0.25) {
    if (elevation(h, place) < -0.03) continue;   // (by day: the sun, not the moon)
    const w = lightAt(h, place).sun.at, m = Math.hypot(...w) || 1, dot = (v[0] * w[0] + v[1] * w[1] + v[2] * w[2]) / (n * m);
    if (dot > score) { score = dot; best = h; }
  }
  return best;
}
/** The keys under the screen: a time each. */
export const TIMES = [
  { id: "morning", label: "Morning", icon: "sunrise", hour: 7.5 },
  { id: "noon", label: "Noon", icon: "sun", hour: 13 },
  { id: "evening", label: "Evening", icon: "sunset", hour: 20 },
  { id: "night", label: "Night", icon: "moon", hour: 23 },
];
