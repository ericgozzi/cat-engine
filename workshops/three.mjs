// Where three.js is installed: in a node_modules next to the engine or above it (the engine installed in a project:
// the project's), the editor's (this repo: npm run editor:install), or the folder you run in. → its folder, or null.
// And the import map a page needs to load the engine without saying where it and three.js are.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ENGINE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** The engine's name, as a page imports it: import { open } from "cat-engine" */
export const NAME = JSON.parse(readFileSync(join(ENGINE, "package.json"), "utf8")).name;

/** { three, engine }: where they are, as URLs (ending in /) → the imports of an import map */
export function importsFor({ three, engine }) {
  return {
    three: `${three}build/three.module.js`, "three/addons/": `${three}examples/jsm/`,
    [NAME]: `${engine}api/index.js`, [`${NAME}/`]: engine,
  };
}
/** A page with that import map in it (a page with its own is left as it is) */
export function withImportMap(html, imports) {
  if (/<script[^>]*type=["']?importmap/i.test(html)) return html;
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
