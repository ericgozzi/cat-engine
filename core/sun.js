// Where the sun is, for daylight and evening lights. (No three.js here, so a page can use it before the 3D loads.)

// Approximate sun position for a local date/time at a given latitude (and longitude: where in its time zone the
// place is, so when its sun is highest; none: Central Europe's, ≈ 12:20, 13:20 in summer).
// Returns elevation (rad, <0 = below horizon) and azimuth (rad from south, + = west).
export function sunAt(d, latDeg = 47, lonDeg) {
  const N = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
  const decl = ((23.44 * Math.PI) / 180) * Math.sin((2 * Math.PI * (284 + N)) / 365);
  const jan = new Date(d.getFullYear(), 0, 1).getTimezoneOffset();
  const jul = new Date(d.getFullYear(), 6, 1).getTimezoneOffset();
  const dst = d.getTimezoneOffset() < Math.max(jan, jul) ? 1 : 0;
  // the sun is highest at 12:00 on its time zone's middle line (every 15°), later west of it
  const solarNoon = (Number.isFinite(lonDeg) ? 12 + (Math.round(lonDeg / 15) * 15 - lonDeg) / 15 : 12.3) + dst;
  const h = d.getHours() + d.getMinutes() / 60;
  const H = ((h - solarNoon) * 15 * Math.PI) / 180;
  const lat = (latDeg * Math.PI) / 180;
  const el = Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat));
  return { el, az };
}

/** Where a scene says it is (its lighting.place: { lat, lon, north }), with what it leaves out as usual. */
export const PLACE = { lat: 47.4, north: 0 };
export const placeOf = (json) => ({ ...PLACE, ...json?.lighting?.place });

/**
 * The way to the sun (by day) or to the moon (at night: up, across from where the sun went down), as a unit
 * [x, y, z] in the scene: north is −z unless `north` (degrees) turns it, towards +x (90: north is +x, east +z).
 * Kept a little over the horizon, so the light always comes from above.
 */
export function sunDirection(el, az, north = 0) {
  let [x, y, z] = el > -0.03 ? [-Math.sin(az) * Math.cos(el), Math.max(0.12, Math.sin(el)), Math.cos(az) * Math.cos(el)] : [Math.sin(az) * 0.5, 0.85, -Math.cos(az) * 0.5];
  if (north) { const n = (north * Math.PI) / 180, c = Math.cos(n), s = Math.sin(n); [x, z] = [x * c - z * s, x * s + z * c]; }
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len];
}
