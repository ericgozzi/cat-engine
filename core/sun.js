// Where the sun is, for daylight and evening lights. (No three.js here, so a page can use it before the 3D loads.)

// Approximate sun position for a local date/time at a given latitude.
// Returns elevation (rad, <0 = below horizon) and azimuth (rad from south, + = west).
export function sunAt(d, latDeg = 47) {
  const N = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
  const decl = ((23.44 * Math.PI) / 180) * Math.sin((2 * Math.PI * (284 + N)) / 365);
  const jan = new Date(d.getFullYear(), 0, 1).getTimezoneOffset();
  const jul = new Date(d.getFullYear(), 6, 1).getTimezoneOffset();
  const dst = d.getTimezoneOffset() < Math.max(jan, jul) ? 1 : 0;
  const solarNoon = 12.3 + dst; // Central Europe: sun is highest ≈ 12:20 (13:20 in summer)
  const h = d.getHours() + d.getMinutes() / 60;
  const H = ((h - solarNoon) * 15 * Math.PI) / 180;
  const lat = (latDeg * Math.PI) / 180;
  const el = Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat));
  return { el, az };
}
