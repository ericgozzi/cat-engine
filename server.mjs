// The workshops' server: `node engine/server.mjs` in your project's folder (here: npm run dev) serves that folder and
// opens the character workshop (engine/workshops/characters.html) in your browser. What the project has where is in
// its engine.config.json (see engine/README.md); without one, everything is in engine/content/.
// Save a watched file and the page rebuilds at once (no reload): it's told over /__events (Server-Sent Events),
// after `node --check` says the file is fine (a .json file: that it reads; if not, the page shows the error and the line).
// Everything is served at /__v<n>/… too, so each save loads a fresh copy of the modules (the browser caches by URL).
// Only on your computer. Options: PORT=5180 npm run dev, npm run dev -- --no-open.
import { createServer } from "node:http";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { watch, existsSync, readFileSync, readdirSync } from "node:fs";
import { execFile, exec } from "node:child_process";
import { join, extname, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { setJson, writeJson } from "./workshops/jsonfile.mjs";
import { validateScene } from "./scene/data.js";

// the project (the folder you run this in) and where the engine is in it
const ROOT = normalize(process.cwd() + sep);
const ENGINE = relative(ROOT, fileURLToPath(new URL(".", import.meta.url))).split(sep).join("/") || ".";
/**
 * engine.config.json: { setup: a module that registers the project's own content (loaded with the engine),
 *   content: { wardrobe, moves, assets, meshes, islands }: the folders the workshops edit,
 *   workshops: [{ emoji, label, page, edits: [folders] }]: the project's own workshops (in the menu; they can edit those),
 *   watch: [folders]: saving there rebuilds the workshops (default: the engine and the content folders),
 *   cast: [{ id, emoji, label, look? }]: the two people the island workshop puts on an island,
 *   scenes: [folders]: where scene files are (checked on every save; default: the islands' folder and scenes/) }
 */
const CONFIG = (() => {
  let c = {};
  try { c = JSON.parse(readFileSync(join(ROOT, "engine.config.json"), "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const content = { wardrobe: `${ENGINE}/content/wardrobe`, moves: `${ENGINE}/content/moves`, assets: `${ENGINE}/content/assets`,
    meshes: `${ENGINE}/content/assets/meshes`, islands: `${ENGINE}/content/islands`, ...c.content };
  const workshops = c.workshops || [];
  const edits = [...Object.values(content), ...workshops.flatMap((w) => w.edits || [])];
  const watch = c.watch || [ENGINE, ...edits];
  // the island workshop's two people (an island's steps and steps2): who they are, and their look if their kind has none
  const cast = c.cast || [{ id: "one", emoji: "🔵", label: "The first one" }, { id: "two", emoji: "🩷", label: "The second one", look: { animal: "fox", topColor: "#D2453A" } }];
  const scenes = c.scenes || [content.islands, "scenes"];
  return { engine: ENGINE, setup: c.setup || null, content, workshops, edits, watch, cast, scenes };
})();
const PAGE = `/${ENGINE}/workshops/characters.html`;
// pages (a save there reloads the page): the engine's workshops and the project's own
const PAGES = [`${ENGINE}/workshops/`, ...CONFIG.workshops.map((w) => w.page)];
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".webmanifest": "application/manifest+json", ".woff2": "font/woff2",
};

const clients = new Set();
const send = (event, data) => { for (const res of clients) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };

const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path === "/__events") {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
    res.write(`event: hello\ndata: ${JSON.stringify({ root: ROOT })}\n\n`);
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }
  if (path === "/__config") return answer(res, 200, CONFIG);
  if (path === "/__set" && req.method === "POST") return setProps(req, res);
  if (path === "/__new" && req.method === "POST") return newItem(req, res);
  if (path === "/__json" && req.method === "POST") return toJson(req, res);
  path = path.replace(/^\/__v\d+\//, "/");                 // versioned copies of the modules
  if (path.endsWith("/")) path += "index.html";
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found: " + path);
  }
});

// POST /__set { file: "js/house/layout.json", props: { layout: [ … ] } }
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
// saved right after (/__set). Each in its content folder (engine.config.json).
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
  move: {
    dir: CONFIG.content.moves, list: "MOVE_LIST", a: "an animation", emoji: "🕺", suffix: "Move",   // (throw, …: not names JS allows)
    json: { pose: "stand", loop: 2, keys: [] },
  },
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

// A scene file (engine.config.json "scenes"): its problems → an error for the page (null if none; warnings: here only)
const isScene = (rel) => CONFIG.scenes.some((d) => rel.startsWith(`${d}/`));
function assetIds() {
  try { return new Set(readdirSync(join(ROOT, CONFIG.content.assets)).filter((f) => /\.(json|js)$/.test(f) && f !== "index.js").map((f) => f.replace(/\.\w+$/, ""))); }
  catch { return null; }
}
function checkScene(rel, json) {
  const problems = validateScene(json, { assetIds: assetIds() });
  for (const p of problems.filter((x) => x.warn)) console.log(`  ⚠ ${rel}: ${p.path}: ${p.message}`);
  const errors = problems.filter((x) => !x.warn);
  return errors.length ? `${rel} isn't a valid scene:\n${errors.map((p) => `  ${p.path || "(the file)"}: ${p.message}`).join("\n")}` : null;
}

// Watch the engine, the content and the workshops (engine.config.json "watch"): a burst of saves → one message per file.
const timers = new Map();
function changed(dir, name) {
  if (!name || !/\.(m?js|json|html|css)$/.test(name)) return;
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

function listen(port, tries = 10) {
  // port taken → the next one; only while starting (an error later must not start a second server)
  const busy = (e) => {
    if (e.code === "EADDRINUSE" && tries > 0) return listen(port + 1, tries - 1);
    throw e;
  };
  server.once("error", busy);
  server.listen(port, "127.0.0.1", () => {
    server.off("error", busy);
    server.on("error", (e) => console.error("server:", e.message));
    const url = `http://localhost:${port}${PAGE}`;
    console.log(`\n  🎭 Workshops: ${url}  (switch at the top: characters, islands, assets, moves${CONFIG.workshops.map((w) => `, ${w.label.toLowerCase()}`).join("")})\n     The project itself: http://localhost:${port}/\n     Edit ${CONFIG.edits.join(", ")} and save (each has a README.md). Ctrl+C to stop.\n`);
    if (!process.argv.includes("--no-open")) {
      const cmd = process.platform === "win32" ? `start "" "${url}"` : process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`;
      exec(cmd, () => {});
    }
  });
}
listen(Number(process.env.PORT) || 5173);
