// Where the sun is at a scene's place (lighting.place: lat, lon, north): core/sun.js, and the scene file's check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sunAt, sunDirection, placeOf, PLACE } from "../core/sun.js";
import { validateScene } from "../scene/data.js";
import { lightingOf } from "../scene/lighting.js";

const june = (h) => new Date(2026, 5, 21, Math.floor(h), Math.round((h % 1) * 60));
const highest = (lat, lon) => { let best = { el: -9 }; for (let h = 6; h <= 20; h += 0.25) { const s = sunAt(june(h), lat, lon); if (s.el > best.el) best = { el: s.el, h }; } return best; };

test("the further north, the lower the sun at noon; south of the equator, low in June", () => {
  const zurich = highest(47.4), reykjavik = highest(64.1), singapore = highest(1.3), sydney = highest(-33.9);
  assert.ok(reykjavik.el < zurich.el && zurich.el < singapore.el);
  assert.ok(sydney.el < zurich.el);
});

test("longitude: the sun is highest later in the west of its time zone, and none keeps Central Europe's noon", () => {
  const east = highest(47, 14), west = highest(47, -7);
  assert.ok(west.h > east.h, `${west.h} > ${east.h}`);
  assert.deepEqual(sunAt(june(12), 47), sunAt(june(12), 47, undefined));
});

test("north turns the way to the sun round the up axis; 0 leaves it as before", () => {
  const { el, az } = sunAt(june(10), 47.4, 8.5);
  const d0 = sunDirection(el, az), d90 = sunDirection(el, az, 90);
  assert.ok(Math.abs(Math.hypot(...d0) - 1) < 1e-9);
  assert.ok(Math.abs(d0[1] - d90[1]) < 1e-9);   // (as high)
  // north at +x (90): what was at −z (north) is now at +x
  const n = sunDirection(0.3, Math.PI, 90);   // (az π: the sun in the north)
  assert.ok(n[0] > 0.9 * Math.hypot(n[0], n[2]), JSON.stringify(n));
});

test("a scene's place: as usual unless it says, and the file is checked", () => {
  assert.deepEqual(placeOf({}), PLACE);
  assert.equal(lightingOf({ lighting: { place: { lat: -33.9, lon: 151.2, north: 30 } } }).place.north, 30);
  const bad = validateScene({ format: 1, lighting: { place: { lat: 120, north: "up" } } });
  const msgs = JSON.stringify(bad);
  assert.match(msgs, /lighting\.place\.lat/);
  assert.match(msgs, /lighting\.place\.north/);
  assert.doesNotMatch(JSON.stringify(validateScene({ format: 1, lighting: { place: { lat: 47.4, lon: 8.5, north: -45 } } })), /lighting\.place/);
});
