// The start screen (start.html): recent projects, a new one, a folder to open. It asks the app through preload.cjs.
// Icons: Lucide's (ISC), as SVG.
const ICONS = {"folder-open":"<path d=\"m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2\"/>","folder-plus":"<path d=\"M12 10v6\"/><path d=\"M9 13h6\"/><path d=\"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z\"/>","x":"<path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/>","cat":"<path d=\"M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z\"/><path d=\"M8 14v.5\"/><path d=\"M16 14v.5\"/><path d=\"M11.25 16.25h1.5L12 17l-.75-.75Z\"/>","clapperboard":"<path d=\"m12.296 3.464 3.02 3.956\"/><path d=\"M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z\"/><path d=\"M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/><path d=\"m6.18 5.276 3.1 3.899\"/>","folder":"<path d=\"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z\"/>"}
;
const svg = (name, size = 22) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ""}</svg>`;
for (const el of document.querySelectorAll("[data-icon]")) el.innerHTML = svg(el.dataset.icon, el.classList.contains("logo") ? 30 : 22);

const ago = (t) => {
  const s = (Date.now() - t) / 1000;
  return s < 90 ? "just now" : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

async function show() {
  const { version, recent } = await window.catEngine.info();
  document.getElementById("version").textContent = version;
  const ul = document.getElementById("recent");
  ul.innerHTML = recent.map((r, i) => `<li data-i="${i}" title="${esc(r.folder)}">
      <span class="badge">${r.badge?.emoji ? esc(r.badge.emoji) : svg(ICONS[r.badge?.icon] ? r.badge.icon : "clapperboard", 18)}</span>
      <span class="what"><b>${esc(r.name)}</b><small>${r.scenes} scene${r.scenes === 1 ? "" : "s"}${r.label ? ` · ${esc(r.label)}` : ""} · ${esc(r.folder)}</small></span>
      <span class="when">${ago(r.opened)}</span>
      <button class="tool" data-reveal="${i}" title="Show the folder">${svg("folder", 15)}</button>
      <button class="tool" data-forget="${i}" title="Take it off the list (the folder stays)">${svg("x", 15)}</button>
    </li>`).join("");
  ul.hidden = !recent.length;
  document.getElementById("none").hidden = !!recent.length;
  ul.onclick = (e) => {
    const r = recent[e.target.closest("[data-i]")?.dataset.i];
    if (!r) return;
    if (e.target.closest("[data-forget]")) return window.catEngine.forget(r.folder).then(show);
    if (e.target.closest("[data-reveal]")) return window.catEngine.reveal(r.folder);
    window.catEngine.open(r.folder);
  };
}
document.getElementById("new").onclick = () => window.catEngine.newProject();
document.getElementById("open").onclick = () => window.catEngine.openFolder();
document.getElementById("docs").onclick = () => window.catEngine.docs();
// a folder dropped on the window: opened
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer.files[0], path = f && window.catEngine.pathOf(f); if (path) window.catEngine.open(path); });
show();
// the window's bar (main.mjs: none of its own): the menu behind the cat
const logo = document.querySelector(".logo");
logo.title = "The menu: projects, windows, the docs";
logo.onclick = () => { const r = logo.getBoundingClientRect(); window.catEngine.menu?.(r.left, r.bottom + 4); };
