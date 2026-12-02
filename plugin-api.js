// The engine's api for its plugins' files (docs/plugins.md): handed over before they load, as a global (never imported
// by a plugin). plugins.js imports this first. What's here is what plugins may use of the engine, by area.
import * as kit from "./core/kit.js";
import * as parts from "./core/parts.js";
import * as materials from "./core/materials.js";
import * as looks from "./looks.js";
import * as registry from "./registry.js";
import * as skeleton from "./core/skeleton.js";
import * as probe from "./core/probe.js";

export const API = Object.freeze({ kit, parts, materials, looks, registry, skeleton, probe });
globalThis[Symbol.for("cat-engine.api")] ??= API;
// (a plugin's files that loaded first, while the engine's modules were waiting on something: they go on now)
for (const ok of globalThis[Symbol.for("cat-engine.api-waiting")]?.splice(0) || []) ok(globalThis[Symbol.for("cat-engine.api")]);
