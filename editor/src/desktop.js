// :monitor: In the desktop app (desktop/preload.cjs: window.catEngine), the window has no title bar of its own: the
// editor's top bar is it. The window's buttons (minimise, maximise, close) are drawn over its top right corner in the
// editor's colours (its theme's ground and ink, again when the theme changes), the top bar moves the window when
// dragged, and the cat at its left opens the app's menu (File, Edit, View, Help). In a browser: nothing.

/** Started once (main.js). */
export function installDesktopFrame() {
  const api = window.catEngine;
  if (!api?.titleBar) return;
  const root = document.documentElement;
  let top = null, sizes = null, last = "";
  const sync = async () => {
    const cs = getComputedStyle(root), get = (k) => cs.getPropertyValue(k).trim();
    const bar = { color: get("--bg"), symbolColor: get("--chrome-ink") || get("--ink"), height: top ? Math.round(top.getBoundingClientRect().bottom) : 40, dark: root.dataset.theme !== "light" };
    const key = JSON.stringify(bar);
    if (key === last) return;
    last = key;
    const ok = await api.titleBar(bar).catch(() => false);
    root.classList.toggle("in-app", !!ok);
  };
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  // (the top bar: when it's there, its height is the buttons')
  const find = () => {
    const t = document.querySelector(".app > .top");
    if (t !== top) { sizes?.disconnect(); top = t; if (t) { sizes = new ResizeObserver(sync); sizes.observe(t); } }
    sync();
  };
  // (till the editor's up; again now and then: a page of its own, settings, is drawn in the same app)
  find();
  for (const ms of [100, 400, 1200, 3000]) setTimeout(find, ms);
  setInterval(() => { if (!top?.isConnected) find(); }, 2000);
}

/** The app's menu, under the cat (its screen position); → false in a browser. */
export function openAppMenu(el) {
  if (!window.catEngine?.menu) return false;
  const r = el.getBoundingClientRect();
  window.catEngine.menu(r.left, r.bottom + 4);
  return true;
}
