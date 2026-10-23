// Lets Node load the engine as a page does (npm test): "three" and "three/addons/" (a page's import map) come from
// node_modules (the editor's, after npm run editor:install, or the project's), and a pretend DOM is just enough to build
// scenes: canvases (drawn textures, text) draw nothing, pictures never load. node --import ./engine/test/three.mjs …
import { registerHooks } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { join } from "node:path";

const where = [fileURLToPath(new URL("../editor/", import.meta.url)), process.cwd(), join(process.cwd(), "tests")];
const three = where.map((dir) => join(dir, "node_modules/three")).find((dir) => existsSync(join(dir, "build/three.module.js")));
if (!three) throw new Error("three.js isn't installed: npm run editor:install");
const url = (p) => pathToFileURL(join(three, p)).href;

registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "three") return { url: url("build/three.module.js"), shortCircuit: true };
    if (spec.startsWith("three/addons/")) return { url: url("examples/jsm/" + spec.slice(13)), shortCircuit: true };
    return next(spec, ctx);
  },
});

const ctx2d = new Proxy({}, {
  get: (o, k) => k in o ? o[k] : k === "measureText" ? () => ({ width: 10 })
    : /^create(Linear|Radial)?(Gradient|Pattern)$/.test(k) ? () => ({ addColorStop() {} })
    : k === "getImageData" || k === "createImageData" ? (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : () => {},
  set: (o, k, v) => { o[k] = v; return true; },
});
const element = (tag) => ({
  tagName: tag.toUpperCase(), style: {}, width: 1, height: 1, getContext: () => ctx2d, toDataURL: () => "data:,",
  addEventListener() {}, removeEventListener() {}, setAttribute() {}, appendChild() {}, remove() {},
});
globalThis.document ??= { createElement: element, createElementNS: (ns, tag) => element(tag), body: element("body") };
globalThis.window ??= globalThis;
globalThis.devicePixelRatio ??= 1;
