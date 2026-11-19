// The editor's icons: Lucide's (https://lucide.dev), by name ("folder-open", "brick-wall"). Any of Lucide's names works
// (a user's badge can be any of them); a few short names of our own stand for longer ones (ALIAS).
// In the editor's strings an icon is written :name: — ":folder-open: Browse", "pick it, then :hammer: Bake" — and drawn
// by Label.vue; where only text can go (a tooltip, a <select>'s option) plainLabel() leaves it out.
// Emoji are the users' own (a scene's, an asset's badge, words in a speech bubble): shown as they are, never as icons.
import { h, render } from "vue";
import * as LUCIDE from "@lucide/vue";

/** Our short names → Lucide's. */
export const ALIAS = {
  stairs: "chart-no-axes-column-increasing", help: "circle-help", flask: "flask-conical", flower: "flower-2",
  script: "scroll-text", message: "message-circle", person: "person-standing", pool: "waves-ladder", tree: "tree-deciduous",
  warning: "triangle-alert", wand: "wand-sparkles", waves: "waves-horizontal", grid: "grid-3x3", sliders: "sliders-horizontal",
  columns: "columns-3", rectangle: "rectangle-horizontal", redo: "redo-2", undo: "undo-2", maximize: "maximize-2",
};
const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const pascal = (n) => n.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
/** All of Lucide's icons, by name (the badge picker's list): "Grid3x3" → "grid-3x3". */
export const ICON_NAMES = Object.keys(LUCIDE.icons || {})
  .map((k) => k.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z])([A-Z][a-z])/g, "$1-$2").replace(/([a-z])(\d)/g, "$1-$2").toLowerCase())
  .filter((n) => LUCIDE[pascal(n)]).sort();
/** The icon of each kind of file (a thing without a badge of its own shows its kind's). */
export const KIND_ICON = { scene: "clapperboard", asset: "box", material: "palette", character: "cat", move: "person-standing",
  script: "script", mesh: "shapes", world: "earth", island: "tree-palm" };
/** Is it the name of an icon (rather than an emoji or a word)? */
export const isIconName = (key) => typeof key === "string" && NAME.test(key) && key !== "icon" && !!LUCIDE[pascal(ALIAS[key] || key)];
/** The icon's component for a name (or null: not an icon; an emoji, say, shown as it is). */
export const iconFor = (key) => (isIconName(key) ? LUCIDE[pascal(ALIAS[key] || key)] : null);

// :name: in a string (the name an icon's), with the one space after it when it starts the string
const CODE = /:([a-z][a-z0-9]*(?:-[a-z0-9]+)*):/g;
// a label's first character(s) when they're an emoji (a user's own label: "🦊 Fox")
const LEAD = /^\s*(\p{Extended_Pictographic}️?(?:‍\p{Extended_Pictographic}️?)*)\s+/u;

/**
 * A label → its pieces: ":folder-open: Browse" → [{ icon: "folder-open" }, { text: "Browse" }];
 * "pick it, then :hammer: Bake" → [{ text: "pick it, then " }, { icon: "hammer" }, { text: " Bake" }];
 * a user's "🦊 Fox" → [{ emoji: "🦊" }, { text: "Fox" }].
 */
export function labelParts(label) {
  let s = String(label ?? "");
  const out = [];
  const lead = s.match(LEAD);
  if (lead) { out.push({ emoji: lead[1] }); s = s.slice(lead[0].length); }
  let at = 0;
  for (const m of s.matchAll(CODE)) {
    if (!isIconName(m[1])) continue;
    if (m.index > at) out.push({ text: s.slice(at, m.index) });
    out.push({ icon: m[1] });
    at = m.index + m[0].length;
    if (m.index === 0 && s[at] === " ") at++;   // (the gap after a leading icon is the label's own)
  }
  if (at < s.length) out.push({ text: s.slice(at) });
  return out;
}
/** A label's leading icon (a name) or emoji, and the rest: ":folder-open: Browse" → { icon: "folder-open", text: "Browse" }. */
export function splitLabel(label) {
  const parts = labelParts(label), first = parts[0];
  const head = first && !("text" in first) ? first : null;
  return { icon: head?.icon || null, emoji: head?.emoji || null, text: plainLabel(label) };
}
/** An icon as SVG markup, for the bits of the editor written as HTML (the plan's labels in the view): "ruler" → "<svg…>". */
const svgs = new Map();
export function iconSvg(name, size = 12) {
  const key = `${name}:${size}`;
  if (!svgs.has(key)) {
    const box = document.createElement("div"), C = iconFor(name);
    if (C) render(h(C, { size, strokeWidth: 1.75, style: "vertical-align: -2px" }), box);
    svgs.set(key, box.innerHTML);
    render(null, box);
  }
  return svgs.get(key);
}
/** A label as plain text, for where only text can go (a tooltip, an option): ":folder-open: Browse…" → "Browse…". */
export const plainLabel = (label) => labelParts(label).filter((p) => "text" in p).map((p) => p.text).join("").replace(/\s{2,}/g, " ").trim();
