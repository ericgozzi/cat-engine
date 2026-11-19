// What the engine knows about: the wardrobe (animals, tops, trousers, hats, extras), the animations, the asset
// library, its shared meshes and the materials things are made of, plus who the cast is. The engine's own modules
// read these lists; nothing in here
// is filled in until someone calls register(): engine/content/index.js registers the starter pack, a project adds
// its own on top (same id = replaces it, in its place; a new id goes at the end).
// No three.js here, so a page can list the wardrobe (a look editor) before the 3D has loaded.
// Guide: engine/README.md
import { channelsOf } from "./characters/skeleton.js";
import { badgeOf } from "./core/badge.js";

export const ANIMALS = [], TOPS = [], TROUSERS = [], HATS = [], EXTRAS = [];
export const TOP_COLORS = [], PANTS_COLORS = [], EXTRA_FURS = [];
export const MOVE_LIST = [], MOVES = {};
/** Skeletons (bones and the ways they turn, as data: engine/characters/skeleton.js); "body" is everyone's. CHANNELS:
 * the body's, by name ("shoulder.forward"…), what an animation moves. */
export const SKELETONS = {}, CHANNELS = {};
export const LIBRARY = [], LIBRARY_BY_ID = {};
export const MESH_LIST = [], MESHES = {};
/** Materials: what a part is made of (oak, linen, brass…), by id; a part's material: "@oak". engine/core/materials.js */
export const MATERIAL_LIST = [], MATERIALS = {};
/** Characters: someone with a name and a look ({ id, emoji, label, look }); a scene's local can be one: look "@grandma". */
export const CHARACTER_LIST = [], CHARACTERS = {};
/**
 * cast: { [kind]: { look, book } }: a character's default look ("cat" → the Cat's) and the colour of the book they
 * read. defaultLook: the look of anyone else (guests, locals) before it's filled in. reserved: animals that only the
 * cast are (the islands' locals are never one of those).
 */
export const CAST = {};
export const LOOKS = { defaultLook: null, reserved: [] };
/** root: where a "picture" part's src is read from (default: the folder engine/ is in; installed, or built into a
 *  project's lib/: the project's). */
export const SETTINGS = { root: new URL(/\/(node_modules|lib)\/[^/]+\/registry\.js$/.test(import.meta.url) ? "../../" : "../", import.meta.url) };

const own = { hats: [], extras: [] };   // the wardrobe's own hats / extras (the worn assets join them)
function merge(list, items = [], byId = null) {
  for (const it of items) {
    const i = list.findIndex((x) => x.id === it.id);
    if (i >= 0) list[i] = it; else list.push(it);
    if (byId) byId[it.id] = it;
  }
}
const addColors = (list, items = []) => { for (const c of items) if (!list.includes(c)) list.push(c); };

/**
 * Add content. Every part is optional:
 *   wardrobe: { animals, tops, trousers, hats, extras, topColors, pantsColors, extraFurs }  (items: one file each)
 *   skeletons: [skeleton, …]   moves: [animation, …]   assets: [asset, …]   meshes: [shared mesh, …]   materials: [material, …]
 *   characters: [{ id, emoji, label, look }, …]
 *   cast: { kind: { look, book } }   defaultLook: { … }   reserved: ["cat", …]   root: URL or path
 */
export function register({ wardrobe = {}, skeletons, moves, assets, meshes, materials, characters, cast, defaultLook, reserved, root } = {}) {
  merge(ANIMALS, wardrobe.animals);
  merge(TOPS, wardrobe.tops);
  merge(TROUSERS, wardrobe.trousers);
  merge(own.hats, wardrobe.hats);
  merge(own.extras, wardrobe.extras);
  addColors(TOP_COLORS, wardrobe.topColors);
  addColors(PANTS_COLORS, wardrobe.pantsColors);
  addColors(EXTRA_FURS, wardrobe.extraFurs);
  for (const sk of skeletons || []) SKELETONS[sk.id] = sk;
  merge(MOVE_LIST, moves, MOVES);
  merge(LIBRARY, assets, LIBRARY_BY_ID);
  merge(MESH_LIST, meshes, MESHES);
  merge(MATERIAL_LIST, materials, MATERIALS);
  merge(CHARACTER_LIST, characters, CHARACTERS);
  for (const [kind, c] of Object.entries(cast || {})) CAST[kind] = { ...CAST[kind], ...c };
  if (defaultLook) LOOKS.defaultLook = defaultLook;
  if (reserved) addColors(LOOKS.reserved, reserved);
  if (root) SETTINGS.root = new URL(root, globalThis.document?.baseURI ?? SETTINGS.root);
  sync();
}

// Things from the asset library that are worn (wear: "head" = a hat, else an extra) join the wardrobe; a name the
// wardrobe uses wins. And the "local" asset (someone standing about) can do every animation.
const worn = (where) => LIBRARY.filter((a) => (where === "head" ? a.wear === "head" : a.wear && a.wear !== "head")).map((a) => ({
  id: a.id, badge: badgeOf(a), label: a.label, library: true,
  build({ g, c, L }, kit) { kit.parts(g || kit.wearGroup(c, a.wear), a, kit.lookColors(L)); },
}));
const unique = (list) => list.filter((x, i) => list.findIndex((y) => y.id === x.id) === i);
function sync() {
  for (const k of Object.keys(CHANNELS)) delete CHANNELS[k];
  Object.assign(CHANNELS, channelsOf(SKELETONS.body));
  HATS.splice(0, HATS.length, ...unique([...own.hats, ...worn("head")]));
  EXTRAS.splice(0, EXTRAS.length, ...unique([...own.extras, ...worn("other")]));
  const acts = LIBRARY_BY_ID.local?.params?.act?.options;
  if (acts) for (const m of MOVE_LIST) if (!acts.includes(m.id)) acts.push(m.id);
}
