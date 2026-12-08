// The workshops' side of a dev server: the project's settings (engine.config.json), the live link to the pages
// (/__events: Server-Sent Events after a watched file is saved, once it's checked), and what the workshops and the
// editor read and save with (/__scenes, /__assets, /__materials, /__characters, /__file, /__set, /__new, /__delete, /__json, /__export, /__plays, /__play). Used by engine/server.mjs (the workshops)
// and by the editor's Vite plugin (engine/editor/vite.config.js). Only on your computer.
import { readFile, writeFile, unlink, cp, rm, mkdir, readdir } from "node:fs/promises";
import { watch, existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { execFile } from "node:child_process";
import { basename, isAbsolute, join, normalize, relative, sep } from "node:path";
import { setJson, writeJson } from "./jsonfile.mjs";
import { validateScene } from "../scene/data.js";
import { lookProblems } from "../scene/look.js";
import { badgeOf, badgeFrom, badgeText } from "../core/badge.js";
import { isWorld, validateWorld } from "../scene/worldfile.js";
import { validateScript, scriptsIndexText } from "../scene/script.js";
import { engineDir, NAME } from "./three.mjs";

// the project (the folder you run this in, or ENGINE_PROJECT) and where the engine is in it
export const ROOT = normalize((process.env.ENGINE_PROJECT || process.cwd()) + sep);
const ENGINE = relative(ROOT, engineDir(ROOT)).split(sep).join("/") || ".";
// the engine on its own (cat run engine): it's the project, and its starter pack is what you change
const SOLO = ENGINE === ".";
const inEngine = (p) => (SOLO ? p : `${ENGINE}/${p}`);
/** The starter pack's folders, in the engine: read-only in a project (a thing of it you change is copied into yours). */
const STARTER = { wardrobe: inEngine("content/wardrobe"), moves: inEngine("content/moves"), assets: inEngine("content/assets"),
  meshes: inEngine("content/assets/meshes"), materials: inEngine("content/materials"), islands: inEngine("content/islands"),
  scripts: inEngine("content/scripts") };
/** A project's own folders, unless engine.config.json says otherwise (no wardrobe: it's code, the starter pack's only). */
const OWN = { moves: "content/moves", assets: "content/assets", meshes: "content/assets/meshes", materials: "content/materials",
  characters: "content/characters", islands: "scenes/islands", scripts: "scripts" };
/** Where the project's own content is registered (written by the server, below). */
const PROJECT_INDEX = "content/index.js";
// nothing of a project's is saved in the engine or in node_modules (npm install would put it back as it was)
const inPackage = (d) => !SOLO && (d === ENGINE || d.startsWith(`${ENGINE}/`) || d.startsWith("node_modules/") || d.includes("/node_modules/"));
/**
 * engine.config.json (every setting optional): { setup: a module that registers more of the project's own (loaded with the engine),
 *   content: { moves, assets, meshes, materials, characters, islands, scripts }: the project's folders, if not the usual ones (OWN),
 *   workshops: [{ emoji, label, page, edits: [folders] }]: the project's own workshops (in the menu; they can edit those),
 *   watch: [folders]: saving there rebuilds the workshops (default: the engine; the content folders always),
 *   cast: [{ id, badge, label, look? }]: the two people the island workshop puts on an island,
 *   scenes: [folders]: where scene files are, subfolders too (checked on every save; default: scenes/),
 *   plugins: [ids]: the plugins the project uses (docs/plugins.md; none said: all of them) }
 */
export const CONFIG = (() => {
  let c = {};
  try { c = JSON.parse(readFileSync(join(ROOT, "engine.config.json"), "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const own = Object.fromEntries(Object.entries(c.content || {}).filter(([k, d]) => {
    if (!inPackage(d)) return true;
    console.log(`  ⚠ engine.config.json: content.${k} is ${d}, the starter pack's (read-only): yours are in ${OWN[k] || "the starter pack only"}`);
    return false;
  }));
  const content = SOLO ? { ...STARTER, ...own } : { ...OWN, wardrobe: STARTER.wardrobe, ...own };
  const workshops = c.workshops || [];
  const edits = [...Object.values(content), ...(c.scenes || (SOLO ? [] : ["scenes"])), ...workshops.flatMap((w) => w.edits || [])].filter((d) => !inPackage(d));   // (a project's scenes/ too: `cat-engine new` puts its first scene there)
  const watch = [...new Set([...(c.watch || [ENGINE]), ...edits, ...(SOLO ? [] : ["content", "scenes"])])];
  // the island workshop's two people (an island's steps and steps2): who they are, and their look if their kind has none
  const cast = c.cast || [{ id: "one", badge: { icon: "circle" }, label: "The first one" }, { id: "two", badge: { icon: "heart" }, label: "The second one", look: { animal: "fox", topColor: "#D2453A" } }];
  const scenes = c.scenes || [...new Set([content.islands, ...(SOLO ? [] : ["scenes"])])];
  return { engine: ENGINE, solo: SOLO, name: basename(ROOT), setup: c.setup || null, project: SOLO ? null : PROJECT_INDEX,
    content, starter: SOLO ? null : STARTER, workshops, edits, watch, cast, scenes, plugins: Array.isArray(c.plugins) ? c.plugins : null };
})();
// pages (a save there reloads the page): the engine's workshops and the project's own
const PAGES = [inEngine("workshops/"), ...CONFIG.workshops.map((w) => w.page)];

// ── the project's own content: a folder per kind, each with an index.js (its list), all registered by content/index.js ──
// kind → [its list's name, what they are, the list by id (if the folder has one)]
const LISTS = { assets: ["LIBRARY", "assets"], meshes: ["MESH_LIST", "shared meshes"], materials: ["MATERIAL_LIST", "materials"],
  moves: ["MOVE_LIST", "animations"], characters: ["CHARACTER_LIST", "characters", "CHARACTERS"], islands: ["ISLAND_LIST", "islands", "ISLANDS"] };
const REGISTERED = ["assets", "meshes", "materials", "moves", "characters"];   // (islands aren't registered: a page opens one)
/** content/index.js, as it should be now: the starter pack, then the project's own folders that have an index.js. */
function writeProjectIndex() {
  if (SOLO) return;
  const from = (d) => { const r = relative(join(ROOT, "content"), join(ROOT, d)).split(sep).join("/"); return r.startsWith(".") ? r : `./${r}`; };
  const have = REGISTERED.filter((k) => CONFIG.content[k] && !inPackage(CONFIG.content[k]) && existsSync(join(ROOT, CONFIG.content[k], "index.js")));
  const text = [
    "// Your project's own content, on top of the starter pack (the same id is yours instead). The engine's server writes",
    "// this file again when a folder of it appears: the editor and the workshops load it, and so do your pages",
    '// (import "./content/index.js" before open()).',
    `import "${NAME}/content/index.js";`,
    `import { register } from "${NAME}/registry.js";`,
    ...have.map((k) => `import { ${LISTS[k][0]} as ${k} } from "${from(CONFIG.content[k])}/index.js";`),
    "",
    `register({ ${have.join(", ")} });`,
    "",
  ].join("\n");
  const file = join(ROOT, PROJECT_INDEX);
  let now = null;
  try { now = readFileSync(file, "utf8"); } catch { /* not there yet */ }
  if (now === text) return;
  mkdirSync(join(ROOT, "content"), { recursive: true });
  writeFileSync(file, text);
}
writeProjectIndex();
/** The project's scripts/index.js (SCRIPTS by name, for its pages), as the folder is now: written when it changes. */
function writeScriptsIndex() {
  const dir = CONFIG.content.scripts;
  if (SOLO || !dir || inPackage(dir) || !existsSync(join(ROOT, dir))) return;   // (the engine on its own: its pages play their scripts by file)
  const text = scriptsIndexText(readdirSync(join(ROOT, dir))), file = join(ROOT, dir, "index.js");
  let now = null;
  try { now = readFileSync(file, "utf8"); } catch { /* not there yet */ }
  if (now !== text) { writeFileSync(file, text); console.log(`📜 ${dir}/index.js`); }
}
writeScriptsIndex();
/** A kind's folder in the project, with its index.js (an empty list), registered in content/index.js. */
async function ensureFolder(kind) {
  const dir = CONFIG.content[kind], index = join(ROOT, dir, "index.js");
  if (existsSync(index) || !LISTS[kind]) return;
  const [list, what, byId] = LISTS[kind];
  await mkdir(join(ROOT, dir), { recursive: true });
  await writeFile(index, [
    `// Your ${what}, one file each, on top of the starter pack's (the same id is yours instead). The editor and the`,
    REGISTERED.includes(kind) ? `// workshops keep this list; ${PROJECT_INDEX} registers it.` : "// workshops keep this list (the island workshop shows them from it).",
    "",
    `export const ${list} = [`,
    "];",
    ...(byId ? [`export const ${byId} = Object.fromEntries(${list}.map((x) => [x.id, x]));`] : []),
    "",
  ].join("\n"));
  writeProjectIndex();
  watchDir(dir);
}
// a starter pack's file, or yours of it that isn't there yet → yours, copied the first time it changes (and listed in
// its folder's index.js); the starter pack's stays as it was. → the file to save in (rel itself if it's yours already)
const ADOPT = ["meshes", "assets", "materials", "moves", "islands"];   // (meshes first: they're in assets/)
const KIND_OF = { meshes: "mesh", assets: "asset", materials: "material", moves: "move", islands: "island" };
async function own(rel) {
  if (SOLO) return rel;
  for (const k of ADOPT) {
    const S = STARTER[k], P = CONFIG.content[k];
    const name = rel.startsWith(`${S}/`) ? rel.slice(S.length + 1) : rel.startsWith(`${P}/`) && !existsSync(join(ROOT, rel)) ? rel.slice(P.length + 1) : null;
    if (!name || name.includes("/") || name === "index.js" || !existsSync(join(ROOT, S, name))) continue;
    if (!name.endsWith(".json")) throw Object.assign(new Error(`${name} is the starter pack's, written as code: change it in the engine (cat run engine)`), { status: 403 });
    const to = `${P}/${name}`;
    if (!existsSync(join(ROOT, to))) {
      await ensureFolder(k);
      await cp(join(ROOT, S, name), join(ROOT, to));
      await addToIndex(KINDS[KIND_OF[k]], name.replace(/\.json$/, ""), "json");
      console.log(`⧉ ${S}/${name} → ${to} (yours now; the starter pack's stays as it was)`);
    }
    return to;
  }
  return rel;
}
/**
 * A starter pack's data file, by its path from the project: its folder (a key of STARTER), or null. The path may climb
 * out of the project (../…) when the engine isn't in it (the desktop app's, in its install folder): what counts is
 * that it ends up inside one of the starter pack's folders, nowhere else.
 */
function starterOf(rel) {
  if (SOLO || typeof rel !== "string" || !rel.endsWith(".json")) return null;
  const file = normalize(join(ROOT, rel));
  return Object.keys(STARTER).find((k) => { const dir = normalize(join(ROOT, STARTER[k])); return file.startsWith(dir + sep) && !relative(dir, file).includes(".."); }) || null;
}
const STARTER_ONLY = "That's the starter pack's, read-only in a project: change it in the engine (cat run engine)";

const clients = new Set();
const send = (event, data) => { for (const res of clients) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };

/**
 * Answer one of the workshops' requests (/__events, /__config, /__scenes, /__file, /__set, /__new, /__json).
 * → true if it was one (answered), false if not (the caller serves it).
 */
export async function handle(req, res) {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path === "/__events") {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
    res.write(`event: hello\ndata: ${JSON.stringify({ root: ROOT })}\n\n`);
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return true;
  }
  if (path === "/__config") { answer(res, 200, CONFIG); return true; }
  if (path === "/__plugins" && req.method === "POST") { await setPlugins(req, res); return true; }
  if (path === "/__scenes") { answer(res, 200, await sceneList()); return true; }
  if (path === "/__worlds") { answer(res, 200, await sceneList({ worlds: true })); return true; }
  if (path === "/__assets") { answer(res, 200, assetFiles()); return true; }
  if (path === "/__moves") { answer(res, 200, filesOf("moves")); return true; }
  if (path === "/__characters") { answer(res, 200, characterFiles()); return true; }
  if (path === "/__materials") { answer(res, 200, materialFiles()); return true; }
  if (path === "/__scripts") { answer(res, 200, await scriptFiles()); return true; }
  if (path === "/__hdri") { answer(res, 200, hdriFiles()); return true; }
  if (path === "/__textures") { answer(res, 200, textureFiles()); return true; }
  if (path === "/__models") { answer(res, 200, modelFiles()); return true; }
  if (path === "/__looks") { answer(res, 200, lookFiles()); return true; }
  if (path === "/__look" && req.method === "POST") { await saveLook(req, res); return true; }
  if (path === "/__script-code" && req.method === "POST") { await saveScriptCode(req, res); return true; }
  if (path === "/__file") { await readProjectFile(req, res); return true; }
  if (path === "/__set" && req.method === "POST") { await setProps(req, res); return true; }
  if (path === "/__new" && req.method === "POST") { await newItem(req, res); return true; }
  if (path === "/__delete" && req.method === "POST") { await deleteItem(req, res); return true; }
  if (path === "/__export" && req.method === "POST") { await exportScene(req, res); return true; }
  if (path === "/__json" && req.method === "POST") { await toJson(req, res); return true; }
  if (path === "/__plays") { await listPlays(req, res); return true; }
  if (path === "/__play" && req.method === "POST") { await savePlay(req, res); return true; }
  return false;
}

// GET /__scenes: every scene file (engine.config.json "scenes", their subfolders too; in a project, the starter pack's
// islands as well, unless you have your own of one) → [{ file, id, badge, label, layer: "yours" | "starter" }]
// GET /__worlds: the world files among them (engine/scene/worldfile.js), which aren't scenes.
async function sceneList({ worlds = false } = {}) {
  const out = new Map();
  async function walk(dir, layer, deep) {
    let entries = [];
    try { entries = readdirSync(join(ROOT, dir), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)); } catch { return; }
    for (const e of entries) {
      const file = `${dir}/${e.name}`;
      if (e.isDirectory()) { if (deep && !/^\.|^node_modules$|^exports$/.test(e.name)) await walk(file, layer, deep); continue; }
      if (!e.name.endsWith(".json") || out.has(file)) continue;
      if (!SOLO && layer === "starter" && existsSync(join(ROOT, CONFIG.content.islands, e.name))) continue;   // (yours of it instead)
      try {
        const j = JSON.parse(await readFile(join(ROOT, file), "utf8"));
        if (j && j.format && isWorld(j) === worlds) out.set(file, { file, id: j.id, badge: badgeOf(j), label: j.label || j.id, layer });
      } catch { /* not readable: the watcher says so */ }
    }
  }
  for (const dir of CONFIG.scenes) await walk(dir, SOLO ? "starter" : "yours", true);
  if (!SOLO) await walk(STARTER.islands, "starter", false);
  return [...out.values()];
}
// GET /__file?path=scenes/house.json: a scene or content file, fresh (the editor reads scenes with it)
async function readProjectFile(req, res) {
  const rel = new URL(req.url, "http://x").searchParams.get("path") || "";
  const file = normalize(join(ROOT, rel));
  // (only scenes and content, the starter pack's too, wherever the engine is: never the project's other files)
  const ours = file.startsWith(ROOT) && !rel.includes("..") && (isScene(rel) || editable(rel));
  if (!ours && !starterOf(rel)) return answer(res, 403, { error: "not a scene or content file" });
  try { const body = await readFile(file); res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); res.end(body); }
  catch { answer(res, 404, { error: "no such file" }); }
}

// :play: A scene's rehearsals (the editor's Play): scripts that tell its world what to do (`world` is the scene), one file
// each in <scene>.play/ next to the scene (house.json → house.play/coming-home.js). A starter pack's island, in a
// project: in your islands folder (nothing of yours goes in the engine).
function playDir(scene) {
  if (!/^[\w./-]+\.json$/.test(scene) || scene.includes("..") || !isScene(scene)) return null;
  const dir = scene.split("/").slice(0, -1).join("/");
  return `${inPackage(dir) ? CONFIG.content.islands : dir}/${basename(scene, ".json")}.play`;
}
const playName = (s) => String(s || "").trim().toLowerCase().replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
// GET /__plays?scene=scenes/house.json → { dir, plays: [{ name, file, code }] }
async function listPlays(req, res) {
  const dir = playDir(new URL(req.url, "http://x").searchParams.get("scene") || "");
  if (!dir) return answer(res, 403, { error: "not a scene file" });
  let names = [];
  try { names = (await readdir(join(ROOT, dir))).filter((f) => f.endsWith(".js")).sort(); } catch { /* none yet */ }
  const plays = await Promise.all(names.map(async (f) => ({ name: f.slice(0, -3), file: `${dir}/${f}`, code: await readFile(join(ROOT, dir, f), "utf8") })));
  answer(res, 200, { dir, plays });
}
// POST /__play { scene, name, code } → { name, file }: saved (code: null → taken out)
async function savePlay(req, res) {
  let b;
  try { b = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "not JSON" }); }
  const dir = playDir(b.scene || ""), name = playName(b.name);
  if (!dir) return answer(res, 403, { error: "not a scene file" });
  if (!name) return answer(res, 400, { error: "a rehearsal needs a name" });
  if (b.code !== null && (typeof b.code !== "string" || b.code.length > 200_000)) return answer(res, 400, { error: "no code, or too much" });
  const file = `${dir}/${name}.js`;
  try {
    if (b.code === null) await unlink(join(ROOT, file)).catch((e) => { if (e.code !== "ENOENT") throw e; });
    else {
      await mkdir(join(ROOT, dir), { recursive: true });
      await writeFile(join(ROOT, file), b.code.replace(/\r\n/g, "\n").trimEnd() + "\n");
    }
    console.log(`${b.code === null ? "✕" : "▶"} ${file}`);
    answer(res, 200, { name, file });
  } catch (e) { answer(res, 500, { error: e.message }); }
}

// POST /__set { file: "scenes/house.json", props: { layout: [ … ] } }
// What the workshops' "edit in 3D" saves: it rewrites those top-level settings of an item file (the `  name: value,`
// lines right inside `export default {`; a value spread over lines, like a layout, is replaced whole). A number at 0
// is taken out (except move); a missing setting goes in after `move:`, else after the `id:` line. The file watcher
// then rebuilds the page as after any save. Only files in the content folders (engine.config.json: content, and
// the project's workshops' edits).
const num = (v) => String(Math.round(v * 1000) / 1000).replace(/^-0$/, "0");
const key = (k) => (/^[A-Za-z_]\w*$/.test(k) ? k : JSON.stringify(k));
// a value as JavaScript: plain data only (numbers, text, true/false, lists, { … })
function literal(v, depth = 0) {
  if (depth > 5) throw new Error("too deep");
  if (typeof v === "number") { if (!Number.isFinite(v)) throw new Error("not a number"); return num(v); }
  if (typeof v === "string") { if (v.length > 300) throw new Error("text too long"); return JSON.stringify(v); }
  if (typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return `[${v.map((x) => literal(x, depth + 1)).join(", ")}]`;
  if (v && typeof v === "object" && !Object.keys(v).length) return "{}";
  if (v && typeof v === "object") return `{ ${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${key(k)}: ${literal(x, depth + 1)}`).join(", ")} }`;
  throw new Error("unsupported value");
}
// a list of { … } gets one item per line (layouts read better that way)
function block(k, v) {
  if (Array.isArray(v) && v.length && v.every((x) => x && typeof x === "object" && !Array.isArray(x))) {
    return [`  ${k}: [`, ...v.map((x) => `    ${literal(x)},`), "  ],"];
  }
  // and { name: { … }, … } one per line too (an asset's colour settings; a big one, like a mesh, spread over lines)
  const vals = v && typeof v === "object" && !Array.isArray(v) ? Object.values(v) : [];
  if (vals.length && vals.every((x) => x && typeof x === "object" && !Array.isArray(x))) {
    return [`  ${k}: {`, ...Object.entries(v).flatMap(([n, x]) => wrapped(`${key(n)}: `, x, "    ")), "  },"];
  }
  return wrapped(`${k}: `, v, "  ");
}
// `name: value,` on one line, or (a long one: a mesh's points and faces) spread over lines, as many items per line as fit
const WIDTH = 120;
function wrapped(head, v, ind, depth = 0) {
  const one = `${ind}${head}${literal(v, depth)},`;
  if (one.length <= 400 || !v || typeof v !== "object") return [one];
  const inner = ind + "  ";
  if (!Array.isArray(v)) {
    return [`${ind}${head}{`, ...Object.entries(v).filter(([, x]) => x !== undefined).flatMap(([n, x]) => wrapped(`${key(n)}: `, x, inner, depth + 1)), `${ind}},`];
  }
  const lines = [`${ind}${head}[`];
  if (head === "verts: " && v.every((x) => typeof x === "number")) {   // a mesh's points: x, y, z, four to a line
    for (let i = 0; i < v.length; i += 12) lines.push(inner + [0, 3, 6, 9].filter((k) => i + k < v.length).map((k) => v.slice(i + k, i + k + 3).map((x) => literal(x)).join(", ") + ",").join("   "));
    return [...lines, `${ind}],`];
  }
  let line = "";
  for (const x of v) {
    const t = `${literal(x, depth + 1)},`;
    if (line && inner.length + line.length + 1 + t.length > WIDTH) { lines.push(inner + line); line = ""; }
    line += (line ? " " : "") + t;
  }
  if (line) lines.push(inner + line);
  return [...lines, `${ind}],`];
}
const readBody = (req) => new Promise((ok, no) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => ok(b)); req.on("error", no); });
const answer = (res, code, data) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(data)); };
// a file the workshops may change: a .js / .json file in one of the content folders (never in the engine or in
// node_modules, in a project: those are the starter pack's)
const editable = (rel) => /^[\w./-]+\.(js|json)$/.test(rel) && !rel.includes("..") && !inPackage(rel) && CONFIG.edits.some((d) => rel.startsWith(`${d}/`));

// POST /__plugins { plugins: [ids] | null }: the plugins the project uses, in its engine.config.json (null: all of them,
// the setting taken out). The engine on its own (no project) has no engine.config.json of its own to write: all of them.
async function setPlugins(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "bad request" }); }
  const list = body?.plugins;
  if (list !== null && !(Array.isArray(list) && list.every((x) => typeof x === "string" && /^[a-z][a-z0-9-]*$/.test(x)))) return answer(res, 400, { error: "plugins: a list of ids, or null" });
  if (SOLO) return answer(res, 400, { error: "The engine on its own uses all its plugins: open a project to choose" });
  const file = join(ROOT, "engine.config.json");
  let c = {};
  try { c = JSON.parse(await readFile(file, "utf8")); } catch (e) { if (e.code !== "ENOENT") return answer(res, 400, { error: `engine.config.json: ${e.message}` }); }
  if (list === null) delete c.plugins; else c.plugins = [...new Set(list)];
  await writeFile(file, `${JSON.stringify(c, null, 2)}\n`);
  CONFIG.plugins = list === null ? null : c.plugins;
  console.log(`✎ engine.config.json: plugins ${list === null ? "(all)" : JSON.stringify(c.plugins)}`);
  answer(res, 200, { ok: true, plugins: CONFIG.plugins });
}

async function setProps(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "bad request" }); }
  // header: a new first comment line; atEnd: new settings go last (not after the id line)
  const { file: asked, props, header, atEnd } = body || {};
  if (typeof asked !== "string" || (asked.includes("..") && !starterOf(asked)) || !props || typeof props !== "object") return answer(res, 400, { error: "bad file or props" });
  // (a starter pack's thing: yours from now on, a copy in the project; what's saved and where says so: file)
  let rel;
  try { rel = await own(asked); } catch (e) { return answer(res, e.status || 400, { error: e.message }); }
  if (!editable(rel)) return answer(res, inPackage(rel) ? 403 : 400, { error: inPackage(rel) ? STARTER_ONLY : "bad file or props" });
  const file = normalize(join(ROOT, rel));
  if (rel.endsWith(".json")) {   // a data file (engine/workshops/jsonfile.mjs): those settings changed, null = taken out
    try { await setJson(file, props); } catch (e) { return answer(res, e.code === "ENOENT" ? 404 : 400, { error: e.code === "ENOENT" ? "no such file" : e.message }); }
    console.log(`✎ ${rel}: ${Object.keys(props).join(", ")}`);
    return answer(res, 200, { ok: true, file: rel });
  }
  let text;
  try { text = await readFile(file, "utf8"); } catch { return answer(res, 404, { error: "no such file" }); }
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith("export default {"));
  if (start < 0) return answer(res, 400, { error: "not an item file" });
  const top = (i) => i > start && /^  \w+[:(]/.test(lines[i]);   // (a setting, or a method: build(…) {)
  const extent = (i) => { // a setting's lines: one, or up to its closing "  ]," / "  },"
    if (!/[[{]\s*(\/\/.*)?$/.test(lines[i])) return 1;
    let j = i + 1;
    while (j < lines.length && !/^  [\]}],?\s*$/.test(lines[j])) j++;
    return j - i + 1;
  };
  try {
    for (const [k, value] of Object.entries(props)) {
      if (!/^\w+$/.test(k)) throw new Error(`bad name ${k}`);
      // emoji and label share the id: line
      const idLine = lines.findIndex((l, i) => top(i) && l.startsWith("  id:"));
      const inline = idLine >= 0 && typeof value === "string" && k !== "id" ? lines[idLine].match(new RegExp(String.raw`\b${k}: "(?:[^"\\]|\\.)*"`)) : null;
      if (inline) {
        lines[idLine] = lines[idLine].replace(inline[0], () => `${k}: ${literal(value)}`);
        continue;
      }
      const at = lines.findIndex((l, i) => top(i) && (l.startsWith(`  ${k}:`) || (value === null && l.startsWith(`  ${k}(`))));
      const zero = k !== "move" && typeof value === "number" && Math.abs(value) < 1e-6;
      const remove = zero || value === null;
      if (at >= 0) {
        const n = extent(at);
        if (remove) {   // (and the comment lines right above it)
          let from = at;
          while (from - 1 > start && /^  \/\//.test(lines[from - 1])) from--;
          lines.splice(from, n + at - from);
          continue;
        }
        const comment = n === 1 && typeof value === "number" || Array.isArray(value) && n === 1 ? lines[at].match(/,\s*(\/\/.*)$/)?.[1] : null;
        const out = block(k, value);
        if (comment && out.length === 1) out[0] += ` ${comment}`;
        lines.splice(at, n, ...out);
      } else if (!remove && atEnd) {
        const end = lines.findIndex((l, i) => i > start && l.startsWith("};"));
        if (end < 0) throw new Error("can't find the end of the item");
        lines.splice(end, 0, ...block(k, value));
      } else if (!remove) {
        const after = [lines.findIndex((l, i) => top(i) && l.startsWith("  move:")), lines.findIndex((l, i) => top(i) && l.startsWith("  id:"))].find((i) => i >= 0);
        if (after === undefined) throw new Error("can't find where to put it");
        lines.splice(after + extent(after), 0, ...block(k, value));
      }
    }
  } catch (e) { return answer(res, 400, { error: e.message }); }
  if (typeof header === "string" && lines[0].startsWith("//")) lines[0] = `// ${header.replace(/[\r\n]/g, " ").slice(0, 200)}`;
  await writeFile(file, lines.join(eol));
  console.log(`✎ ${rel}: ${Object.keys(props).join(", ")}`);
  answer(res, 200, { ok: true, file: rel });
}

// POST /__new { kind, id: "picnic", badge: { emoji: ":shopping-basket:" }, label: "Picnic" } (or { icon: "tent" }; none: its kind's icon): a new file from a workshop, added to its folder's
// index.js (an import + a line in its list). It shows in the workshop at once. Each is a .json file.
// island: a ground and an empty layout · scene: the same, in scenes/ (no list: a page opens it by its file) · asset:
// no parts yet · move: no keys yet · mesh: a shared mesh, its shape saved right after (/__set) · material: plain, a
// colour. Each in the project's folder for it (the engine on its own: the starter pack's).
const ISLAND = { format: 1, ground: { shape: "disc", color: "#8FBF6A" }, layout: [] };
const KINDS = {
  island: { key: "islands", a: "an island", json: ISLAND },
  scene: SOLO ? { key: "islands", a: "a scene", json: ISLAND } : { dir: "scenes", a: "a scene", json: ISLAND },
  asset: { key: "assets", a: "an asset", json: { params: {}, parts: [] } },
  mesh: { key: "meshes", a: "a shared mesh", json: { kind: "poly", verts: [], faces: [] } },
  material: { key: "materials", a: "a material", json: { color: "#C8B8A0" } },
  move: { key: "moves", a: "an animation", suffix: "Move", json: { pose: "stand", loop: 2, keys: [] } },   // (throw, …: not names JS allows)
  // (a script: boxes and arrows, engine/scene/script.js; no list, a world plays it by its file)
  script: { dir: CONFIG.content.scripts, a: "a script", json: { nodes: [], links: [] } },
  // (characters: a project's, in its own folder)
  ...(CONFIG.content.characters ? { character: { key: "characters", a: "a character", json: { look: { animal: "dog" } } } } : {}),
};
for (const K of Object.values(KINDS)) if (K.key) Object.assign(K, { dir: CONFIG.content[K.key], list: LISTS[K.key][0] });
const exists = (f) => readFile(f).then(() => true, () => false);
// its import and its line in the folder's index.js
async function addToIndex(K, id, ext) {
  const index = join(ROOT, K.dir, "index.js"), name = id + (K.suffix || "");
  const imp = `import ${name} from "./${id}.${ext}"${ext === "json" ? ' with { type: "json" }' : ""};`;
  const idx = await readFile(index, "utf8");
  const eol = idx.includes("\r\n") ? "\r\n" : "\n";
  const lines = idx.split(/\r?\n/);
  const lastImport = lines.reduce((a, l, i) => (l.startsWith("import ") && !l.includes("../") ? i : a), -1);
  if (lastImport >= 0) lines.splice(lastImport + 1, 0, imp);
  else lines.splice(lines.findIndex((l) => l.startsWith("export ")), 0, imp, "");   // (the first one)
  const listStart = lines.findIndex((l) => l.startsWith(`export const ${K.list} = [`));
  const listEnd = lines.findIndex((l, i) => i > listStart && l.startsWith("];"));
  lines.splice(listEnd, 0, `  ${name},`);
  await writeFile(index, lines.join(eol));
}
async function newItem(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "bad request" }); }
  const K = KINDS[body?.kind], { kind, id, label = id } = body || {};
  const badge = badgeFrom(body?.badge ?? body?.emoji);
  if (!K || typeof id !== "string" || !/^[a-z][A-Za-z0-9]{1,30}$/.test(id)) return answer(res, 400, { error: "the name: letters and numbers, starting with a small letter" });
  const file = join(ROOT, K.dir, `${id}.json`);
  if (await exists(join(ROOT, K.dir, `${id}.js`)) || await exists(file)) return answer(res, 409, { error: `there's already ${K.a} called ${id}` });
  // (the starter pack's name: yours would take its place everywhere; change theirs instead, and it's yours)
  const theirs = !SOLO && K.key && STARTER[K.key];
  if (theirs && (await exists(join(ROOT, theirs, `${id}.js`)) || await exists(join(ROOT, theirs, `${id}.json`)))) return answer(res, 409, { error: `the starter pack has ${K.a} called ${id}: pick another name (or open theirs and change it: it becomes yours)` });
  if (K.list) await ensureFolder(K.key);
  else { await mkdir(join(ROOT, K.dir), { recursive: true }); watchDir(K.dir); }
  const one = (s) => String(s).replace(/[\r\n]/g, " ").slice(0, 60);
  await writeJson(file, { ...(K.json.format ? { format: K.json.format } : {}), id, ...(badge ? { badge: badge.emoji ? { emoji: one(badge.emoji) } : badge } : {}), label: one(label), ...K.json });
  if (K.list) await addToIndex(K, id, "json");
  console.log(`✚ new ${kind} ${id}`);
  answer(res, 200, { ok: true, file: `${K.dir}/${id}.json` });
}

// POST /__delete { kind: "move", id: "cheer" }: an animation's file goes, and its import + line in index.js. (Only
// animations, for now; idle and walk stay: everyone stands about and walks with them.)
const KEEP = { move: ["idle", "walk"] };
async function deleteItem(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "bad request" }); }
  if (body?.kind === "scene") return deleteScene(res, body.file);
  const { kind, id } = body || {}, K = kind === "move" ? KINDS.move : null;
  if (!K || typeof id !== "string" || !/^[a-z][A-Za-z0-9]{1,30}$/.test(id)) return answer(res, 400, { error: "only an animation, by its name" });
  if (KEEP[kind]?.includes(id)) return answer(res, 409, { error: `${id} stays: everyone uses it` });
  const file = join(ROOT, K.dir, `${id}.json`), index = join(ROOT, K.dir, "index.js");
  if (!(await exists(file)) && !SOLO && await exists(join(ROOT, STARTER.moves, `${id}.json`))) return answer(res, 409, { error: `${id} is the starter pack's: it stays (in a project you can only delete your own)` });
  if (!(await exists(file))) return answer(res, 404, { error: `there's no ${K.a.replace(/^an? /, "")} called ${id}` });
  const idx = await readFile(index, "utf8"), eol = idx.includes("\r\n") ? "\r\n" : "\n";
  const lines = idx.split(/\r?\n/), imp = lines.findIndex((l) => l.startsWith("import ") && l.includes(`from "./${id}.json"`));
  if (imp >= 0) {
    const name = lines[imp].match(/^import (\w+)/)[1];
    lines.splice(imp, 1);
    const at = lines.findIndex((l) => l.trim() === `${name},`);
    if (at >= 0) lines.splice(at, 1);
  }
  await writeFile(index, lines.join(eol));
  await unlink(file);
  console.log(`✖ deleted ${kind} ${id}`);
  answer(res, 200, { ok: true, file: `${K.dir}/${id}.json` });
}

// POST /__delete { kind: "scene", file: "scenes/beach.json" }: a scene file goes (and its line in its folder's
// index.js, an island's). Only yours: never the starter pack's, in a project.
async function deleteScene(res, rel) {
  if (typeof rel !== "string" || rel.includes("..") || !rel.endsWith(".json") || !isScene(rel)) return answer(res, 400, { error: "not a scene" });
  if (inPackage(rel)) return answer(res, 403, { error: STARTER_ONLY });
  const file = join(ROOT, rel);
  if (!(await exists(file))) return answer(res, 404, { error: "no such scene" });
  const dir = rel.slice(0, rel.lastIndexOf("/")), name = rel.slice(dir.length + 1), index = join(ROOT, dir, "index.js");
  if (await exists(index)) {
    const idx = await readFile(index, "utf8"), eol = idx.includes("\r\n") ? "\r\n" : "\n";
    const lines = idx.split(/\r?\n/), imp = lines.findIndex((l) => l.startsWith("import ") && l.includes(`from "./${name}"`));
    if (imp >= 0) {
      const id = lines[imp].match(/^import (\w+)/)[1];
      lines.splice(imp, 1);
      const at = lines.findIndex((l) => l.trim() === `${id},`);
      if (at >= 0) lines.splice(at, 1);
      await writeFile(index, lines.join(eol));
    }
  }
  await unlink(file);
  console.log(`✖ deleted the scene ${rel}`);
  answer(res, 200, { ok: true, file: rel });
}

// POST /__json { file: "<assets folder>/bench.js", data: { … } }: an asset written as code becomes data ("Make it editable"
// in the asset workshop): bench.json with data, its line in index.js imports that, and bench.js goes.
async function toJson(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "bad request" }); }
  const { file: rel, data } = body || {};
  const A = CONFIG.content.assets, S = STARTER.assets;
  const dir = typeof rel === "string" && [A, ...(SOLO ? [] : [S])].find((d) => rel.startsWith(`${d}/`));
  const m = dir && rel.slice(dir.length + 1).match(/^(\w+)\.js$/);
  if (!m || !data || typeof data !== "object" || data.id !== m[1]) return answer(res, 400, { error: "bad file or data" });
  // (the starter pack's, in a project: yours becomes data, and theirs stays code)
  if (!SOLO && !existsSync(join(ROOT, A, `${m[1]}.js`)) && existsSync(join(ROOT, S, `${m[1]}.js`))) {
    await ensureFolder("assets");
    try { await writeJson(join(ROOT, A, `${m[1]}.json`), data); } catch (e) { return answer(res, 400, { error: e.message }); }
    await addToIndex(KINDS.asset, m[1], "json");
    console.log(`✎ ${S}/${m[1]}.js → ${A}/${m[1]}.json (yours)`);
    return answer(res, 200, { ok: true, file: `${A}/${m[1]}.json` });
  }
  const index = join(ROOT, A, "index.js");
  let idx = await readFile(index, "utf8");
  const line = new RegExp(String.raw`^import (\w+) from "\./${m[1]}\.js";`, "m");
  if (!line.test(idx)) return answer(res, 400, { error: `index.js doesn't list ${m[1]}.js` });
  try { await writeJson(join(ROOT, A, `${m[1]}.json`), data); } catch (e) { return answer(res, 400, { error: e.message }); }
  idx = idx.replace(line, (_, name) => `import ${name} from "./${m[1]}.json" with { type: "json" };`);
  await writeFile(index, idx);
  await unlink(join(ROOT, rel));
  console.log(`✎ ${rel} → ${m[1]}.json`);
  answer(res, 200, { ok: true, file: `${A}/${m[1]}.json` });
}

// POST /__export { file: "scenes/islands/pottery.json" }: a web page that plays the scene, in exports/<its id>/: the
// engine (not its editor, workshops or docs), the project's setup and content, the pictures the scene shows, the scene
// (scene.json), a page (index.html, play.js: engine/scene/player.js). Open it with any static server, or put it online.
// (nor the desktop app: it's the editor too, and its installer is 130 MB; nor packages/catuix: the editor's controls.
// packages/' plugins go: the engine builds scenes with them, plugins.js)
const SKIP = new Set(["editor", "workshops", "docs", "node_modules", "server.mjs", "exports", ".git", ".github", "test", "desktop", "catuix"]);
// Where the engine goes in an export: where it is in the project (node_modules/cat-engine, or a folder of it), else
// (an engine outside the project: the desktop app's own, one linked from elsewhere) node_modules/cat-engine. Never out
// of the export: its path from the project would climb out of it (../../…).
const OUTSIDE = ENGINE === ".." || ENGINE.startsWith("../") || isAbsolute(ENGINE);
const EXPORTED_ENGINE = SOLO ? "." : OUTSIDE ? `node_modules/${NAME}` : ENGINE;
const inExport = (p) => (SOLO ? p : `${EXPORTED_ENGINE}/${p}`);
async function exportScene(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "bad request" }); }
  const rel = body?.file;
  if (typeof rel !== "string" || rel.includes("..") || !isScene(rel)) return answer(res, 400, { error: "not a scene" });
  let json;
  try { json = JSON.parse(await readFile(join(ROOT, rel), "utf8")); } catch (e) { return answer(res, 400, { error: e.message }); }
  const id = String(json.id || rel.replace(/^.*\//, "").replace(/\.json$/, "")).replace(/[^\w-]/g, "") || "scene";
  const out = join(ROOT, "exports", id), dir = `exports/${id}`;
  try {
    // (the last export goes; a folder that's in use, say a server shows it: what's in it goes)
    await rm(out, { recursive: true, force: true }).catch(async () => { for (const f of await readdir(out)) await rm(join(out, f), { recursive: true, force: true }); });
    await mkdir(out, { recursive: true });
    const keep = { recursive: true, filter: (src) => !SKIP.has(src.split(/[\\/]/).pop()) };
    // (a project's own folder, by its path in it: nothing from outside it, nowhere outside the export)
    const copy = (from) => (from.split(/[\\/]/).includes("..") || isAbsolute(from) ? Promise.resolve() : cp(join(ROOT, from), join(out, from), keep));
    await cp(engineDir(ROOT), join(out, EXPORTED_ENGINE), keep);
    if (CONFIG.setup) await copy(CONFIG.setup);
    if (CONFIG.project) await copy(CONFIG.project);
    for (const d of new Set(Object.values(CONFIG.content))) if (!inPackage(d) && !SOLO && existsSync(join(ROOT, d)) && !isScene(`${d}/x`)) await copy(d);
    // the pictures it shows (a "picture" part's src)
    const srcs = new Set(JSON.stringify(json).match(/"src":"[^"]+"/g)?.map((m) => m.slice(7, -1)) || []);
    for (const src of srcs) if (!src.includes("..") && existsSync(join(ROOT, src))) { await mkdir(join(out, src, ".."), { recursive: true }); await cp(join(ROOT, src), join(out, src)); }
    // its HDRI, if it's a file of the project's (the engine's own came with the engine)
    const hdri = json.look?.environment?.hdri;
    if (typeof hdri === "string" && /[./]/.test(hdri) && !hdri.startsWith("engine/") && !hdri.includes("..") && existsSync(join(ROOT, hdri))) { await mkdir(join(out, hdri, ".."), { recursive: true }); await cp(join(ROOT, hdri), join(out, hdri)); }
    // the pictures materials are made of (content/textures/): all of them, a material may come from the library
    if (!SOLO && existsSync(join(ROOT, "content", "textures"))) await copy("content/textures");
    // the glTF characters (content/models/): all of them, a script or a page may bring one in
    if (!SOLO && existsSync(join(ROOT, "content", "models"))) await copy("content/models");
    await writeFile(join(out, "scene.json"), JSON.stringify(json, null, 1));
    const three = (() => { try { return readFileSync(join(ROOT, "index.html"), "utf8").match(/three@([\d.]+)/)?.[1]; } catch { return null; } })() || "0.186.1";
    const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const title = `${badgeText(json)} ${json.label || id}`.trim();
    await writeFile(join(out, "index.html"), [
      "<!doctype html>",
      '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
      `<title>${esc(title)}</title>`,
      '<link rel="icon" href="data:,">',
      `<script type="importmap">${JSON.stringify({ imports: { three: `https://cdn.jsdelivr.net/npm/three@${three}/build/three.module.js`, "three/webgpu": `https://cdn.jsdelivr.net/npm/three@${three}/build/three.webgpu.js`, "three/tsl": `https://cdn.jsdelivr.net/npm/three@${three}/build/three.tsl.js`, "three/addons/": `https://cdn.jsdelivr.net/npm/three@${three}/examples/jsm/`,
        [NAME]: `./${inExport("api/index.js")}`, [`${NAME}/`]: `./${inExport("")}` } })}</script>`,
      "<style>html,body{margin:0;height:100%;background:#FBF6EA;font:14px system-ui,sans-serif;color:#1F2433}#view{position:fixed;inset:0}",
      ".bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);display:flex;gap:12px;align-items:center;background:#FFFFFFEE;border-radius:999px;padding:6px 16px;box-shadow:0 1px 6px #0002}",
      ".bar button{border:0;background:none;font-size:18px;cursor:pointer}.bar code{color:#6B6F7B}</style>",
      `</head><body><div id="view"></div><div class="bar"><button id="play" title="Play / pause">⏸</button><b>${esc(title)}</b><code id="time"></code></div>`,
      '<script type="module" src="./play.js"></script></body></html>', "",
    ].join("\n"));
    await writeFile(join(out, "play.js"), [
      `// ${title}: the scene (scene.json) played by the engine (engine/scene/player.js). Exported by the scene editor.`,
      CONFIG.setup ? `import "./${CONFIG.setup}";   // the project's own cast and more` : `import "./${inExport("content/index.js")}";`,
      ...(CONFIG.project ? [`import "./${CONFIG.project}";   // the project's own content`] : []),
      `import { createPlayer, defaultLook, readyFor } from "./${inExport("index.js")}";`,
      "",
      'const json = await fetch("./scene.json").then((r) => r.json());',
      `const cast = ${JSON.stringify((CONFIG.cast || []).map((c) => c.id))}.map((id) => ({ id, look: defaultLook(id) }));`,
      'await readyFor(json, { cast: cast.length });   // (the Characters plugin, when someone is there)',
      'const player = createPlayer(document.getElementById("view"), json, { cast });',
      "player.play();",
      'const play = document.getElementById("play"), time = document.getElementById("time");',
      'play.onclick = () => { if (player.playing) player.pause(); else player.play(); play.textContent = player.playing ? "⏸" : "▶"; };',
      "setInterval(() => { time.textContent = player.length ? `${player.timelineTime().toFixed(1)} / ${player.length} s` : \"\"; }, 200);",
      "",
    ].join("\n"));
  } catch (e) { return answer(res, 500, { error: e.message }); }
  console.log(`⤓ ${rel} → ${dir}/`);
  answer(res, 200, { ok: true, dir, page: `${dir}/index.html` });
}

// GET /__hdri: the project's own HDRIs ([{ id, file }]: content/hdri/*.hdr | *.exr; the engine's own are listed by
// scene/look.js HDRIS, and found wherever the engine is)
function hdriFiles() {
  if (SOLO) return [];
  try { return readdirSync(join(ROOT, "content", "hdri")).filter((f) => /\.(hdr|exr)$/i.test(f)).map((f) => ({ id: f.replace(/\.\w+$/, ""), file: `content/hdri/${f}` })); }
  catch { return []; }
}

// GET /__models: the project's glTF characters ([{ id, file }]: content/models/*.glb | .gltf; phase 10)
function modelFiles() {
  try { return readdirSync(join(ROOT, "content", "models")).filter((f) => /\.(glb|gltf)$/i.test(f)).sort().map((f) => ({ id: f.replace(/\.\w+$/, ""), file: `content/models/${f}` })); }
  catch { return []; }
}

// GET /__textures: the project's pictures for materials ([{ id, file }]: content/textures/*.png | .jpg | .webp)
function textureFiles() {
  try { return readdirSync(join(ROOT, "content", "textures")).filter((f) => /.(png|jpe?g|webp)$/i.test(f)).sort().map((f) => ({ id: f.replace(/.w+$/, ""), file: `content/textures/${f}` })); }
  catch { return []; }
}

// GET /__looks: the project's own looks to start from ([{ id, file, label, icon, look, lighting }]: content/looks/*.json;
// the engine's own are scene/look.js LOOK_PRESETS)
const LOOKS_DIR = "content/looks";
function lookFiles() {
  let names = [];
  try { names = readdirSync(join(ROOT, LOOKS_DIR)).filter((f) => f.endsWith(".json")).sort(); } catch { return []; }
  return names.flatMap((f) => {
    try { const d = JSON.parse(readFileSync(join(ROOT, LOOKS_DIR, f), "utf8")); return [{ id: f.slice(0, -5), file: `${LOOKS_DIR}/${f}`, label: d.label || f.slice(0, -5), icon: d.icon, look: d.look || {}, lighting: d.lighting }]; }
    catch (e) { console.warn(`⚠ ${LOOKS_DIR}/${f}: ${e.message}`); return []; }
  });
}
// POST /__look { id, data: { label, icon, look, lighting } } → { id, file }: a look saved as the project's (content/looks/<id>.json)
async function saveLook(req, res) {
  let b;
  try { b = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "not JSON" }); }
  if (typeof b?.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,40}$/.test(b.id)) return answer(res, 400, { error: "the name: small letters, numbers and dashes" });
  const d = b.data;
  if (!d || typeof d !== "object" || typeof d.look !== "object") return answer(res, 400, { error: "no look" });
  const errs = [];
  lookProblems(d.look, (path, message) => errs.push(`${path}: ${message}`));
  if (errs.length) return answer(res, 400, { error: errs.join("; ") });
  const file = `${LOOKS_DIR}/${b.id}.json`;
  if (inPackage(file)) return answer(res, 403, { error: STARTER_ONLY });
  try {
    await mkdir(join(ROOT, LOOKS_DIR), { recursive: true });
    await writeJson(join(ROOT, file), { label: String(d.label || b.id).slice(0, 60), ...(d.icon ? { icon: String(d.icon) } : {}), look: d.look, ...(d.lighting ? { lighting: d.lighting } : {}) });
    console.log(`🎨 ${file}`);
    answer(res, 200, { ok: true, id: b.id, file });
  } catch (e) { answer(res, 500, { error: e.message }); }
}

// A scene file (engine.config.json "scenes"; the starter pack's islands): its problems → an error for the page (null if none; warnings: here only)
const isScene = (rel) => CONFIG.scenes.some((d) => rel.startsWith(`${d}/`)) || (!SOLO && rel.startsWith(`${STARTER.islands}/`));
/** A kind's files, the starter pack's and yours (the same id: yours) → [{ id, file, layer: "starter" | "yours" }] */
function filesOf(kind, test = (f) => f.endsWith(".json")) {
  const out = new Map();
  const read = (dir, layer) => {
    try { for (const f of readdirSync(join(ROOT, dir))) if (f !== "index.js" && test(f)) { const id = f.replace(/\.\w+$/, ""); out.set(id, { id, file: `${dir}/${f}`, layer }); } }
    catch { /* no such folder (yet) */ }
  };
  if (!SOLO && STARTER[kind]) read(STARTER[kind], "starter");
  if (CONFIG.content[kind]) read(CONFIG.content[kind], SOLO ? "starter" : "yours");
  return [...out.values()];
}
// GET /__scripts: [{ id, file, layer, badge, label, code }] the scripts (scripts/): a graph (.json: the editor's :puzzle:) or
// code (.js: one written by hand, or a graph's ⤓ As code). Both can have the same name: greet.json and greet.js.
async function scriptFiles() {
  const out = [];
  const read = async (dir, layer) => {
    let names = [];
    try { names = readdirSync(join(ROOT, dir)).filter((f) => /\.(json|js)$/.test(f) && f !== "index.js").sort(); } catch { return; }
    for (const f of names) {
      const code = f.endsWith(".js"), file = `${dir}/${f}`, id = f.replace(/\.\w+$/, "");
      let badge = null, label = id;
      try {
        const text = await readFile(join(ROOT, file), "utf8");
        if (code) { const m = text.match(/^\/\/ (?:(\p{Extended_Pictographic}\S*) )?(.+?)(?: ·|$)/mu); label = m?.[2] || id; badge = m?.[1] ? { emoji: m[1] } : null; }
        else { const j = JSON.parse(text); badge = badgeOf(j); label = j.label || id; }
      } catch { /* not readable: the watcher says so */ }
      out.push({ id, file, layer, badge, label, code });
    }
  };
  if (!SOLO && STARTER.scripts) await read(STARTER.scripts, "starter");
  if (CONFIG.content.scripts) await read(CONFIG.content.scripts, SOLO ? "starter" : "yours");
  return out;
}
// POST /__script-code { id, code } → { file }: a script as code (scripts/<id>.js), next to its graph's .json
async function saveScriptCode(req, res) {
  let b;
  try { b = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "not JSON" }); }
  if (typeof b?.id !== "string" || !/^[a-z][A-Za-z0-9]{0,40}$/.test(b.id)) return answer(res, 400, { error: "the name: letters and numbers, starting with a small letter" });
  if (typeof b.code !== "string" || b.code.length > 200_000) return answer(res, 400, { error: "no code, or too much" });
  const dir = CONFIG.content.scripts, file = `${dir}/${b.id}.js`;
  if (inPackage(file)) return answer(res, 403, { error: STARTER_ONLY });
  try {
    await mkdir(join(ROOT, dir), { recursive: true });
    watchDir(dir);
    await writeFile(join(ROOT, file), b.code.replace(/\r\n/g, "\n").trimEnd() + "\n");
    console.log(`📜 ${file}`);
    answer(res, 200, { ok: true, file });
  } catch (e) { answer(res, 500, { error: e.message }); }
}
// GET /__assets: [{ id, file, layer, data }] the asset library's files (data: a .json, editable; else a .js, code)
const assetFiles = () => filesOf("assets", (f) => /\.(json|js)$/.test(f)).map((a) => ({ ...a, data: a.file.endsWith(".json") }));
// GET /__characters: [{ id, file, layer }] the project's characters' files, else []
const characterFiles = () => filesOf("characters");
// GET /__materials: [{ id, file, layer }] the materials' files
const materialFiles = () => filesOf("materials");
const assetIds = () => new Set(assetFiles().map((a) => a.id));
function checkScene(rel, json) {
  if (isWorld(json)) {
    const wrong = validateWorld(json);
    return wrong.length ? `${rel} isn't a valid world:\n${wrong.map((p) => `  ${p.path || "(the file)"}: ${p.message}`).join("\n")}` : null;
  }
  const characters = characterFiles();
  const problems = validateScene(json, { assetIds: assetIds(), characterIds: characters.length ? new Set(characters.map((c) => c.id)) : null });
  for (const p of problems.filter((x) => x.warn)) console.log(`  ⚠ ${rel}: ${p.path}: ${p.message}`);
  const errors = problems.filter((x) => !x.warn);
  return errors.length ? `${rel} isn't a valid scene:\n${errors.map((p) => `  ${p.path || "(the file)"}: ${p.message}`).join("\n")}` : null;
}

// Watch the engine, the content and the workshops (engine.config.json "watch"): a burst of saves → one message per file.
const timers = new Map();
function changed(dir, name) {
  // (a rehearsal isn't a module: `world` is given, await at the top; the editor's Play runs and says what's wrong)
  if (!name || !/\.(m?js|json|html|css)$/.test(name) || /(^|[\\/])(node_modules|\.vite|[^\\/]+\.play)[\\/]/.test(name)) return;
  const full = join(ROOT, dir, name), rel = relative(ROOT, full).split(sep).join("/");
  if (CONFIG.content.scripts && rel.startsWith(`${CONFIG.content.scripts}/`) && !rel.endsWith("/index.js")) writeScriptsIndex();   // (a script added, renamed, gone)
  clearTimeout(timers.get(rel));
  timers.set(rel, setTimeout(() => {
    timers.delete(rel);
    if (PAGES.some((p) => rel === p || (p.endsWith("/") && rel.startsWith(p)))) return send("page", { file: rel });
    if (rel.endsWith(".json")) {   // data: does it read? (a scene: does it make sense?)
      return readFile(full, "utf8").then((t) => {
        let error = null, json = null;
        try { json = JSON.parse(t); } catch (e) { error = `${rel}: ${e.message}`; }
        if (json && isScene(rel)) error = checkScene(rel, json);
        else if (json && [CONFIG.content.scripts, STARTER.scripts].some((d) => d && rel.startsWith(`${d}/`))) {
          const bad = validateScript(json);
          if (bad.length) error = `${rel}: ${bad.map((p) => `${p.path}: ${p.message}`).join("; ")}`;
        }
        console.log(error ? `✗ ${error}` : `↻ ${rel}`);
        send("change", { file: rel, error });
      }, () => send("change", { file: rel, error: null }));   // (deleted)
    }
    if (!existsSync(full)) return send("change", { file: rel, error: null });   // (deleted: a .js that became .json…)
    if (!/\.m?js$/.test(rel)) return send("change", { file: rel, error: null });   // (a page or a style: nothing to check)
    execFile(process.execPath, ["--check", full], (err, _out, stderr) => {
      // just the place, the code and the message (not node's own stack and version)
      const error = err ? String(stderr || err.message).replace(/\r/g, "").split("\n")
        .filter((l) => !/^\s+at |^Node\.js v/.test(l)).join("\n").replaceAll(ROOT, "").trim() : null;
      console.log(error ? `✗ ${rel}\n${error}` : `↻ ${rel}`);
      send("change", { file: rel, error });
    });
  }, 80));
}
// (only the top ones: watching engine/ covers engine/content/… too; a folder made later is watched then)
const watched = new Set();
const covered = (d) => [...watched].some((o) => o === "." || d === o || d.startsWith(`${o}/`));
function watchDir(dir) {
  if (covered(dir) || !existsSync(join(ROOT, dir))) return;
  watched.add(dir);
  watch(join(ROOT, dir), { recursive: true }, (_e, name) => changed(dir, name));
}
const tops = [...new Set([...CONFIG.watch, ...CONFIG.workshops.map((w) => w.page.split("/").slice(0, -1).join("/")).filter(Boolean)])]
  .filter((d, _i, all) => !all.some((o) => o !== d && (o === "." || d.startsWith(`${o}/`))));
for (const dir of tops) watchDir(dir);
/** What the server says at the start: where things are. */
export const describe = () => SOLO
  ? `The engine on its own: what you make and change goes into its starter pack (${STARTER.islands}, ${STARTER.assets}, ${STARTER.materials}, ${STARTER.moves}…).`
  : `Yours: scenes in ${CONFIG.scenes.join(", ")}; assets, materials, moves… in ${[...new Set(CONFIG.edits.filter((d) => !isScene(`${d}/x`)))].join(", ")}. The starter pack (${inEngine("content")}) is read-only: change one of its things and it's copied into yours.`;
