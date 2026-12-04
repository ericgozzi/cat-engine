// Plugins (roadmap phase 18; docs/plugins.md): the engine is a small core, and every feature that isn't the core is a
// plugin, each a package of its own (packages/<id>). This is the core's side: the registry, and what it asks of a plugin.
// The rules: the core never imports a plugin; a plugin imports nothing of the engine (the core hands it what it may
// use, the api below); plugins never know about each other. So the api is the only contract between them.
//
// A plugin (definePlugin({ … })):
//   id                 "fences": its name, once
//   needs              ["walking"]: the plugins it builds on (their ids; its package.json's catEngine.needs says the
//                      same). One whose need is off, or not there, is off too (pluginNeeds, pluginGraph)
//   fields             { fences: { check(value, json, helpers), items? } }: its part of a scene file. Each key is the
//                      plugin's alone (two plugins can't both have one); check reports problems with helpers.err / warn.
//                      items: the field is a list of things in the scene the editor can pick ({ kind: "fence", points:
//                      true (each has points: [[x, z, y?]…]), level: true (each on a floor), plan: true (picked in the
//                      Plan), layer: "outdoor", standOn: false, doors(item, i) → the names of its doors }): the editor
//                      moves, drags the points of, deletes, mirrors and copies them to another floor by that alone.
//                      at: true: placed instead (each has at: [x, z], where it is; turn: true: and turn, which way):
//                      the editor moves it (turns it) by that. snap(json, item) → [dx, dz] or null: where it's being
//                      moved (item: at it), a shift onto something (stairs onto the floor's edge). copy: false: a floor
//                      copied above or below doesn't take it.
//                      lift: true: a point's handle goes up and down too (its y). mirror(item): what else changes when
//                      it's mirrored (its points are, by the editor). world: true: a world file can have the field too,
//                      its items named, between the scenes (scene/worldfile.js: a scene of their own, the plugin's id)
//   build(root, json, api)  its part of the 3D: adds to root, → { doors?, tickDoors?(dt), tick?(t, dt), ready?(scene),
//                      api? } (all optional); called only when the file has one of its fields. ready(scene): once the
//                      scene is all built (loadScene's result: its find, places, restate…); api: what the page gets
//                      for this scene (scene.plugin(id), world.plugin(id): 🎄 setups' on / off)
//   paths(json)        its part of the walking network, called only when the file has one of its fields: → { nodes:
//                      { name: [x, z, y?] }, edges: [[a, b, meta?]], uses: { name: ["walk"…] } (who goes there; none:
//                      people), ends: [{ n, skip(name) }] (loose ends: the core joins each to the nearest point within
//                      1.2 m someone who goes there can use too, not one skip says is its own) }
//   wells(json, y)     where its things go up through a floor at height y: convex outlines [[x, z]…] the floors there
//                      leave open (🪜 the stairs'), called only when the file has one of its fields
//   check(json, helpers)  its look at the whole scene, when it's on (helpers: the fields' ones, and data: resolveScene's)
//   provides           { people: { buildCharacter, … } }: services the core asks for by name (service("people")) where
//                      it needs what the plugin does (the scene builder's people, the cast, world.character); none: the
//                      core goes without (people in a file stay there, not drawn)
//   setup             (its files get the engine's api before they load: plugin-api.js, a global the engine sets)
//   (to come, as plugins need them: upgrade steps, keyable numbers, its part of the world API. Its frontend, the
//   editor's slots: its package's editor/index.js, docs/plugins.md)
//
// The api a build gets (createBuildApi): THREE; kit: { box, mat, railingAlong, floorTexture, material(name, tint) } (core/kit.js;
// material: a scene's or the library's, by name, or null); floorY(level): a floor's
// height; groundAt(x, z): the ground's height there, or null (no ground); own(group, kind, i): says a group is that
// item (the editor picks it by that); place(item): a thing of the library built as a layout item is, into the root, not
// one of the layout's (→ its group; its lamps say lampIn: it).

// ── the floors, for plugins (plugin-api.js's floors area): scene/data.js hands them over as it loads ──
const FLOOR_FNS = ["levelsOf", "levelOf", "levelY", "floorHeight", "floorOutlines", "insidePolygon"];
let floorFns = null;
/** scene/data.js's floor functions (levelsOf, levelOf, levelY, floorHeight, floorOutlines, insidePolygon), given once. */
export function provideFloors(fns) { floorFns = fns; }
/** A scene's floors and what's on them, for plugins: each asked when it's used. */
export const floors = Object.freeze(Object.fromEntries(FLOOR_FNS.map((k) => [k, (...a) => {
  if (!floorFns) throw new Error("the engine's floors aren't there yet (scene/data.js loads them)");
  return floorFns[k](...a);
}])));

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
  if (p.needs !== undefined && !(Array.isArray(p.needs) && p.needs.every((n) => typeof n === "string" && n !== p.id))) throw new Error(`plugin ${p.id}: needs should be a list of other plugins' ids`);
  if (p.check !== undefined && typeof p.check !== "function") throw new Error(`plugin ${p.id}: check should be a function`);
  if (p.paths !== undefined && typeof p.paths !== "function") throw new Error(`plugin ${p.id}: paths should be a function`);
  if (p.wells !== undefined && typeof p.wells !== "function") throw new Error(`plugin ${p.id}: wells should be a function`);
  for (const [k, f] of Object.entries(p.fields || {})) if (f.items?.snap !== undefined && typeof f.items.snap !== "function") throw new Error(`plugin ${p.id}: field "${k}" items' snap should be a function`);
  for (const [k, f] of Object.entries(p.fields || {})) if (f.items?.mirror !== undefined && typeof f.items.mirror !== "function") throw new Error(`plugin ${p.id}: field "${k}" items' mirror should be a function`);
  return Object.freeze({ fields: {}, needs: [], ...p });
}
/** Registers a plugin (again: nothing). A field another plugin has: an error. (One known so far by registerLater: it, now.) */
export function registerPlugin(p) {
  if (plugins.get(p.id) === p) return p;
  if (plugins.has(p.id) && !plugins.get(p.id).later) throw new Error(`there's a plugin "${p.id}" already`);
  plugins.delete(p.id);
  for (const k of Object.keys(p.fields)) if (owners.has(k)) throw new Error(`plugin ${p.id}: the field "${k}" is ${owners.get(k).id}'s`);
  plugins.set(p.id, p);
  for (const k of Object.keys(p.fields)) owners.set(k, p);
  return p;
}
/** Which plugins a project uses (engine.config.json "plugins": their ids; null: all). One that's off stays known (its
 *  fields aren't "left over?") but isn't asked: its fields aren't built nor checked, its things aren't the editor's. */
export function setPluginsOn(ids) { on = Array.isArray(ids) ? new Set(ids) : null; }
/** Is a plugin in use: chosen (or all are), there, and what it needs too? */
export const isPluginOn = (id, seen = new Set()) => {
  if (seen.has(id)) return false;   // (needing itself, round a loop: never)
  seen.add(id);
  const p = plugins.get(id);
  return !!p && (!on || on.has(id)) && (p.needs || []).every((n) => isPluginOn(n, seen));
};
/** What a plugin needs, and every plugin that needs it (to switch them together). */
export const pluginNeeds = (id) => plugins.get(id)?.needs || [];
/** The plugins as a graph, top to bottom from the core: [{ id, label, needs, depth }] (depth 1: it needs only the core;
 *  one more than the deepest it needs). A loop or a need that isn't there: said in problems. */
export function pluginGraph() {
  const list = [...plugins.values()], depth = new Map(), problems = [];
  const deep = (p, path = []) => {
    if (depth.has(p.id)) return depth.get(p.id);
    if (path.includes(p.id)) { problems.push(`${[...path, p.id].join(" → ")}: a loop`); return 1; }
    let d = 1;
    for (const n of p.needs || []) { const q = plugins.get(n); if (!q) { problems.push(`${p.id} needs ${n}: there's no such plugin`); continue; } d = Math.max(d, deep(q, [...path, p.id]) + 1); }
    depth.set(p.id, d);
    return d;
  };
  const nodes = list.map((p) => ({ id: p.id, label: p.label || p.id, needs: [...(p.needs || [])], depth: deep(p) }));
  return { nodes, problems: [...new Set(problems)] };
}
/**
 * A plugin known now, loaded when it's needed (roadmap phase 18, step 3: a page without people never downloads the rig):
 * { id, label, provides: ["people"] (what it will provide), load: () => import(…) (its module: { default: plugin }) }.
 * Until it's loaded, its services are null; loadPlugin / needService / readyFor load it.
 */
export function registerLater({ id, label, needs = [], provides = [], load }) {
  if (plugins.has(id)) return plugins.get(id);
  const p = Object.freeze({ id, label, needs, fields: {}, provides: Object.fromEntries(provides.map((n) => [n, null])), later: true, load });
  plugins.set(id, p);
  return p;
}
const loading = new Map();
/** A plugin loaded (one registerLater knew; on in this project): → it, or null. */
export function loadPlugin(id) {
  const p = plugins.get(id);
  if (!p || !p.later) return Promise.resolve(p || null);
  if (!loading.has(id)) loading.set(id, p.load().then((m) => registerPlugin(definePlugin(m.default || m))));
  return loading.get(id);
}
/** Every plugin in use, loaded (the editor: it shows them all). */
export const loadPlugins = () => Promise.all([...plugins.values()].filter((p) => p.later && isPluginOn(p.id)).map((p) => loadPlugin(p.id)));
/** A service, its plugin loaded if it's one in use that isn't yet: → it, or null (none, or off). */
export async function needService(name) {
  if (service(name)) return service(name);
  const p = [...plugins.values()].find((x) => x.later && name in x.provides && isPluginOn(x.id));
  if (p) await loadPlugin(p.id);
  return service(name);
}
/** What a scene needs of the services: people (someone living there, the cast's routes or tracks, a cast to show). */
export function sceneNeeds(json, { cast = 0, people = false } = {}) {
  const tracks = (json?.timeline?.tracks || []).some((t) => /^(cast|local):/.test(t.target));
  return people || cast > 0 || json?.locals?.length || json?.steps?.length || json?.steps2?.length || tracks ? ["people"] : [];
}
/** A scene ready to build: the plugins it needs, loaded (before loadScene, createWorld, createPlayer). */
export async function readyFor(json, options) { for (const name of sceneNeeds(json, options)) await needService(name); }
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
/** The plugins in use whose things can be in a world file too (an items' world: true): [{ plugin, fields: [its file
 *  keys], field: the items' key }]. A world file's are a scene of their own, named after the plugin. */
export const worldPlugins = () => pluginList().flatMap((p) => Object.entries(p.fields).filter(([, f]) => f.items?.world).map(([field]) => ({ plugin: p, fields: Object.keys(p.fields), field })));
/** One of them by its kind ("fence"), or null. */
export const ownedKind = (kind) => ownedKinds().find((k) => k.kind === kind) || null;
/** A service a plugin in use provides ("people"), or null (none: the core goes without). */
export const service = (name) => { for (const p of pluginList()) if (p.provides?.[name]) return p.provides[name]; return null; };
/** The plugin that provides a service, on or off (to say which one a file needs), or null. */
export const providerOf = (name) => [...plugins.values()].find((p) => p.provides && name in p.provides) || null;
/** Does a scene file use a plugin (has one of its fields)? */
export const usesPlugin = (json, p) => Object.keys(p.fields).some((k) => json?.[k] !== undefined);
