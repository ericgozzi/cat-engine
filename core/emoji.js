// Emojis are Google's Noto Color Emoji (engine/fonts/), the same on every computer: the engine's text on a canvas (name
// tags, speech bubbles, words on a board) asks for it after the page's own letters. The page gets the font the first
// time there's an emoji to draw; what was drawn before it came is drawn again once it's in.
const PICTURE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
let sheet = null, sheetIn = false;

/** The letters' fonts, then the emoji font (for ctx.font: `600 44px ${withEmoji("'Plus Jakarta Sans', system-ui")}`). */
export const withEmoji = (fonts) => `${fonts}, 'Noto Color Emoji', sans-serif`;

/** Text was just drawn with font (ctx.font) on a canvas: redraw() once its emojis' font is in (no emojis: nothing). */
export function emojiReady(font, text, redraw) {
  if (typeof document === "undefined" || !PICTURE.test(String(text))) return;
  if (sheetIn && document.fonts.check(font, text)) return;   // (it was drawn with them)
  sheet ||= new Promise((done) => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = new URL("../fonts/emoji.css", import.meta.url).href;
    l.onload = l.onerror = () => { sheetIn = true; done(); };
    document.head.append(l);
  });
  sheet.then(() => document.fonts.load(font, text)).then(redraw, () => {});
}
