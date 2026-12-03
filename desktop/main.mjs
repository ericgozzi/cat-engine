// The Cat engine as an app on your computer (Electron): a start screen (recent projects, New project…, Open folder…),
// then a window per project. A project is just a folder (scenes/, content/, engine.config.json): each window runs the
// editor's own server for its folder (editor/start.mjs, in a process of its own, on a private port of this computer)
// and shows it. The engine is inside the app, so a project needs no node_modules to be edited; `npm run build` in the
// project still makes the website from the npm package. Installed (electron-builder): it updates itself from the
// project's GitHub Releases.
import { app, BrowserWindow, Menu, dialog, ipcMain, shell, screen, nativeTheme } from "electron";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
// the engine: next to the app when installed (resources/engine), else the repository this folder is in
const ENGINE = app.isPackaged ? join(process.resourcesPath, "engine") : resolve(HERE, "..");
const ENGINE_VERSION = JSON.parse(readFileSync(join(ENGINE, "package.json"), "utf8")).version;
if (process.env.CAT_ENGINE_USERDATA) app.setPath("userData", process.env.CAT_ENGINE_USERDATA);   // (the tests: a folder of their own)
const RECENT = () => join(app.getPath("userData"), "recent.json");
const DOCS = "https://github.com/ericgozzi/cat-engine#readme";
const ISSUES = "https://github.com/ericgozzi/cat-engine/issues";

// ── recent projects (the start screen's list, File → Open Recent) ──
function recent() {
  try { return JSON.parse(readFileSync(RECENT(), "utf8")).filter((r) => existsSync(r.folder)); } catch { return []; }
}
function remember(folder) {
  const list = [{ folder, name: projectName(folder), opened: Date.now() }, ...recent().filter((r) => r.folder !== folder)].slice(0, 12);
  mkdirSync(dirname(RECENT()), { recursive: true });
  writeFileSync(RECENT(), JSON.stringify(list, null, 2));
  app.addRecentDocument?.(folder);
  buildMenu();
}
function forget(folder) {
  writeFileSync(RECENT(), JSON.stringify(recent().filter((r) => r.folder !== folder), null, 2));
  buildMenu();
}
const readJson = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };
// (a project's name: its package.json's, unless that's still the one `cat-engine new` gave it; else its folder's)
const projectName = (folder) => { const n = readJson(join(folder, "package.json"))?.name; return n && n !== "my-scene" ? n : basename(folder); };
/** What the start screen shows of a project: its scenes (how many, the first one's badge and name). */
function projectInfo(folder) {
  const dir = join(folder, "scenes");
  let scenes = [];
  try { scenes = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => readJson(join(dir, f))).filter(Boolean); } catch {}
  const first = scenes.find((s) => s.id === "first") || scenes[0];
  const badge = first?.badge || (first?.emoji ? { emoji: first.emoji } : null);   // (engine/core/badge.js: an older file's emoji)
  return { scenes: scenes.length, badge, label: first?.label || "" };
}
const isProject = (folder) => existsSync(join(folder, "engine.config.json")) || existsSync(join(folder, "scenes"));

// ── the engine's own commands (cli.mjs) and the editor's server, run by this app's Node ──
const node = (args, opts) => spawn(process.execPath, args, { ...opts, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", ...opts?.env } });
function run(args, cwd) {
  return new Promise((done, fail) => {
    const p = node([join(ENGINE, "cli.mjs"), ...args], { cwd, stdio: "pipe" });
    let out = "";
    p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", (d) => { out += d; });
    p.on("exit", (code) => (code === 0 ? done(out) : fail(new Error(out || `exit ${code}`))));
  });
}
const freePort = () => new Promise((done) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); }); });
async function waitFor(url, ms = 30000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) {
    try { if ((await fetch(url)).ok) return; } catch {}
  }
  throw new Error(`The editor didn't start (${url})`);
}
/** A project made in an empty folder (what `cat-engine new` makes), with the engine version it was made with. */
async function makeProject(folder) {
  await run(["new"], folder);
  const cfg = join(folder, "engine.config.json");
  writeFileSync(cfg, JSON.stringify({ ...readJson(cfg), engineVersion: ENGINE_VERSION }, null, 2) + "\n");
}
const minor = (v) => String(v || "").split(".").slice(0, 2).join(".");

// ── windows ──
const servers = new Map();   // window id → the editor's server process
// the app's icon (icons/: icon.svg drawn, the PNGs and the .ico made from it)
const ICON = join(HERE, "icons", "icon.png");
// the window's bar is the page's own: no title bar, the window's buttons drawn over its top right corner in the page's
// colours (the page says them: win:titleBar), the menu behind the cat at its top left (win:menu)
const BAR = { color: "#1D1D1D", symbolColor: "#ECECEE", height: 40 };
function windowFor(page) {
  const win = new BrowserWindow({
    width: 1600, height: 960, minWidth: 980, minHeight: 600, backgroundColor: "#1D1D1D", show: false, title: "Cat engine", icon: ICON,
    titleBarStyle: "hidden", titleBarOverlay: BAR,
    webPreferences: { preload: join(HERE, "preload.cjs"), contextIsolation: true, sandbox: true },
  });
  win.overlay = true;
  if (!process.env.CAT_ENGINE_HIDDEN) win.once("ready-to-show", () => win.show());   // (hidden: for the tests)
  // (links out of the editor: in the browser, not in here)
  win.webContents.setWindowOpenHandler(({ url, frameName, features }) => {
    if (frameName.startsWith("cat-panel-")) return { action: "allow", overrideBrowserWindowOptions: panelWindow(features) };   // (a panel in a window of its own)
    if (/^https?:\/\/(?!127\.0\.0\.1)/.test(url)) shell.openExternal(url);
    return { action: url.startsWith("http://127.0.0.1") ? "allow" : "deny" };
  });
  win.on("closed", () => { servers.get(win.id)?.kill(); servers.delete(win.id); });
  if (page) win.loadFile(join(HERE, page));
  return win;
}
/** A panel's own window (the editor's PanelWindow.vue): where it was, if that's still on a screen; no menu. */
function panelWindow(features) {
  const f = Object.fromEntries(String(features).split(",").map((kv) => kv.split("=").map((x) => x.trim())));
  const b = { width: Number(f.width) || 420, height: Number(f.height) || 640 };
  const x = Number(f.left), y = Number(f.top);
  if (Number.isFinite(x) && Number.isFinite(y) && screen.getAllDisplays().some(({ workArea: a }) => x < a.x + a.width - 40 && x + b.width > a.x + 40 && y >= a.y - 10 && y < a.y + a.height - 40)) Object.assign(b, { x, y });
  return { ...b, minWidth: 220, minHeight: 160, autoHideMenuBar: true, backgroundColor: "#1D1D1D", title: "Cat engine", icon: ICON };
}
const startWindow = () => windowFor("start.html");
/** A project folder in a window (this one, or a new one): its own editor server, then the editor. */
async function openProject(folder, win = null) {
  folder = resolve(folder);
  if (!existsSync(folder)) { dialog.showErrorBox("Not there", `${folder} isn't there any more.`); forget(folder); return; }
  if (!isProject(folder)) {
    const empty = readdirSync(folder).filter((f) => !f.startsWith(".")).length === 0;
    const { response } = await dialog.showMessageBox(win, {
      type: "question", buttons: ["Make it a project", "Cancel"], defaultId: 0, cancelId: 1, title: "Not a project yet",
      message: `${basename(folder)} isn't a Cat engine project yet.`,
      detail: empty ? "It's empty: it gets a first scene, an index.html and the folders the editor saves in." : "It gets a first scene, an index.html and the folders the editor saves in. What's there already stays as it is.",
    });
    if (response !== 0) return;
    await makeProject(folder);
  }
  const cfg = readJson(join(folder, "engine.config.json"));
  if (cfg?.engineVersion && minor(cfg.engineVersion) !== minor(ENGINE_VERSION)) {
    dialog.showMessageBox(win, { type: "warning", title: "Another engine version", message: `This project was made with the Cat engine ${cfg.engineVersion}; this app has ${ENGINE_VERSION}.`, detail: "It opens, and older scene files are brought up to date when they're saved. Its web pages (npm run build) use the engine its package.json says." });
  }
  win ||= windowFor(null);
  servers.get(win.id)?.kill();
  win.loadFile(join(HERE, "loading.html"), { query: { name: projectName(folder) } });
  win.setTitle(`${projectName(folder)} · Cat engine`);
  const port = await freePort();
  const server = node([join(ENGINE, "editor", "start.mjs")], { cwd: folder, stdio: "pipe", env: { ENGINE_PROJECT: folder, EDITOR_NO_OPEN: "1", EDITOR_PORT: String(port) } });
  let log = "";
  server.stdout.on("data", (d) => { log += d; }); server.stderr.on("data", (d) => { log += d; });
  servers.set(win.id, server);
  let opened = false;
  // (stopped while opening: say why at once, not after waiting for it; stopped later: say so, the window stays)
  const stopped = new Promise((_, fail) => server.on("exit", (code) => {
    if (!opened) return fail(new Error(`The editor's server stopped while starting (exit ${code})`));
    if (servers.get(win.id) === server && !win.isDestroyed() && code) dialog.showErrorBox("The editor stopped", log.slice(-3000));
  }));
  try {
    await Promise.race([waitFor(`http://127.0.0.1:${port}/`), stopped]);
    opened = true;
    await win.loadURL(`http://127.0.0.1:${port}/`);
    win.project = folder;
    remember(folder);
  } catch (e) {
    dialog.showErrorBox("Couldn't open the project", `${e.message}\n\n${log.slice(-3000)}`);
    server.kill();
    win.loadFile(join(HERE, "start.html"));
  }
}
async function newProject(win) {
  const r = await dialog.showOpenDialog(win, { title: "New project: pick or make an empty folder", buttonLabel: "Make the project here", properties: ["openDirectory", "createDirectory", "promptToCreate"] });
  if (r.canceled || !r.filePaths[0]) return;
  const folder = r.filePaths[0];
  mkdirSync(folder, { recursive: true });
  if (readdirSync(folder).filter((f) => !f.startsWith(".")).length && !isProject(folder)) {
    const { response } = await dialog.showMessageBox(win, { type: "question", buttons: ["Make it here anyway", "Cancel"], defaultId: 1, cancelId: 1, message: `${basename(folder)} isn't empty.`, detail: "The project's files go next to what's there (nothing is overwritten)." });
    if (response !== 0) return;
  }
  if (!isProject(folder)) await makeProject(folder);
  return openProject(folder, win);
}
async function openFolder(win) {
  const r = await dialog.showOpenDialog(win, { title: "Open a project folder", buttonLabel: "Open", properties: ["openDirectory"] });
  if (!r.canceled && r.filePaths[0]) return openProject(r.filePaths[0], win);
}
const focused = () => BrowserWindow.getFocusedWindow();
// (a window on the start screen is reused for the project picked there; a window with a project opens a new one)
const target = (win) => (win && !win.project ? win : null);

// ── the menu ──
function buildMenu() {
  const recents = recent();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "File", submenu: [
      { label: "New Project…", accelerator: "CmdOrCtrl+Shift+N", click: () => newProject(target(focused())) },
      { label: "Open Project…", accelerator: "CmdOrCtrl+Shift+O", click: () => openFolder(target(focused())) },
      { label: "Open Recent", submenu: recents.length ? [...recents.map((r) => ({ label: `${r.name} — ${r.folder}`, click: () => openProject(r.folder, target(focused())) })), { type: "separator" }, { label: "Clear the list", click: () => { writeFileSync(RECENT(), "[]"); buildMenu(); } }] : [{ label: "Nothing yet", enabled: false }] },
      { type: "separator" },
      { label: "New Window", accelerator: "CmdOrCtrl+Shift+W", click: startWindow },
      { label: "Start Screen", click: () => focused()?.loadFile(join(HERE, "start.html")) },
      { label: "Reveal in Explorer", click: () => { const f = focused()?.project; if (f) shell.openPath(f); } },
      { type: "separator" },
      { role: "close" }, { role: "quit" },
    ] },
    { role: "editMenu" },
    { label: "View", submenu: [{ role: "reload" }, { role: "toggleDevTools" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }] },
    { label: "Help", submenu: [
      { label: "Docs", click: () => shell.openExternal(DOCS) },
      { label: "Report a problem", click: () => shell.openExternal(ISSUES) },
      { type: "separator" },
      readyVersion ? { label: `Restart to Update (${readyVersion})`, click: () => checkUpdates(true) } : { label: "Check for Updates…", click: () => checkUpdates(true) },
      { label: `Cat engine ${app.isPackaged ? app.getVersion() : "(from the repository)"} · engine ${ENGINE_VERSION}`, enabled: false },
    ] },
  ]));
}

// ── the start screen's calls (preload.cjs) ──
const winOf = (e) => BrowserWindow.fromWebContents(e.sender);
ipcMain.handle("start:info", () => ({ version: ENGINE_VERSION, recent: recent().map((r) => ({ ...r, name: projectName(r.folder), ...projectInfo(r.folder) })) }));
ipcMain.handle("start:new", (e) => newProject(winOf(e)));
ipcMain.handle("start:openFolder", (e) => openFolder(winOf(e)));
ipcMain.handle("start:open", (e, folder) => openProject(folder, winOf(e)));
ipcMain.handle("start:forget", (e, folder) => forget(folder));
ipcMain.handle("start:reveal", (e, folder) => shell.openPath(folder));
ipcMain.handle("start:docs", () => shell.openExternal(DOCS));
// ── the window's bar (preload.cjs: any page of the window): its colours, the menu ──
// (the page's theme: the window's buttons in its colours, the menus and the panels' own title bars dark or light too)
ipcMain.handle("win:titleBar", (e, { color, symbolColor, height, dark } = {}) => {
  if (typeof dark === "boolean") nativeTheme.themeSource = dark ? "dark" : "light";
  const win = winOf(e);
  if (!win?.overlay) return false;
  const hex = (c) => (/^#[0-9a-f]{6}$/i.test(String(c)) ? c : undefined);
  try { win.setTitleBarOverlay({ color: hex(color) ?? BAR.color, symbolColor: hex(symbolColor) ?? BAR.symbolColor, height: Math.max(28, Math.min(80, Math.round(height) || BAR.height)) }); } catch { return false; }
  return true;
});
ipcMain.handle("win:menu", (e, { x, y } = {}) => {
  const win = winOf(e);
  Menu.getApplicationMenu()?.popup({ window: win, x: Math.round(x) || 0, y: Math.round(y) || 0 });
});

// ── updates: installed, the app looks for a newer version on the GitHub releases (at start, then every few hours),
// fetches it quietly and offers to restart into it; "Later": it's put in when the app closes. (.github/workflows/
// desktop.yml makes a release on every push to main.)
let updater = null, readyVersion = null;
const UPDATE_EVERY = 4 * 60 * 60 * 1000;
async function setUpUpdates() {
  if (!app.isPackaged) return;
  try { updater = (await import("electron-updater")).default.autoUpdater; } catch (e) { console.error("No update check:", e.message); return; }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.on("error", (e) => console.log("Update:", e.message));   // (offline, no release yet…: next time)
  updater.on("update-downloaded", async (info) => {
    if (readyVersion === info.version) return;   // (asked once a version)
    readyVersion = info.version;
    buildMenu();
    const { response } = await dialog.showMessageBox(focused() || undefined, {
      type: "info", buttons: ["Restart now", "Later"], defaultId: 0, cancelId: 1, title: "An update",
      message: `Cat engine ${info.version} is ready.`,
      detail: "Restart to use it now (save first: every window closes). Later: it's put in when you close the app.",
    });
    if (response === 0) updater.quitAndInstall();
  });
  checkUpdates();
  setInterval(checkUpdates, UPDATE_EVERY);
}
/** Look for an update; byHand (Help → Check for Updates…): say what came of it. */
async function checkUpdates(byHand = false) {
  if (!updater) {
    if (byHand) dialog.showMessageBox(focused() || undefined, { type: "info", message: "Updates are for the installed app.", detail: "This one runs from the repository: git pull." });
    return;
  }
  if (readyVersion) { if (byHand) updater.quitAndInstall(); return; }
  try {
    const r = await updater.checkForUpdates();
    if (!byHand) return;
    const v = r?.updateInfo?.version;
    dialog.showMessageBox(focused() || undefined, r?.isUpdateAvailable
      ? { type: "info", message: `Cat engine ${v} is on its way.`, detail: "It's being fetched; you'll be asked to restart when it's ready." }
      : { type: "info", message: "You have the latest version.", detail: `Cat engine ${app.getVersion()}` });
  } catch (e) {
    if (byHand) dialog.showMessageBox(focused() || undefined, { type: "warning", message: "Couldn't look for updates.", detail: e.message });
  }
}

// ── one app: opening it again (or `cat-engine open <folder>`) uses the one that's running ──
const folderArg = (argv) => argv.slice(app.isPackaged ? 1 : 2).find((a) => !a.startsWith("-") && existsSync(a));
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", (e, argv) => { const f = folderArg(argv); if (f) openProject(f); else startWindow(); });
  app.whenReady().then(async () => {
    buildMenu();
    const f = folderArg(process.argv);
    if (f) openProject(f); else startWindow();
    setUpUpdates();
  });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
  app.on("before-quit", () => { for (const s of servers.values()) s.kill(); });
}
