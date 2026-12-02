// Plugins (roadmap phase 18; docs/plugins.md): the engine is a small core, and every feature that isn't the core is a
// plugin, each a package of its own (packages/<id>). This is the core's side: the registry, and what it asks of a plugin.
// The rules: the core never imports a plugin; a plugin imports nothing of the engine (the core hands it what it may
// use, the api below); plugins never know about each other. So the api is the only contract between them.
//
// A plugin (definePlugin({ … })):
//   id                 "fences": its name, once
//   fields             { fences: { check(value, json, helpers), items? } }: its part of a scene file. Each key is the
//                      plugin's alone (two plugins can't both have one); check reports problems with helpers.err / warn.
//                      items: the field is a list of things in the scene the editor can pick ({ kind: "fence", points:
//                      true (each has points: [[x, z, y?]…]), level: true (each on a floor), plan: true (picked in the
//                      Plan), layer: "outdoor", standOn: false, doors(item, i) → the names of its doors }): the editor
//                      moves, drags the points of, deletes, mirrors and copies them to another floor by that alone
//   build(root, json, api)  its part of the 3D: adds to root, → { doors?, tickDoors?(dt), tick?(t, dt) } (all optional);
//                      called only when the file has one of its fields
//   provides           { people: { buildCharacter, … } }: services the core asks for by name (service("people")) where
//                      it needs what the plugin does (the scene builder's people, the cast, world.character); none: the
//                      core goes without (people in a file stay there, not drawn)
//   setup             (its files get the engine's api before they load: plugin-api.js, a global the engine sets)
//   (to come, as plugins need them: upgrade steps, keyable numbers, its part of the world API. Its frontend, the
//   editor's slots: its package's editor/index.js, docs/plugins.md)
//
// The api a build gets (createBuildApi): THREE; kit: { box, mat, railingAlong } (core/kit.js); floorY(level): a floor's
// height; groundAt(x, z): the ground's height there, or null (no ground); own(group, kind, i): says a group is that
// item (the editor picks it by that).

const plugins = new Map();   // id → plugin, in the order they came
const owners = new Map();    // a file key → the plugin that has it
let on = null;               // the ids a project uses (engine.config.json "plugins"; null: all of them)

/** A plugin, checked: → the same object (frozen). */
export function definePlugin(p) {
  if (!p || typeof p.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(p.id)) throw new Error(`a plugin needs an id: lowercase letters, numbers and - (got ${JSON.stringify(p?.id)})`);
  for (const [k, f] of Object.entries(p.fields || {})) {
    if (typeof f?.check !== "function") throw new Error(`plugin ${p.id}: field "${k}" needs check(value, json, helpers)`);
    if (f.items !== undefined && !(typeof f.items?.kind === "string" && /^[a-z][a-zA-Z0-9]*$/.test(f.items.kind))) throw new Error(`plugin ${p.id}: field "${k}" items need a kind (a word: "fence")`);
  }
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
/** Which plugins a project uses (engine.config.json "plugins": their ids; null: all). One that's off stays known (its
 *  fields aren't "left over?") but isn't asked: its fields aren't built nor checked, its things aren't the editor's. */
export function setPluginsOn(ids) { on = Array.isArray(ids) ? new Set(ids) : null; }
export const isPluginOn = (id) => !on || on.has(id);
/** The plugins in use, in the order they came. */
export const pluginList = () => [...plugins.values()].filter((p) => isPluginOn(p.id));
/** Every plugin there is, on or off. */
export const knownPlugins = () => [...plugins.values()];
export const pluginById = (id) => plugins.get(id) || null;
/** The plugin in use a file key is part of, or null (the core's, nobody's, or an off plugin's: knownOwner). */
export const fieldOwner = (key) => { const p = owners.get(key); return p && isPluginOn(p.id) ? p : null; };
/** The plugin a file key is part of, on or off. */
export const knownOwner = (key) => owners.get(key) || null;
/** The kinds of things plugins put in scenes (their fields' items): [{ kind, field, plugin, points, level, plan, layer, standOn, doors }]. */
export const ownedKinds = () => pluginList().flatMap((p) => Object.entries(p.fields).filter(([, f]) => f.items).map(([field, f]) => ({ ...f.items, field, plugin: p.id })));
/** One of them by its kind ("fence"), or null. */
export const ownedKind = (kind) => ownedKinds().find((k) => k.kind === kind) || null;
/** A service a plugin in use provides ("people"), or null (none: the core goes without). */
export const service = (name) => { for (const p of pluginList()) if (p.provides?.[name]) return p.provides[name]; return null; };
/** The plugin that provides a service, on or off (to say which one a file needs), or null. */
export const providerOf = (name) => [...plugins.values()].find((p) => p.provides?.[name]) || null;
/** Does a scene file use a plugin (has one of its fields)? */
export const usesPlugin = (json, p) => Object.keys(p.fields).some((k) => json?.[k] !== undefined);
