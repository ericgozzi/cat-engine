# The Cat engine app

**Your scenes, in a window of their own.** The Cat engine's editor as an app on your computer: open a folder of
scenes the way a 3D tool opens a project, and make rooms, islands, characters and their days, with the engine,
three.js and the editor all inside. No terminal, no `node_modules`, no setup.

Windows first; macOS and Linux later.

---

## Get it

Download **Cat-engine-Setup-&lt;version&gt;.exe** from the
[GitHub releases](https://github.com/ericgozzi/cat-engine/releases) and run it. That's all: once it's installed, the
app looks for new releases by itself and offers to update.

> The first time, Windows may say it doesn't know the publisher (the app isn't code-signed yet). Choose
> **More info → Run anyway**.

## What it does

- **A start screen.** Your recent projects, **New project…** and **Open folder…**. A new project starts from an empty
  folder, with everything `cat-engine new` would make. A folder that isn't a project yet is offered to become one.
- **Open it any way you like.** Drop a folder on the window or on the app's icon, or from a terminal:
  `cat-engine open <folder>`.
- **A window per project.** Each window runs the editor's own server for its folder, in a process of its own, on a
  private port of this computer, so two projects never see each other's files.
- **The engine is inside.** A project needs no `node_modules` to be edited: the app brings the engine, three.js and the
  editor. (`npm run build` in a project still makes its website from the npm package.)
- **Versions it can tell apart.** A project made here records `engineVersion` in its `engine.config.json`; open one made
  with another version and the app says so (it still opens, and older scene files are brought up to date when saved).
- **It keeps itself current.** Installed, it looks for a new release at start and every 4 hours, fetches it quietly
  and asks to restart into it (Later: it's put in when you close the app). Help → Check for Updates… looks now.

### The menus

| Menu | What's there |
|---|---|
| **File** | New Project… (Ctrl Shift N) · Open Project… (Ctrl Shift O) · Open Recent · New Window (Ctrl Shift W) · Start Screen · Reveal in Explorer |
| **View** | Reload · Developer tools · Zoom · Full screen |
| **Help** | Docs · Report a problem · Check for Updates… (Restart to Update, once one is fetched) · the app's and the engine's version |

## Inside: the editor

The same editor as `npm run editor`, in a graphite skin with hardware controls: keys that stay pressed in while
they're on, faders and knobs, and small black screens that show what you're changing.

- **Sun & sky:** one screen for the sky, seen from the side: the sun's path through the day at your scene's place on
  the Earth, the moon, clouds, haze, fog, stars and fireflies. Pick latitude and longitude (or a city) and which way
  north is.
- **Move, turn, size:** nudge keys with a step dial; a screen that shows the move and the turn; a box with handles for
  size and three dials for the turn.
- **Cameras and lights:** each with a screen of all its options: the view cone and lens ring, a light's glow, cone,
  panel or room, dragged right on the screen.
- **Paths:** a map of the walking network, which opens big: link and unlink points, set which way people go and who
  goes there (walking, running, cycling, driving), add points click by click.

The rest of the engine (scenes, the starter pack, the API for your own pages) is in the
[main README](../README.md).

---

## Working on the app

### Run it from the source

```sh
npm install          # in the engine's folder (the one above): three.js, Vite, Vue…
cd desktop
npm install          # Electron and electron-builder
npm start            # the app, on the engine as it is on your disk
```

`npm start` runs whatever is on disk right now, so it's the quickest way to try a change: no build.

> Start it from a normal terminal (PowerShell, cmd, Windows Terminal), **not from VS Code's**: VS Code sets
> `ELECTRON_RUN_AS_NODE`, and Electron then starts as plain Node with no window. From Git Bash in VS Code:
> `env -u ELECTRON_RUN_AS_NODE npm start`.

### Build an installer

1. Build:

   ```sh
   cd desktop
   npm run dist
   ```

2. It's in `dist/`:
   - `Cat-engine-Setup-<version>.exe`: the installer;
   - `win-unpacked/`: the app itself, unpacked, to run without installing.

The installer copies the engine's files from your disk into the app (the `extraResources` in
[package.json](package.json)). **What's on disk goes in, committed or not**, so build from a clean, committed state when
it's meant for others.

### Release it

**Every push to `main` is a release.** The GitHub Action [`.github/workflows/desktop.yml`](../.github/workflows/desktop.yml)
runs the engine's tests, builds the installer on Windows and puts it on a release of its own, `v0.1.<run number>`;
installed apps find it within 4 hours (or at their next start) and update. A push to another branch releases nothing;
Actions → Desktop app → Run workflow makes one from any branch by hand.

The version: the first two numbers of `version` in [package.json](package.json) (raise them for a bigger step:
`0.1` → `0.2`), the run's number last, so each release is higher than the one before.

The releases are on this repository, which is public: the installed apps read them without a login.

### How it's put together

| File | What it is |
|---|---|
| `main.mjs` | the app: windows, menus, recent projects, a project's server, updates |
| `preload.cjs` | what the start screen may ask the app (open, new, recents) |
| `start.html`, `start.css`, `start.js` | the start screen |
| `loading.html` | shown while a project's server starts |
| `after-pack.cjs` | after packing: copies the engine's own packages (three.js, Vite, Vue…) into the app, or the editor's server can't start |

## Not yet

- an icon of its own (it has Electron's);
- code signing (so Windows' unknown-publisher warning goes away);
- thumbnails of the scenes on the start screen;
- macOS and Linux builds.
