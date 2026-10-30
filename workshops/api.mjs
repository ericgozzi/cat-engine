// The workshops' side of a dev server: the project's settings (engine.config.json), the live link to the pages
// (/__events: Server-Sent Events after a watched file is saved, once it's checked), and what the workshops and the
// editor read and save with (/__scenes, /__assets, /__materials, /__characters, /__file, /__set, /__new, /__delete, /__json, /__export). Used by engine/server.mjs (the workshops)
// and by the editor's Vite plugin (engine/editor/vite.config.js). Only on your computer.
import { readFile, writeFile, unlink, cp, rm, mkdir, readdir } from "node:fs/promises";
import { watch, existsSync, readFileSync, readdirSync } from "node:fs";
import { execFile } from "node:child_process";
import { join, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { setJson, writeJson } from "./jsonfile.mjs";
import { validateScene } from "../scene/data.js";

// the project (the folder you run this in, or ENGINE_PROJECT) and where the engine is in it
export const ROOT = normalize((process.env.ENGINE_PROJECT || process.cwd()) + sep);
const ENGINE = relative(ROOT, fileURLToPath(new URL("..", import.meta.url))).split(sep).join("/") || ".";
/**
 * engine.config.json: { setup: a module that registers the project's own content (loaded with the engine),
 *   content: { wardrobe, moves, assets, meshes, materials, islands }: the folders the workshops edit,
 *   workshops: [{ emoji, label, page, edits: [folders] }]: the project's own workshops (in the menu; they can edit those),
 *   watch: [folders]: saving there rebuilds the workshops (default: the engine and the content folders),
 *   cast: [{ id, emoji, label, look? }]: the two people the island workshop puts on an island,
 *   scenes: [folders]: where scene files are (checked on every save; default: the islands' folder and scenes/) }
 */
export const CONFIG = (() => {
  let c = {};
  try { c = JSON.parse(readFileSync(join(ROOT, "engine.config.json"), "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const content = { wardrobe: `${ENGINE}/content/wardrobe`, moves: `${ENGINE}/content/moves`, assets: `${ENGINE}/content/assets`,
    meshes: `${ENGINE}/content/assets/meshes`, materials: `${ENGINE}/content/materials`, islands: `${ENGINE}/content/islands`, ...c.content };
  const workshops = c.workshops || [];
  const edits = [...Object.values(content), ...workshops.flatMap((w) => w.edits || [])];
  const watch = c.watch || [ENGINE, ...edits];
  // the island workshop's two people (an island's steps and steps2): who they are, and their look if their kind has none
  const cast = c.cast || [{ id: "one", emoji: "🔵", label: "The first one" }, { id: "two", emoji: "🩷", label: "The second one", look: { animal: "fox", topColor: "#D2453A" } }];
  const scenes = c.scenes || [content.islands, "scenes"];
  return { engine: ENGINE, setup: c.setup || null, content, workshops, edits, watch, cast, scenes };
})();
// pages (a save there reloads the page): the engine's workshops and the project's own
const PAGES = [`${ENGINE}/workshops/`, ...CONFIG.workshops.map((w) => w.page)];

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
  if (path === "/__scenes") { answer(res, 200, await sceneList()); return true; }
  if (path === "/__assets") { answer(res, 200, assetFiles()); return true; }
  if (path === "/__characters") { answer(res, 200, characterFiles()); return true; }
  if (path === "/__materials") { answer(res, 200, materialFiles()); return true; }
  if (path === "/__file") { await readProjectFile(req, res); return true; }
  if (path === "/__set" && req.method === "POST") { await setProps(req, res); return true; }
  if (path === "/__new" && req.method === "POST") { await newItem(req, res); return true; }
  if (path === "/__delete" && req.method === "POST") { await deleteItem(req, res); return true; }
  if (path === "/__export" && req.method === "POST") { await exportScene(req, res); return true; }
  if (path === "/__json" && req.method === "POST") { await toJson(req, res); return true; }
  return false;
}

// GET /__scenes: every scene file (engine.config.json "scenes") → [{ file, id, emoji, label }]
async function sceneList() {
  const out = [];
  for (const dir of CONFIG.scenes) {
    let names = [];
    try { names = readdirSync(join(ROOT, dir)).filter((f) => f.endsWith(".json")).sort(); } catch { continue; }
    for (const f of names) {
      try {
        const j = JSON.parse(await readFile(join(ROOT, dir, f), "utf8"));
        if (j && j.format) out.push({ file: `${dir}/${f}`, id: j.id, emoji: j.emoji || "", label: j.label || j.id });
      } catch { /* not readable: the watcher says so */ }
    }
  }
  return out;
}
// GET /__file?path=scenes/house.json: a scene or content file, fresh (the editor reads scenes with it)
async function readProjectFile(req, res) {
  const rel = new URL(req.url, "http://x").searchParams.get("path") || "";
  const file = normalize(join(ROOT, rel));
  // (only scenes and content: never the project's other files)
  if (!file.startsWith(ROOT) || rel.includes("..") || !(isScene(rel) || editable(rel))) return answer(res, 403, { error: "not a scene or content file" });
  try { const body = await readFile(file); res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); res.end(body); }
  catch { answer(res, 404, { error: "no such file" }); }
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
// a file the workshops may change: a .js / .json file in one of the content folders
const editable = (rel) => /^[\w./-]+\.(js|json)$/.test(rel) && !rel.includes("..") && CONFIG.edits.some((d) => rel.startsWith(`${d}/`));

async function setProps(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "bad request" }); }
  // header: a new first comment line; atEnd: new settings go last (not after the id line)
  const { file: rel, props, header, atEnd } = body || {};
  if (typeof rel !== "string" || !editable(rel) || !props || typeof props !== "object") return answer(res, 400, { error: "bad file or props" });
  const file = normalize(join(ROOT, rel));
  if (rel.endsWith(".json")) {   // a data file (engine/workshops/jsonfile.mjs): those settings changed, null = taken out
    try { await setJson(file, props); } catch (e) { return answer(res, e.code === "ENOENT" ? 404 : 400, { error: e.code === "ENOENT" ? "no such file" : e.message }); }
    console.log(`✎ ${rel}: ${Object.keys(props).join(", ")}`);
    return answer(res, 200, { ok: true });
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
  answer(res, 200, { ok: true });
}

// POST /__new { kind, id: "picnic", emoji: "🧺", label: "Picnic" }: a new file from a workshop, added to its folder's
// index.js (an import + a line in its list). It shows in the workshop at once. Each is a .json file.
// island: a ground and an empty layout · asset: no parts yet · move: no keys yet · mesh: a shared mesh, its shape
// saved right after (/__set) · material: plain, a colour. Each in its content folder (engine.config.json).
const KINDS = {
  island: {
    dir: CONFIG.content.islands, list: "ISLAND_LIST", a: "an island", emoji: "🏝️",
    json: { format: 1, ground: { shape: "disc", color: "#8FBF6A" }, layout: [] },
  },
  asset: {
    dir: CONFIG.content.assets, list: "LIBRARY", a: "an asset", emoji: "🧩",
    json: { params: {}, parts: [] },
  },
  mesh: {
    dir: CONFIG.content.meshes, list: "MESH_LIST", a: "a shared mesh", emoji: "🔷",
    json: { kind: "poly", verts: [], faces: [] },
  },
  material: {
    dir: CONFIG.content.materials, list: "MATERIAL_LIST", a: "a material", emoji: "🎨",
    json: { color: "#C8B8A0" },
  },
  move: {
    dir: CONFIG.content.moves, list: "MOVE_LIST", a: "an animation", emoji: "🕺", suffix: "Move",   // (throw, …: not names JS allows)
    json: { pose: "stand", loop: 2, keys: [] },
  },
  // (a project's characters, if it has a folder for them: engine.config.json content.characters)
  ...(CONFIG.content.characters ? { character: { dir: CONFIG.content.characters, list: "CHARACTER_LIST", a: "a character", emoji: "🙂", json: { look: { animal: "dog" } } } } : {}),
};
const exists = (f) => readFile(f).then(() => true, () => false);
async function newItem(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "bad request" }); }
  const K = KINDS[body?.kind], { kind, id, emoji = K?.emoji, label = id } = body || {};
  if (!K || typeof id !== "string" || !/^[a-z][A-Za-z0-9]{1,30}$/.test(id)) return answer(res, 400, { error: "the name: letters and numbers, starting with a small letter" });
  const ext = K.json ? "json" : "js", file = join(ROOT, K.dir, `${id}.${ext}`), index = join(ROOT, K.dir, "index.js");
  if (await exists(join(ROOT, K.dir, `${id}.js`)) || await exists(join(ROOT, K.dir, `${id}.json`))) return answer(res, 409, { error: `there's already ${K.a} called ${id}` });
  const one = (s) => String(s).replace(/[\r\n]/g, " ").slice(0, 60);
  if (K.json) await writeJson(file, { ...(K.json.format ? { format: K.json.format } : {}), id, emoji: one(emoji), label: one(label), ...K.json });
  else await writeFile(file, [
    `// ${one(emoji)} ${one(label)}: ${K.head}`,
    "export default {",
    `  id: ${JSON.stringify(id)}, emoji: ${JSON.stringify(one(emoji))}, label: ${JSON.stringify(one(label))},`,
    ...K.body,
    "};",
    "",
  ].join("\n"));
  const dir = K.dir, list = K.list, name = id + (K.suffix || "");
  const imp = `import ${name} from "./${id}.${ext}"${K.json ? ' with { type: "json" }' : ""};`;
  let idx = await readFile(index, "utf8");
  const eol = idx.includes("\r\n") ? "\r\n" : "\n";
  const lines = idx.split(/\r?\n/);
  const lastImport = lines.reduce((a, l, i) => (l.startsWith("import ") && !l.includes("../") ? i : a), -1);
  if (lastImport >= 0) lines.splice(lastImport + 1, 0, imp);
  else lines.splice(lines.findIndex((l) => l.startsWith("export ")), 0, imp, "");   // (the first one)
  const listStart = lines.findIndex((l) => l.startsWith(`export const ${list} = [`));
  const listEnd = lines.findIndex((l, i) => i > listStart && l.startsWith("];"));
  lines.splice(listEnd, 0, `  ${name},`);
  await writeFile(index, lines.join(eol));
  console.log(`✚ new ${kind} ${id}`);
  answer(res, 200, { ok: true, file: `${dir}/${id}.${ext}` });
}

// POST /__delete { kind: "move", id: "cheer" }: an animation's file goes, and its import + line in index.js. (Only
// animations, for now; idle and walk stay: everyone stands about and walks with them.)
const KEEP = { move: ["idle", "walk"] };
async function deleteItem(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "bad request" }); }
  const { kind, id } = body || {}, K = kind === "move" ? KINDS.move : null;
  if (!K || typeof id !== "string" || !/^[a-z][A-Za-z0-9]{1,30}$/.test(id)) return answer(res, 400, { error: "only an animation, by its name" });
  if (KEEP[kind]?.includes(id)) return answer(res, 409, { error: `${id} stays: everyone uses it` });
  const file = join(ROOT, K.dir, `${id}.json`), index = join(ROOT, K.dir, "index.js");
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

// POST /__json { file: "<assets folder>/bench.js", data: { … } }: an asset written as code becomes data ("Make it editable"
// in the asset workshop): bench.json with data, its line in index.js imports that, and bench.js goes.
async function toJson(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return answer(res, 400, { error: "bad request" }); }
  const { file: rel, data } = body || {};
  const A = CONFIG.content.assets;
  const m = typeof rel === "string" && rel.startsWith(`${A}/`) && rel.slice(A.length + 1).match(/^(\w+)\.js$/);
  if (!m || !data || typeof data !== "object" || data.id !== m[1]) return answer(res, 400, { error: "bad file or data" });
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
const SKIP = new Set(["editor", "workshops", "docs", "node_modules", "server.mjs"]);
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
    const copy = (from) => cp(join(ROOT, from), join(out, from), { recursive: true, filter: (src) => !SKIP.has(src.split(/[\\/]/).pop()) });
    await copy(ENGINE);
    if (CONFIG.setup) await copy(CONFIG.setup);
    for (const d of new Set(Object.values(CONFIG.content))) if (!d.startsWith(`${ENGINE}/`) && existsSync(join(ROOT, d)) && !isScene(`${d}/x`)) await copy(d);
    // the pictures it shows (a "picture" part's src)
    const srcs = new Set(JSON.stringify(json).match(/"src":"[^"]+"/g)?.map((m) => m.slice(7, -1)) || []);
    for (const src of srcs) if (!src.includes("..") && existsSync(join(ROOT, src))) { await mkdir(join(out, src, ".."), { recursive: true }); await cp(join(ROOT, src), join(out, src)); }
    await writeFile(join(out, "scene.json"), JSON.stringify(json, null, 1));
    const three = (() => { try { return readFileSync(join(ROOT, "index.html"), "utf8").match(/three@([\d.]+)/)?.[1]; } catch { return null; } })() || "0.186.1";
    const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const title = `${json.emoji || ""} ${json.label || id}`.trim();
    await writeFile(join(out, "index.html"), [
      "<!doctype html>",
      '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
      `<title>${esc(title)}</title>`,
      '<link rel="icon" href="data:,">',
      `<script type="importmap">{ "imports": { "three": "https://cdn.jsdelivr.net/npm/three@${three}/build/three.module.js", "three/addons/": "https://cdn.jsdelivr.net/npm/three@${three}/examples/jsm/" } }</script>`,
      "<style>html,body{margin:0;height:100%;background:#FBF6EA;font:14px system-ui,sans-serif;color:#1F2433}#view{position:fixed;inset:0}",
      ".bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);display:flex;gap:12px;align-items:center;background:#FFFFFFEE;border-radius:999px;padding:6px 16px;box-shadow:0 1px 6px #0002}",
      ".bar button{border:0;background:none;font-size:18px;cursor:pointer}.bar code{color:#6B6F7B}</style>",
      `</head><body><div id="view"></div><div class="bar"><button id="play" title="Play / pause">⏸</button><b>${esc(title)}</b><code id="time"></code></div>`,
      '<script type="module" src="./play.js"></script></body></html>', "",
    ].join("\n"));
    await writeFile(join(out, "play.js"), [
      `// ${title}: the scene (scene.json) played by the engine (engine/scene/player.js). Exported by the scene editor.`,
      CONFIG.setup ? `import "./${CONFIG.setup}";   // the project's own content and cast` : `import "./${ENGINE}/content/index.js";`,
      `import { createPlayer, defaultLook } from "./${ENGINE}/index.js";`,
      "",
      'const json = await fetch("./scene.json").then((r) => r.json());',
      `const cast = ${JSON.stringify((CONFIG.cast || []).map((c) => c.id))}.map((id) => ({ id, look: defaultLook(id) }));`,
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

// A scene file (engine.config.json "scenes"): its problems → an error for the page (null if none; warnings: here only)
const isScene = (rel) => CONFIG.scenes.some((d) => rel.startsWith(`${d}/`));
// GET /__assets: [{ id, file, data }] the asset library's files (data: a .json, editable; else a .js, code)
function assetFiles() {
  const dir = CONFIG.content.assets;
  try { return readdirSync(join(ROOT, dir)).filter((f) => /\.(json|js)$/.test(f) && f !== "index.js").map((f) => ({ id: f.replace(/\.\w+$/, ""), file: `${dir}/${f}`, data: f.endsWith(".json") })); }
  catch { return []; }
}
// GET /__characters: [{ id, file }] the characters' files (engine.config.json content.characters), else []
function characterFiles() {
  const dir = CONFIG.content.characters;
  try { return dir ? readdirSync(join(ROOT, dir)).filter((f) => f.endsWith(".json")).map((f) => ({ id: f.replace(/\.json$/, ""), file: `${dir}/${f}` })) : []; }
  catch { return []; }
}
// GET /__materials: [{ id, file }] the materials' files
function materialFiles() {
  const dir = CONFIG.content.materials;
  try { return readdirSync(join(ROOT, dir)).filter((f) => f.endsWith(".json")).map((f) => ({ id: f.replace(/\.json$/, ""), file: `${dir}/${f}` })); }
  catch { return []; }
}
function assetIds() {
  try { return new Set(readdirSync(join(ROOT, CONFIG.content.assets)).filter((f) => /\.(json|js)$/.test(f) && f !== "index.js").map((f) => f.replace(/\.\w+$/, ""))); }
  catch { return null; }
}
function checkScene(rel, json) {
  const problems = validateScene(json, { assetIds: assetIds(), characterIds: CONFIG.content.characters ? new Set(characterFiles().map((c) => c.id)) : null });
  for (const p of problems.filter((x) => x.warn)) console.log(`  ⚠ ${rel}: ${p.path}: ${p.message}`);
  const errors = problems.filter((x) => !x.warn);
  return errors.length ? `${rel} isn't a valid scene:\n${errors.map((p) => `  ${p.path || "(the file)"}: ${p.message}`).join("\n")}` : null;
}

// Watch the engine, the content and the workshops (engine.config.json "watch"): a burst of saves → one message per file.
const timers = new Map();
function changed(dir, name) {
  if (!name || !/\.(m?js|json|html|css)$/.test(name) || /(^|[\\/])(node_modules|\.vite)[\\/]/.test(name)) return;
  const full = join(ROOT, dir, name), rel = relative(ROOT, full).split(sep).join("/");
  clearTimeout(timers.get(rel));
  timers.set(rel, setTimeout(() => {
    timers.delete(rel);
    if (PAGES.some((p) => rel === p || (p.endsWith("/") && rel.startsWith(p)))) return send("page", { file: rel });
    if (rel.endsWith(".json")) {   // data: does it read? (a scene: does it make sense?)
      return readFile(full, "utf8").then((t) => {
        let error = null, json = null;
        try { json = JSON.parse(t); } catch (e) { error = `${rel}: ${e.message}`; }
        if (json && isScene(rel)) error = checkScene(rel, json);
        console.log(error ? `✗ ${error}` : `↻ ${rel}`);
        send("change", { file: rel, error });
      }, () => send("change", { file: rel, error: null }));   // (deleted)
    }
    if (!existsSync(full)) return send("change", { file: rel, error: null });   // (deleted: a .js that became .json…)
    execFile(process.execPath, ["--check", full], (err, _out, stderr) => {
      // just the place, the code and the message (not node's own stack and version)
      const error = err ? String(stderr || err.message).replace(/\r/g, "").split("\n")
        .filter((l) => !/^\s+at |^Node\.js v/.test(l)).join("\n").replaceAll(ROOT, "").trim() : null;
      console.log(error ? `✗ ${rel}\n${error}` : `↻ ${rel}`);
      send("change", { file: rel, error });
    });
  }, 80));
}
// (only the top ones: watching engine/ covers engine/content/… too)
const tops = [...new Set([...CONFIG.watch, ...CONFIG.workshops.map((w) => w.page.split("/").slice(0, -1).join("/")).filter(Boolean)])]
  .filter((d, _i, all) => !all.some((o) => o !== d && d.startsWith(`${o}/`)));
for (const dir of tops) if (existsSync(join(ROOT, dir))) watch(join(ROOT, dir), { recursive: true }, (_e, name) => changed(dir, name));
/** What the server says at the start: where things are. */
export const describe = () => CONFIG.engine.startsWith("node_modules/")
  // (installed: the starter pack is the package's, and npm install would put it back as it was)
  ? `Your scenes: ${CONFIG.scenes.filter((d) => !d.startsWith("node_modules/")).join(", ")}. To change the starter pack, copy ${CONFIG.engine}/content into your project and say where in engine.config.json ("content").`
  : `Edit ${CONFIG.edits.join(", ")} and save (each has a README.md).`;
