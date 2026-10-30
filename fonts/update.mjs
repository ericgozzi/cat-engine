// The bundled emoji font and the editor's list of emojis, made again (a newer Noto, a newer Unicode):
//   npm pack emojibase-data   (somewhere else), unpack it, then
//   node fonts/update.mjs <emojibase-data's package folder>
// It writes fonts/noto-color-emoji/ (Google's Noto Color Emoji as Google Fonts serves it, in pieces: a page only loads
// the pieces its emojis are in. Twice: color/ in vector colour (COLRv1: Chrome, Edge, Firefox), safari/ for Safari,
// which hasn't got that), fonts/emoji.css (the font, for a page) and editor/src/emojis.json (what the editor's emoji
// picker shows: only what the font draws).
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const [dataPkg] = process.argv.slice(2);
if (!dataPkg) { console.log("node fonts/update.mjs <emojibase-data folder>"); process.exit(1); }

// ── the font: Google Fonts' pieces, each with the characters it has (unicode-range), as each browser gets them ──
const CSS = "https://fonts.googleapis.com/css2?family=Noto+Color+Emoji";
const AS = {
  color: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
  safari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15",
};
const facesFor = async (ua) => [...(await (await fetch(CSS, { headers: { "user-agent": ua } })).text()).matchAll(/src: url\(([^)]+)\)[^;]*;\s*unicode-range: ([^;]+);/g)].map(([, url, range]) => ({ url, range }));
const sets = { color: await facesFor(AS.color), safari: await facesFor(AS.safari) };
if (!sets.color.length || sets.color.map((f) => f.range).join() !== sets.safari.map((f) => f.range).join()) throw new Error("Google Fonts' pieces aren't the same for both: look at them by hand");
const OUT = join(HERE, "noto-color-emoji");
for (const [k, faces] of Object.entries(sets)) {
  rmSync(join(OUT, k), { recursive: true, force: true });
  mkdirSync(join(OUT, k), { recursive: true });
  for (const [n, f] of faces.entries()) writeFileSync(join(OUT, k, `${n}.woff2`), Buffer.from(await (await fetch(f.url)).arrayBuffer()));
}
const faces = sets.color;
const version = /\/v(\d+)\//.exec(faces[0].url)?.[1];
writeFileSync(join(HERE, "emoji.css"), `/* Google's Noto Color Emoji (SIL Open Font License: noto-color-emoji/LICENSE), as Google Fonts serves it (v${version};
   fonts/update.mjs). In pieces: a page loads only the ones its emojis are in. Vector colour (COLRv1) where the browser
   has it, else Safari's. */
${faces.map((f, n) => `@font-face {
  font-family: "Noto Color Emoji";
  font-display: swap;
  src: url("noto-color-emoji/color/${n}.woff2") format("woff2") tech(color-COLRv1), url("noto-color-emoji/safari/${n}.woff2") format("woff2");
  unicode-range: ${f.range};
}`).join("\n")}
`);

// ── the list: by group, in Unicode's order, each [emoji, its name, words to find it by]; none the font hasn't got ──
const ranges = faces.flatMap((f) => f.range.split(",").map((r) => r.trim().slice(2).split("-").map((h) => parseInt(h, 16))).map(([a, b = a]) => [a, b]));
const drawn = (c) => ranges.some(([a, b]) => c >= a && c <= b);
const joiner = (c) => c === 0x200d || c === 0xfe0f || c === 0x20e3 || (c >= 0x1f3fb && c <= 0x1f3ff) || (c >= 0xe0020 && c <= 0xe007f);
const GROUPS = [["Smileys", "😀"], ["People", "👋"], null, ["Animals & nature", "🐻"], ["Food & drink", "🍎"], ["Travel & places", "🏠"], ["Activities", "⚽"], ["Objects", "💡"], ["Symbols", "❤️"], ["Flags", "🏳️"]];
const data = JSON.parse(readFileSync(join(dataPkg, "en", "data.json"), "utf8"));
const groups = GROUPS.map((g) => g && { label: g[0], icon: g[1], list: [] });
let left = 0;
for (const e of [...data].sort((a, b) => a.order - b.order)) {
  const g = groups[e.group];
  if (!g) continue;
  if (![...e.emoji].map((c) => c.codePointAt(0)).filter((c) => !joiner(c)).every(drawn)) { left++; continue; }
  const words = [...new Set((e.tags || []).filter((t) => !e.label.includes(t)))].join(" ");
  g.list.push(words ? [e.emoji, e.label, words] : [e.emoji, e.label]);
}
writeFileSync(join(HERE, "..", "editor", "src", "emojis.json"), JSON.stringify(groups.filter(Boolean)));
console.log(`${faces.length} pieces of the font (twice) · ${groups.filter(Boolean).reduce((n, g) => n + g.list.length, 0)} emojis in the list (${left} the font hasn't got, left out)`);
