// Shared by the workshops (engine/workshops/*.html, and a project's own, like this app's dev/house.html): the
// project's settings (engine.config.json), the engine loaded fresh, the menu at the top, the live link to
// engine/server.mjs, the status pill and error box, and "which line made this?": every object added to the scene
// remembers the first line of code in the watched folders that led to it (userData.src = "scenes/islands/swim.json:23"),
// so a click can open exactly that line.

import { icon } from "./icons.js";
import { badgeOf } from "../core/badge.js";
export { icon };

const $ = (s) => document.querySelector(s);
/**
 * A thing's badge (engine/core/badge.js) as the workshops write it in their text: its emoji, or its icon as :name:
 * (drawn as the icon, see below); none: the fallback icon's.
 */
export const pic = (x, fallback = "") => { const b = badgeOf(x); return b?.emoji || (b?.icon || fallback ? `:${b?.icon || fallback}:` : ""); };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function status(ok, text) { const s = $("#status"); s.className = ok ? "ok" : "off"; s.textContent = text; }
export function showError(title, e) {
  const msg = typeof e === "string" ? e
    : `${e?.message || e}\n\n${(e?.stack || "").split("\n").filter((l) => /\/__v\d+\/|https?:/.test(l)).slice(0, 8).join("\n").replace(/https?:\/\/[^/]+\/__v\d+\//g, "")}`;
  $("#error").innerHTML = `<b>:warning: ${esc(title)}</b>${esc(msg.trim())}\n\n<span style="color:#5B6070">What's on screen is the last version that worked. Fix it and save again.</span>`;
  $("#error").hidden = false;
  status(false, "Error · see below");
}
export const hideError = () => { $("#error").hidden = true; };

// ── The project: engine.config.json, as the server read it (with its defaults filled in) ──
// { engine: "engine", setup: "js/…" | null, project: "content/index.js" | null (the engine on its own), content: { wardrobe,
//   moves, assets, meshes, islands }, workshops: [{ badge, label, page }], cast: [{ id, badge, label, look? }] }: where each
//   kind of content lives (folders from the project's root; a starter pack's thing saved there becomes yours), what to
//   load with the engine, the project's own workshops, the two people on the islands.
const CFG = await fetch("/__config", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
export const config = CFG || { engine: "engine", setup: null, content: {}, workshops: [], cast: [{ id: "one", badge: { icon: "circle" }, label: "The first one" }, { id: "two", badge: { icon: "heart" }, label: "The second one" }] };
/** Where a kind of content lives ("moves" → "engine/content/moves"), and a file of it. */
export const dirOf = (kind) => config.content[kind] || `${config.engine}/content/${kind}`;
export const fileIn = (kind, name) => `${dirOf(kind)}/${name}`;
/**
 * The engine, fresh: every module at /__v<v>/… (the server serves the same files there, so each save gets new
 * copies), with the project's setup (its own content, its cast) registered too. → the engine's exports (engine/index.js)
 */
export async function loadEngine(v) {
  const [E] = await Promise.all([import(`/__v${v}/${config.engine}/index.js`), config.setup ? import(`/__v${v}/${config.setup}`) : null,
    config.project ? import(`/__v${v}/${config.project}`) : null]);
  return E;
}
/** A module of the project, fresh (version v): "scenes/islands/index.js" → its exports */
export const loadFile = (v, file) => import(`/__v${v}/${file}`);

// ── The menu at the top: the engine's workshops, then the project's own (engine.config.json "workshops") ──
const OWN = [
  { icon: "drama", label: "Characters", page: "characters.html" }, { icon: "tree-palm", label: "Islands", page: "islands.html" },
  { icon: "puzzle", label: "Assets", page: "assets.html" },   // (animations: the editor, npm run editor → :music: Moves)
];
function menu() {
  const nav = document.querySelector("aside nav");
  if (!nav) return;
  const here = location.pathname;
  const pages = [...OWN.map((w) => ({ ...w, href: `/${config.engine}/workshops/${w.page}` })), ...config.workshops.map((w) => ({ ...w, href: `/${w.page}` }))];
  nav.innerHTML = pages.map((w) => `<a href="${esc(w.href)}"${here === w.href ? ' class="on"' : ""}>${esc(pic(w))} ${esc(w.label)}</a>`).join("");
  // where the content is: <code data-dir="moves"></code> → the project's folder
  for (const el of document.querySelectorAll("[data-dir]")) el.textContent = dirOf(el.dataset.dir) + (el.dataset.file ? `/${el.dataset.file}` : "/");
}
if (typeof document !== "undefined") menu();

// ── Icons: any :name: in the page's text is drawn as that icon (icons.js); in a <select>'s options and in tooltips,
// where only text goes, it's left out. Pages write their labels the editor's way (":trash: Delete").
const CODE = /:([a-z][a-z0-9]*(?:-[a-z0-9]+)*):\s?/g;
function drawIcons(root) {
  if (root.nodeType === 3) { if (root.parentNode) drawIcons(root.parentNode); return; }
  const texts = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) if (n.nodeValue.includes(":")) texts.push(n);
  for (const n of texts) {
    const v = n.nodeValue, el = n.parentElement;
    if (!el || !/:[a-z][a-z0-9-]*:/.test(v) || el.closest("script, style, textarea, pre, code")) continue;
    if (el.closest("option, title")) { n.nodeValue = v.replace(CODE, (m, name) => (icon(name) ? "" : m)); continue; }
    const html = esc(v).replace(CODE, (m, name) => icon(name) || m);
    if (html === esc(v)) continue;
    const span = document.createElement("span");
    span.innerHTML = html;
    n.replaceWith(...span.childNodes);
  }
  for (const el of root.querySelectorAll?.("[title]") || []) {
    const t = el.getAttribute("title");
    if (/:[a-z][a-z0-9-]*:/.test(t)) el.setAttribute("title", t.replace(CODE, (m, name) => (icon(name) ? "" : m)));
  }
}
if (typeof document !== "undefined" && document.body) {
  drawIcons(document.body);
  new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) drawIcons(n); if (list.some((m) => m.type === "characterData")) drawIcons(document.body); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
}

/** Listen to the server: onSaved(file) after a good save (the page reloads its modules), errors shown here. → { root } */
export function connect(onSaved) {
  const info = { root: "" };
  const es = new EventSource("/__events");
  let first = true;
  es.addEventListener("hello", (e) => {
    info.root = JSON.parse(e.data).root;
    if (first) { first = false; return; }
    onSaved("the server restarted");                 // files may have changed while it was down
  });
  es.addEventListener("change", (e) => {
    const { file, error } = JSON.parse(e.data);
    if (error) return showError(`${file} has a mistake (not loaded)`, error);
    onSaved(file);
  });
  es.addEventListener("page", () => location.reload());
  es.onerror = () => status(false, "Server stopped: run npm run dev again");
  return info;
}

/** A link that opens file:line in VS Code (root = the repo folder, from the server). */
export const vscode = (root, file, line) =>
  `vscode://file/${encodeURI(`${root.replace(/\\/g, "/").replace(/\/$/, "")}/${file}`)}:${line}`;

/** The first line of code in a file matching `match` (not `skip`) that led here: "js/…/file.js:line", or null. */
export function callerIn(match, skip = /\/kit\.js|\/index\.js/) {
  for (const line of (new Error().stack || "").split("\n")) {
    const m = line.match(/(?:https?:\/\/[^/]+)(?:\/__v\d+)?\/([^:)]+\.(?:m?js|json)):(\d+):\d+/);
    if (m && match.test(m[1]) && !skip.test(m[1])) return `${m[1]}:${m[2]}`;
  }
  return null;
}

/**
 * Remember where things are made: while active, every Object3D.add() records the first stack frame in a file
 * matching `match` (but not `skip`) on the added object, as userData.src = "js/…/file.js:line".
 */
export function trackSources(THREE, match, skip) {
  const add = THREE.Object3D.prototype.add;
  THREE.Object3D.prototype.add = function (...objs) {
    const src = callerIn(match, skip);
    if (src) for (const o of objs) if (o && !o.userData.src) o.userData.src = src;
    return add.apply(this, objs);
  };
  return () => { THREE.Object3D.prototype.add = add; };
}
/** The nearest recorded source line for a clicked object (its own, else a parent's). */
export function sourceOf(o) {
  for (let x = o; x; x = x.parent) if (x.userData?.src) return x.userData.src;
  return null;
}
