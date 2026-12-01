// The editor's link to the dev server (engine/workshops/api.mjs, inside Vite): the project's settings, its scene
// files, saving, and the live link (a file saved elsewhere, or a mistake in it).

const json = async (r) => {
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `${r.status} ${r.statusText}`);
  return d;
};
export const getConfig = () => fetch("/__config").then(json);
/** [{ file, id, badge, label }] */
export const getScenes = () => fetch("/__scenes").then(json);
/** The world files (engine/scene/worldfile.js): [{ file, id, badge, label }] */
export const getWorlds = () => fetch("/__worlds", { cache: "no-store" }).then(json);
/** [{ id, file, data }] the asset library's files (data: a .json the editor can change; else code). */
export const getAssets = () => fetch("/__assets", { cache: "no-store" }).then(json);
/** A new content file (and its line in its folder's index.js) → { file }. kind: "asset" | "mesh" (a shared mesh) | "material" | "move" | "character" | "script". */
export const newItem = (kind, id, badge, label) => fetch("/__new", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, id, badge, label }) }).then(json);
export const newAsset = (id, badge, label) => newItem("asset", id, badge, label);
/** An animation's file deleted (and its lines in index.js): deleteItem("move", "cheer"). */
export const deleteItem = (kind, id) => fetch("/__delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, id }) }).then(json);
/** A scene's file deleted (yours; an island: its line in index.js too). */
export const deleteScene = (file) => fetch("/__delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "scene", file }) }).then(json);
/** A web page that plays the scene, in exports/<id>/ → { dir, page }. */
export const exportScene = (file) => fetch("/__export", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ file }) }).then(json);
/** [{ id, file, layer }] the animations' files (the starter pack's and yours). */
export const getMoves = () => fetch("/__moves", { cache: "no-store" }).then(json);
/** [{ id, file }] the materials' files. */
export const getMaterials = () => fetch("/__materials", { cache: "no-store" }).then(json);
/** [{ id, file }] the characters' files (the project's: engine.config.json content.characters). */
export const getCharacters = () => fetch("/__characters", { cache: "no-store" }).then(json);
/** [{ id, file, layer, badge, label, code }] the scripts (scripts/): a graph (.json), or code (.js: code true). */
export const getScripts = () => fetch("/__scripts", { cache: "no-store" }).then(json);
/** A script as code: scripts/<id>.js → { file }. */
export const saveScriptCode = (id, code) => fetch("/__script-code", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, code }) }).then(json);
/** A file's text, as it is on disk now (a script written as code). */
export const readText = (file) => fetch(`/__file?path=${encodeURIComponent(file)}`, { cache: "no-store" }).then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText); return r.text(); });
/** A scene file, as it is on disk now. */
export const readFile = (file) => fetch(`/__file?path=${encodeURIComponent(file)}`, { cache: "no-store" }).then(json);
/** Change top-level settings of a data file: { key: value | null (taken out) } → { file }: where it was saved (the starter
 *  pack's, in a project: your copy). */
export const save = (file, props) => fetch("/__set", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ file, props }) }).then(json);

/** :play: A scene's rehearsals (scripts for its world, in <scene>.play/) → { dir, plays: [{ name, file, code }] }. */
export const getPlays = (scene) => fetch(`/__plays?scene=${encodeURIComponent(scene)}`, { cache: "no-store" }).then(json);
/** A rehearsal saved (code: null takes it out) → { name, file }: its name as a file's (lower case, dashes). */
export const savePlay = (scene, name, code) => fetch("/__play", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ scene, name, code }) }).then(json);

/** Listen to the server: onChange({ file, error }) after a file was saved (checked), onHello() when it (re)starts. */
export function listen({ onChange, onHello, onDown }) {
  const es = new EventSource("/__events");
  es.addEventListener("hello", (e) => onHello?.(JSON.parse(e.data)));
  es.addEventListener("change", (e) => onChange?.(JSON.parse(e.data)));
  es.onerror = () => onDown?.();
  return () => es.close();
}
export const getHdris = () => fetch("/__hdri", { cache: "no-store" }).then(json);
/** The project's own looks to start from (content/looks/*.json): [{ id, file, label, icon, look, lighting }]. */
export const getLooks = () => fetch("/__looks", { cache: "no-store" }).then(json);
/** A look saved as one of the project's (content/looks/<id>.json: { label, icon, look, lighting }) → { id, file }. */
export const saveLook = (id, data) => fetch("/__look", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, data }) }).then(json);
/** The project's pictures for materials (content/textures/): [{ id, file }]. */
export const getTextures = () => fetch("/__textures", { cache: "no-store" }).then(json);
/** The project's glTF characters (content/models/): [{ id, file }] */
export const getModels = () => fetch("/__models", { cache: "no-store" }).then(json);
