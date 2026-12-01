// Makes workshops/icons.js: the Lucide icons (https://lucide.dev) the workshops draw, as SVG markup, so the workshops'
// plain pages need no bundler. Run it after a workshop (or one of the engine's lists they show) names a new icon:
//   node workshops/make-icons.mjs
// It takes every :name: written in the workshops' files, every icon: "name" in them and in the engine's lists
// (core/parts.js, scene/data.js, packages/fences/index.js), and a few the pages use by name.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";
import * as L from "@lucide/vue";

const HERE = new URL("./", import.meta.url), ROOT = new URL("../", import.meta.url);
const ALIAS = { stairs: "chart-no-axes-column-increasing", help: "circle-help", flask: "flask-conical", flower: "flower-2", script: "scroll-text",
  message: "message-circle", person: "person-standing", pool: "waves-ladder", tree: "tree-deciduous", warning: "triangle-alert", wand: "wand-sparkles",
  waves: "waves-horizontal", grid: "grid-3x3", sliders: "sliders-horizontal", columns: "columns-3", rectangle: "rectangle-horizontal", redo: "redo-2",
  undo: "undo-2", maximize: "maximize-2" };
const pascal = (n) => n.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
const NAMES = new Set(["circle", "heart", "smile", "user", "box", "shapes", "drama", "tree-palm", "puzzle", "chevron-left", "chevron-right", "warning"]);
const files = [...readdirSync(HERE).filter((f) => /\.(js|html)$/.test(f) && f !== "icons.js").map((f) => new URL(f, HERE)),
  ...["core/parts.js", "scene/data.js", "packages/fences/index.js", "core/materials.js"].map((f) => new URL(f, ROOT))];
for (const f of files) {
  const s = readFileSync(f, "utf8");
  for (const m of s.matchAll(/:([a-z][a-z0-9]*(?:-[a-z0-9]+)*):/g)) NAMES.add(m[1]);
  for (const m of s.matchAll(/icon: "([a-z][a-z0-9-]*)"/g)) NAMES.add(m[1]);
}
const out = {};
for (const n of [...NAMES].sort()) {
  const C = L[pascal(ALIAS[n] || n)];
  if (!C || n === "icon") continue;
  const svg = await renderToString(createSSRApp({ render: () => h(C, { size: 24, strokeWidth: 1.75 }) }));
  out[n] = svg.replace(/^<svg[^>]*>|<\/svg>$/g, "").replace(/<!--[^>]*-->/g, "");
}
writeFileSync(new URL("icons.js", HERE), `// Made by make-icons.mjs (don't edit by hand): the Lucide icons (ISC licence) the workshops draw, by name → what's
// inside their <svg>. common.js draws them: icon(name, size) → "<svg…>", and any :name: in the page's text.
export const ICONS = ${JSON.stringify(out, null, 0).replace(/","/g, '",\n  "')};
export const icon = (name, size = 14) => ICONS[name]
  ? \`<svg class="icon" xmlns="http://www.w3.org/2000/svg" width="\${size}" height="\${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\${ICONS[name]}</svg>\`
  : "";
`);
console.log(`workshops/icons.js: ${Object.keys(out).length} icons`);
