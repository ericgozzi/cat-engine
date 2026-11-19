// A badge: the little picture of one of your things (a scene, an asset, a material, a character, an animation, a
// script, a mesh) in the editor's lists and tabs: an emoji or an icon (one of Lucide's, by name: https://lucide.dev).
//   badge: { emoji: "🦊" }   or   badge: { icon: "flame" }
// Without one, the editor shows the icon of its kind (a scene's clapperboard…). An older file's emoji: "🦊" reads as
// badge: { emoji: "🦊" }; the editor writes it as a badge the next time it saves the file (upgradeBadge).
// The engine's own lists (the shapes, the script boxes, the kinds of road…) say icon: "box" the same way.

/** A thing's badge → { emoji } | { icon } | null (none). Takes a file's data or a list's entry. */
export function badgeOf(x) {
  if (!x || typeof x !== "object") return null;
  const b = x.badge;
  if (b && typeof b === "object") {
    if (typeof b.emoji === "string" && b.emoji) return { emoji: b.emoji };
    if (typeof b.icon === "string" && b.icon) return { icon: b.icon };
  }
  if (typeof b === "string" && b) return { emoji: b };
  if (typeof x.emoji === "string" && x.emoji) return { emoji: x.emoji };
  if (typeof x.icon === "string" && x.icon) return { icon: x.icon };
  return null;
}

/** Where only text can go (a page's title, a plain menu): the badge's emoji, or "" (an icon, or none). */
export const badgeText = (x) => badgeOf(x)?.emoji || "";

/**
 * A file's data with an older emoji: "🦊" as badge: { emoji: "🦊" } instead (in its place, the other settings in
 * their order). Changes the object itself (and gives it back); one without an emoji: as it was.
 */
export function upgradeBadge(json) {
  if (!json || typeof json !== "object" || !("emoji" in json)) return json;
  const badge = json.badge ?? (json.emoji ? { emoji: String(json.emoji) } : undefined);
  const entries = Object.entries(json).filter(([k]) => k !== "badge").map(([k, v]) => (k === "emoji" ? ["badge", badge] : [k, v]));
  for (const k of Object.keys(json)) delete json[k];
  for (const [k, v] of entries) if (v !== undefined) json[k] = v;
  return json;
}

/** A badge as it's written in a file: an emoji or an icon's name → { emoji } | { icon }; "" / null → undefined (none). */
export function badgeFrom(value) {
  if (!value) return undefined;
  if (typeof value === "object") return badgeOf({ badge: value }) || undefined;
  return /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(value) ? { icon: value } : { emoji: String(value) };
}
