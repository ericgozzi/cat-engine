// Where three.js is installed: in a node_modules next to the engine or above it (the engine installed in a project:
// the project's), the editor's (this repo: npm run editor:install), or the folder you run in. → its folder, or null.
// And the import map a page needs to load the engine without saying where it and three.js are.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ENGINE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** The engine's name, as a page imports it: import { open } from "cat-engine" */
export const NAME = JSON.parse(readFileSync(join(ENGINE, "package.json"), "utf8")).name;

/** Where the engine is, as the project sees it: its node_modules/cat-engine when that's the engine (npm links a
 *  file: dependency, and Node follows the link to the engine's own folder), else the engine's folder. */
export function engineDir(root) {
  const linked = join(root, "node_modules", NAME);
  try { if (realpathSync(linked) === realpathSync(ENGINE)) return linked; } catch { /* not installed there */ }
  return ENGINE;
}

/** { three, engine }: where they are, as URLs (ending in /; no three: the page says) → the imports of an import map */
export function importsFor({ three, engine }) {
  return {
    ...(three ? { three: `${three}build/three.module.js`, "three/webgpu": `${three}build/three.webgpu.js`, "three/tsl": `${three}build/three.tsl.js`, "three/addons/": `${three}examples/jsm/` } : {}),
    [NAME]: `${engine}api/index.js`, [`${NAME}/`]: engine,
  };
}
/** A page with those imports: added to its own import map (what the page says itself stays), or in a new one */
export function withImportMap(html, imports) {
  const own = /(<script[^>]*type=["']?importmap["']?[^>]*>)([\s\S]*?)(<\/script>)/i.exec(html);
  if (own) {
    let map;
    try { map = JSON.parse(own[2]); } catch { return html; }   // (not ours to fix)
    const all = { ...imports, ...map.imports };
    // a page with three of its own (a CDN's): three/webgpu and three/tsl from the same place, or not at all (one
    // three.core.js for both: engine/core/renderer.js falls back to the WebGLRenderer without them)
    if (map.imports?.three) for (const k of ["three/webgpu", "three/tsl"]) {
      if (map.imports[k]) continue;
      all[k] = /three\.module(\.min)?\.js$/.test(map.imports.three) ? map.imports.three.replace(/three\.module(\.min)?\.js$/, `three.${k.slice(6)}$1.js`) : undefined;
      if (!all[k]) delete all[k];
    }
    if (Object.keys(all).length === Object.keys(map.imports || {}).length) return html;
    return html.slice(0, own.index) + own[1] + JSON.stringify({ ...map, imports: all }) + own[3] + html.slice(own.index + own[0].length);
  }
  const tag = `<script type="importmap">${JSON.stringify({ imports })}</script>`;
  const head = /<head[^>]*>/i.exec(html);
  return head ? html.slice(0, head.index + head[0].length) + "\n" + tag + html.slice(head.index + head[0].length) : tag + "\n" + html;
}

export function threeDir() {
  const starts = [join(ENGINE, "editor"), process.env.ENGINE_PROJECT || process.cwd(), join(process.cwd(), "tests")];
  for (const start of starts) {
    for (let dir = start; ; dir = dirname(dir)) {
      const three = join(dir, "node_modules", "three");
      if (existsSync(join(three, "build", "three.module.js"))) return three;
      if (dirname(dir) === dir) break;
    }
  }
  return null;
}
