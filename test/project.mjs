// The project the tests check (the folder npm test runs in): its engine.config.json, as the dev server reads it
// (engine/workshops/api.mjs), with its setup registered, so its own content and scenes are checked too.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { engineDir } from "../workshops/three.mjs";

export const ROOT = process.env.ENGINE_PROJECT || process.cwd();
const ENGINE = relative(ROOT, engineDir(ROOT)).split("\\").join("/") || ".";
let c = {};
try { c = JSON.parse(readFileSync(join(ROOT, "engine.config.json"), "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
const content = { wardrobe: `${ENGINE}/content/wardrobe`, moves: `${ENGINE}/content/moves`, assets: `${ENGINE}/content/assets`,
  meshes: `${ENGINE}/content/assets/meshes`, materials: `${ENGINE}/content/materials`, skeletons: `${ENGINE}/content/skeletons`,
  islands: `${ENGINE}/content/islands`, ...c.content };
export const CONFIG = { engine: ENGINE, setup: c.setup || null, content, scenes: c.scenes || [content.islands, "scenes"] };

export const E = { ...(await import("../index.js")), ...(await import("../characters.js")) };   // (the Characters plugin's functions: their own entry)
if (CONFIG.setup) await import(pathToFileURL(join(ROOT, CONFIG.setup)).href);
export const R = await import("../registry.js");

const jsonIn = (dir) => (existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir)).filter((f) => f.endsWith(".json")).sort().map((f) => `${dir}/${f}`) : []);
export const readJson = (file) => JSON.parse(readFileSync(join(ROOT, file), "utf8"));
/** Every scene file: [{ file, json }] (a .json with a format in a scene folder, or the engine's own islands). */
export const sceneFiles = () => [...new Set([...CONFIG.scenes, `${ENGINE}/content/islands`].flatMap(jsonIn))].map((file) => ({ file, json: readJson(file) })).filter((s) => s.json?.kind !== "world").filter((s) => s.json?.format);
/** A content folder's .json files, and the ones its index.js imports. */
export function listed(kind) {
  const dir = CONFIG.content[kind];
  const index = existsSync(join(ROOT, dir, "index.js")) ? readFileSync(join(ROOT, dir, "index.js"), "utf8") : "";
  return { dir, files: jsonIn(dir), imported: new Set([...index.matchAll(/from "\.\/([^"]+\.json)"/g)].map((m) => `${dir}/${m[1]}`)) };
}
