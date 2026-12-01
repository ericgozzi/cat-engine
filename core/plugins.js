// Plugins (roadmap phase 18; docs/plugins.md): the engine is a small core, and every feature that isn't the core is a
// plugin, each a package of its own (packages/<id>). This is the core's side: the registry, and what it asks of a plugin.
// The rules: the core never imports a plugin; a plugin imports nothing of the engine (the core hands it what it may
// use, the api below); plugins never know about each other. So the api is the only contract between them.
//
// A plugin (definePlugin({ … })):
//   id                 "fences": its name, once
//   fields             { fences: { check(value, json, helpers) } }: its part of a scene file. Each key is the plugin's
//                      alone (two plugins can't both have one); check reports problems with helpers.err / warn
//   build(root, json, api)  its part of the 3D: adds to root, → { doors?, tickDoors?(dt), tick?(t, dt) } (all optional);
//                      called only when the file has one of its fields
//   (to come, as plugins need them: upgrade steps, keyable numbers, the editor's panels, tools and outliner rows, its
//   part of the world API)
//
// The api a build gets (createBuildApi): THREE; kit: { box, mat, railingAlong } (core/kit.js); floorY(level): a floor's
// height; groundAt(x, z): the ground's height there, or null (no ground).

const plugins = new Map();   // id → plugin, in the order they came
const owners = new Map();    // a file key → the plugin that has it

/** A plugin, checked: → the same object (frozen). */
export function definePlugin(p) {
  if (!p || typeof p.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(p.id)) throw new Error(`a plugin needs an id: lowercase letters, numbers and - (got ${JSON.stringify(p?.id)})`);
  for (const [k, f] of Object.entries(p.fields || {})) if (typeof f?.check !== "function") throw new Error(`plugin ${p.id}: field "${k}" needs check(value, json, helpers)`);
  if (p.build !== undefined && typeof p.build !== "function") throw new Error(`plugin ${p.id}: build should be a function`);
  return Object.freeze({ fields: {}, ...p });
}
/** Registers a plugin (again: nothing). A field another plugin has: an error. */
export function registerPlugin(p) {
  if (plugins.get(p.id) === p) return p;
  if (plugins.has(p.id)) throw new Error(`there's a plugin "${p.id}" already`);
  for (const k of Object.keys(p.fields)) if (owners.has(k)) throw new Error(`plugin ${p.id}: the field "${k}" is ${owners.get(k).id}'s`);
  plugins.set(p.id, p);
  for (const k of Object.keys(p.fields)) owners.set(k, p);
  return p;
}
/** The plugins there are, in the order they came. */
export const pluginList = () => [...plugins.values()];
export const pluginById = (id) => plugins.get(id) || null;
/** The plugin a file key is part of, or null (the core's, or nobody's). */
export const fieldOwner = (key) => owners.get(key) || null;
/** Does a scene file use a plugin (has one of its fields)? */
export const usesPlugin = (json, p) => Object.keys(p.fields).some((k) => json?.[k] !== undefined);
