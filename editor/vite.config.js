// The editor's dev server (npm run editor in the project's folder). Vite serves the editor (this folder) and, through
// the aliases, the engine (@engine), the project's own setup module (@setup) and three.js. The workshops' API
// (engine/workshops/api.mjs: the project's settings, its scene files, saving, the live link) answers /__… requests.
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { readFileSync, existsSync, realpathSync } from "node:fs";
import { threeDir } from "../workshops/three.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = resolve(HERE, "..");
// the project: where npm was started (npm run editor), else the folder engine/ is in
const PROJECT = resolve(process.env.ENGINE_PROJECT || (existsSync(join(process.env.INIT_CWD || "", "engine.config.json")) ? process.env.INIT_CWD : resolve(ENGINE, "..")));
process.env.ENGINE_PROJECT = PROJECT;
const config = (() => { try { return JSON.parse(readFileSync(join(PROJECT, "engine.config.json"), "utf8")); } catch { return {}; } })();
const THREE = threeDir();
// (Vite sees files where they really are: content in a linked node_modules/cat-engine is in the engine's own folder)
const real = (p) => { try { return realpathSync(p); } catch { return p; } };
// the engine on its own: no project content (its starter pack is the content)
const SOLO = real(PROJECT) === real(ENGINE);
const CONTENT = [...Object.values(config.content || {}), "content", "scenes"].map((d) => real(join(PROJECT, d)).replace(/\\/g, "/") + "/");

/** The workshops' API inside Vite's server. */
function workshopsApi() {
  return {
    name: "workshops-api",
    async configureServer(server) {
      const { handle, describe } = await import("../workshops/api.mjs");
      server.middlewares.use(async (req, res, next) => { if (!(await handle(req, res))) next(); });
      server.httpServer?.once("listening", () => console.log(`  🎬 Scene editor for ${PROJECT}\n     ${describe()}\n`));
    },
    // the content's data files (an asset, its library's index.js…) are saved as you edit: the editor follows them itself
    // (the live link, /__events) instead of Vite reloading the page
    handleHotUpdate({ file }) {
      const rel = file.replace(/\\/g, "/");
      if (CONTENT.some((d) => rel.startsWith(d)) && /\.json$|\/index\.js$/.test(rel)) return [];
    },
  };
}

export default defineConfig({
  root: HERE,
  plugins: [vue(), workshopsApi()],
  // (where the project is: its own files, pictures, HDRIs, read through Vite's /@fs/)
  define: { __ENGINE_PROJECT__: JSON.stringify(PROJECT.replace(/\\/g, "/")) },
  resolve: {
    alias: [
      { find: /^three$/, replacement: join(THREE, "build", "three.module.js") },
      { find: /^three\/(webgpu|tsl)$/, replacement: join(THREE, "build", "three.$1.js") },
      { find: /^three\/addons\/(.*)$/, replacement: join(THREE, "examples", "jsm", "$1") },
      { find: /^@engine\/(.*)$/, replacement: join(ENGINE, "$1") },
      // the engine by its name (a project's content/index.js imports it): this engine, so a project needs no
      // node_modules of its own to be edited (the desktop app's projects have none)
      { find: /^cat-engine$/, replacement: join(ENGINE, "api", "index.js") },
      { find: /^cat-engine\/(.*)$/, replacement: join(ENGINE, "$1") },
      // catUIX, the controls' design system (packages/catuix): from this engine too, as its package.json exports it
      // what a plugin's frontend may use of the editor (packages/editor-api: useEditor)
      { find: /^@cat-engine\/editor-api$/, replacement: join(ENGINE, "packages", "editor-api", "index.js") },
      { find: /^catuix$/, replacement: join(ENGINE, "packages", "catuix", "src", "index.js") },
      { find: /^catuix\/styles\.css$/, replacement: join(ENGINE, "packages", "catuix", "src", "styles", "index.css") },
      { find: /^catuix\/(icons|color)$/, replacement: join(ENGINE, "packages", "catuix", "src", "$1.js") },
      { find: /^catuix\/components\/(.*)$/, replacement: join(ENGINE, "packages", "catuix", "src", "components", "$1") },
      { find: /^@setup$/, replacement: config.setup ? join(PROJECT, config.setup) : join(ENGINE, "content", "index.js") },
      // the project's own content (content/index.js: the server writes it); the engine on its own: none
      { find: /^@project$/, replacement: SOLO ? join(ENGINE, "content", "index.js") : join(PROJECT, "content", "index.js") },
    ],
    // (one Vue, one Lucide: catUIX's own node_modules, for its stories, would be a second copy)
    dedupe: ["vue", "@lucide/vue"],
  },
  // (EDITOR_NO_OPEN=1: don't open the browser; EDITOR_PORT: on that port and no other, as the desktop app asks)
  server: { port: Number(process.env.EDITOR_PORT) || 5174, strictPort: !!process.env.EDITOR_PORT, host: process.env.EDITOR_PORT ? "127.0.0.1" : undefined, open: !process.env.EDITOR_NO_OPEN, fs: { allow: [PROJECT, ENGINE] } },
  clearScreen: false,
});
