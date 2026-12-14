// What the Character plugin uses of the engine: its api, handed over by the engine before the plugin's files load
// (plugin-api.js: a global it sets), never imported. The plugin's files import their engine things from here.
// (the engine's own modules can be waiting on something (a top-level await), so its plugins.js may load this before it
// has handed the api over: then it waits for it, which plugin-api.js says when it's there)
const KEY = Symbol.for("cat-engine.api"), WAITING = Symbol.for("cat-engine.api-waiting");
const E = globalThis[KEY] ?? await new Promise((ok) => (globalThis[WAITING] ??= []).push(ok));

export const { box, cyl, sphere, rod, group, mat, disposeTree, sharedGeometry, ball, shade, mix, lum } = E.kit;
export const { buildParts, wearGroup, lookColors } = E.parts;
export const { textureURL } = E.materials;
export const { normalizeLook, lookKey, animalOf, defaultLook, randomLook, TOPS, PANTS, HATS, ACCS, TOP_COLORS, PANTS_COLORS, wornExtras, itemColor } = E.looks;
export const { MOVES, MOVE_LIST, CAST, SKELETONS, CHANNELS, ANIMALS, register } = E.registry;
export const { restPose, toward, wrapAngle } = E.skeleton;
export const { groundProbe, targetPoint } = E.probe;
