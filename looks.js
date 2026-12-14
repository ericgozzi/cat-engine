// What a character looks like: { animal, fur, top, topColor, pants, pantsColor, hat, acc, hatColor?, accs?, accColors? },
// each an id of the
// wardrobe (engine/registry.js; the starter pack's items are in engine/content/wardrobe/, guide: its README.md).
// This file makes any look valid. No three.js here: the items' build code only runs when
// engine/characters/character.js calls it, so a look editor can use this before the 3D has loaded.
import { ANIMALS, TOPS, TROUSERS, HATS, EXTRAS, TOP_COLORS, PANTS_COLORS, EXTRA_FURS, CAST, LOOKS } from "./registry.js";

// Each item: { id, emoji, label, … }. sleeves: "long" | "short" | "none" (tops). fun = a costume: the cast and
// guests wear it, the islands' locals never do. tall = a hat that sticks up (round avatars zoom out a little,
// a group photo puts them at the back).
export { ANIMALS, TOPS, HATS, TOP_COLORS, PANTS_COLORS, EXTRA_FURS };
export const PANTS = TROUSERS;
export const ACCS = EXTRAS;

export const hatOf = (id) => HATS.find((h) => h.id === id) || HATS[0];
export const accOf = (id) => ACCS.find((x) => x.id === id) || ACCS[0];

// ── Extras: several at once. look.acc is the first (what older looks have), look.accs the others. An extra with a
// `slot` ("eyes", "nose", "mouth", "back", "hand", "hands", "scarf", "tie") is the only one there: two pairs of glasses
// don't go on one face. Without one (a necklace, tinsel, fairy lights…) it layers with anything. ──
export const MAX_EXTRAS = 4;
/** The extras a look wears, in order (none: []). */
export const wornExtras = (l) => [l?.acc, ...(Array.isArray(l?.accs) ? l.accs : [])].filter((id) => id && id !== "none");
/** The extras, with this one put on (what's in its slot comes off; past MAX_EXTRAS the oldest goes) or taken off. */
export function toggleExtra(l, id) {
  let list = wornExtras(l);
  if (list.includes(id)) list = list.filter((x) => x !== id);
  else if (id !== "none") {
    const slot = accOf(id).slot;
    list = [...list.filter((x) => !slot || accOf(x).slot !== slot), id].slice(-MAX_EXTRAS);
  } else list = [];
  return { acc: list[0] || "none", accs: list.slice(1) };
}
/** An item's colour: the one chosen if it's one of its own `colors` (or any colour), else its first (as it was made). */
export const itemColor = (item, chosen) => (item?.colors ? (hexOk(chosen) ? chosen : item.colors[0]) : null);
const hexOk = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
export const animalOf = (id) => ANIMALS.find((a) => a.id === id) || ANIMALS[0];

// the look a kind starts from: its own (the cast's), over everyone's default, over the first of everything
function baseOf(kind) {
  const a = ANIMALS[0];
  const first = { animal: a?.id, fur: a?.furs?.[0], top: TOPS[0]?.id, topColor: TOP_COLORS[0] || "#3D6FC4", pants: TROUSERS[0]?.id, pantsColor: PANTS_COLORS[0] || "#5A6170", hat: "none", acc: "none" };
  const own = CAST[kind]?.look;
  const b = { ...first, ...LOOKS.defaultLook, ...own };
  // a cast member of another animal, without its own fur: that animal's first fur
  if (own?.animal && !own.fur) b.fur = ANIMALS.find((x) => x.id === own.animal)?.furs?.[0] || b.fur;
  return b;
}

/** A complete, valid look: missing / unknown fields fall back to the default for `kind` (a cast member or anyone). */
export function normalizeLook(look, kind) {
  const base = baseOf(kind);
  const l = { ...base, ...(look || {}) };
  if (!ANIMALS.some((a) => a.id === l.animal)) l.animal = base.animal;
  if (look?.animal && look.animal !== base.animal && !look.fur) l.fur = animalOf(l.animal).furs[0];
  const hex = (c, d) => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c : d);
  l.fur = hex(l.fur, animalOf(l.animal).furs[0]);
  l.topColor = hex(l.topColor, base.topColor);
  l.pantsColor = hex(l.pantsColor, base.pantsColor);
  if (!TOPS.some((t) => t.id === l.top)) l.top = base.top;
  if (!PANTS.some((t) => t.id === l.pants)) l.pants = base.pants;
  if (!HATS.some((t) => t.id === l.hat)) l.hat = "none";
  // the extras: known ones, once each, one per slot (the first wins), at most MAX_EXTRAS
  const worn = [], slots = new Set();
  for (const id of wornExtras(l)) {
    const it = ACCS.find((t) => t.id === id);
    if (!it || worn.includes(id) || (it.slot && slots.has(it.slot)) || worn.length >= MAX_EXTRAS) continue;
    worn.push(id);
    if (it.slot) slots.add(it.slot);
  }
  // their colours: only for what's worn and has colours to choose from
  const accColors = {};
  for (const id of worn) if (accOf(id).colors && hexOk(l.accColors?.[id])) accColors[id] = l.accColors[id];
  // (hatColor: a hat in that colour, a costume's or one of the hat's own colours; most looks have none, and then there's
  // no such field. Same for accs and accColors: a look with one extra and no colours is as it always was)
  return { animal: l.animal, fur: l.fur, top: l.top, topColor: l.topColor, pants: l.pants, pantsColor: l.pantsColor, hat: l.hat, acc: worn[0] || "none",
    ...(hex(l.hatColor) && l.hat !== "none" ? { hatColor: l.hatColor } : {}), ...(worn.length > 1 ? { accs: worn.slice(1) } : {}), ...(Object.keys(accColors).length ? { accColors } : {}) };
}
export const defaultLook = (kind) => normalizeLook(null, kind);
export const lookKey = (l) => [l.animal, l.fur, l.top, l.topColor, l.pants, l.pantsColor, l.hat, l.acc, l.hatColor || "",
  (l.accs || []).join(","), Object.entries(l.accColors || {}).sort().map((x) => x.join(":")).join(",")].join("|");

const pick = (a) => a[Math.floor(Math.random() * a.length)];
/** A random outfit (the 🎲 button). Keeps the animal when one is given. */
export function randomLook(animal) {
  const a = animal ? animalOf(animal) : pick(ANIMALS);
  return normalizeLook({
    animal: a.id, fur: pick(a.furs), top: pick(TOPS).id, topColor: pick(TOP_COLORS), pants: pick(PANTS).id,
    pantsColor: pick(PANTS_COLORS), hat: Math.random() < 0.5 ? "none" : pick(HATS).id, acc: Math.random() < 0.6 ? "none" : pick(ACCS).id,
  });
}
