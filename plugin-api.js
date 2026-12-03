// The engine's api for its plugins' files (docs/plugins.md): handed over before they load, as a global (never imported
// by a plugin). plugins.js imports this first. What's here is what plugins may use of the engine, by area.
import * as kit from "./core/kit.js";
import * as parts from "./core/parts.js";
import * as materials from "./core/materials.js";
import * as looks from "./looks.js";
import * as registry from "./registry.js";
import * as skeleton from "./core/skeleton.js";
import * as probe from "./core/probe.js";
import { floors } from "./core/plugins.js";

// floors: a scene's floors (levels) and what's on them: levelsOf(json), levelOf(json, id), levelY(json, id),
// floorHeight(json, id), floorOutlines(json, id) (its rooms' and slabs' outlines), insidePolygon(pts, x, z). scene/data.js
// hands them to the registry as it loads (core/plugins.js: provideFloors): nothing here imports it (no cycle).
export const API = Object.freeze({ kit, parts, materials, looks, registry, skeleton, probe, floors });
globalThis[Symbol.for("cat-engine.api")] ??= API;
// (a plugin's files that loaded first, while the engine's modules were waiting on something: they go on now)
for (const ok of globalThis[Symbol.for("cat-engine.api-waiting")]?.splice(0) || []) ok(globalThis[Symbol.for("cat-engine.api")]);
