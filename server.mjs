// The workshops' server: `node engine/server.mjs` in your project's folder (here: npm run dev) serves that folder and
// opens the character workshop (engine/workshops/characters.html) in your browser. What the project has where is in
// its engine.config.json (see engine/README.md); without one, everything is in engine/content/.
// Save a watched file and the page rebuilds at once (no reload): it's told over /__events (Server-Sent Events),
// after `node --check` says the file is fine (a .json file: that it reads; if not, the page shows the error and the line).
// Everything is served at /__v<n>/… too, so each save loads a fresh copy of the modules (the browser caches by URL).
// What the workshops read and save with is engine/workshops/api.mjs (the editor uses it too).
// A page without an import map gets one: "three" and the engine by its name (import { open } from "cat-engine").
// Only on your computer. Options: PORT=5180 npm run dev, npm run dev -- --no-open, --page /index.html (the one to open).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { exec } from "node:child_process";
import { join, extname, normalize, relative, sep } from "node:path";
import { ROOT, CONFIG, handle, describe } from "./workshops/api.mjs";
import { threeDir, importsFor, withImportMap } from "./workshops/three.mjs";

const arg = process.argv.indexOf("--page");
const PAGE = arg > 0 ? process.argv[arg + 1] : `/${CONFIG.engine}/workshops/characters.html`;
const three = threeDir(), url = (dir) => "/" + relative(ROOT, dir).split(sep).join("/") + "/";
const IMPORTS = three && !/^\.\.|^[a-z]:/i.test(relative(ROOT, three)) ? importsFor({ three: url(three), engine: `/${CONFIG.engine}/`.replace("/./", "/") }) : null;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".webmanifest": "application/manifest+json", ".woff2": "font/woff2",
};

const server = createServer(async (req, res) => {
  if (await handle(req, res)) return;
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  path = path.replace(/^\/__v\d+\//, "/");                 // versioned copies of the modules
  if (path.endsWith("/")) path += "index.html";
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try {
    let body = await readFile(file);
    if (IMPORTS && extname(file) === ".html") body = withImportMap(body.toString("utf8"), IMPORTS);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found: " + path);
  }
});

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
    console.log(`\n  ${arg > 0 ? `🌳 Your page: ${url}\n     🎭 Workshops: http://localhost:${port}/${CONFIG.engine}/workshops/characters.html` : `🎭 Workshops: ${url}`}  (switch at the top: characters, islands, assets${CONFIG.workshops.map((w) => `, ${w.label.toLowerCase()}`).join("")})\n     The project itself: http://localhost:${port}/\n     ${describe()} Ctrl+C to stop.\n`);
    if (!process.argv.includes("--no-open")) {
      const cmd = process.platform === "win32" ? `start "" "${url}"` : process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`;
      exec(cmd, () => {});
    }
  });
}
listen(Number(process.env.PORT) || 5173);
