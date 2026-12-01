// Both themes say every token: a control that reads one looks right in Graphite and in Storybook alike (a token only
// one theme sets would fall back to the other's, or to nothing, in the one that forgot it).
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const SRC = join(import.meta.dirname, "..", "src");
const read = (p) => readFileSync(join(SRC, p), "utf8");
// (the same in both themes, so only :root says them: the fonts)
const SHARED = ["--mono", "--emoji"];
const tokens = read("styles/tokens.css").replace(/\/\*[\s\S]*?\*\//g, "");
const block = (selector) => {
  const i = tokens.indexOf(selector + " {");
  if (i < 0) throw new Error(`no ${selector} block`);
  return tokens.slice(i, tokens.indexOf("}", i));
};
const names = (css) => new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
const light = names(block(":root")), dark = names(block(':root[data-theme="dark"]'));

describe("the themes", () => {
  it("Graphite sets every token Storybook does, and no other", () => {
    expect([...light].filter((n) => !dark.has(n) && !SHARED.includes(n))).toEqual([]);
    expect([...dark].filter((n) => !light.has(n))).toEqual([]);
  });
  it("every token the controls and the plain elements read is in the themes", () => {
    const css = [read("styles/base.css"), ...readdirSync(join(SRC, "components")).map((f) => read(join("components", f)))].join("\n");
    // (a component's own tokens, set where they're used, as --fill, aren't the themes')
    const own = new Set([...names(css), ...[...css.matchAll(/'(--[\w-]+)'\s*:/g)].map((m) => m[1])]);   // (or in a template's :style)
    const used = [...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]);
    const missing = [...new Set(used)].filter((n) => !light.has(n) && !own.has(n));
    expect(missing).toEqual([]);
  });
});
