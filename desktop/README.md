# The Cat engine app

The editor as an app on your computer: open a folder of scenes the way a 3D tool opens a project. Windows first
(macOS and Linux later).

- **Start screen**: recent projects, **New project…** (an empty folder gets what `cat-engine new` makes),
  **Open folder…** (a folder that isn't a project yet is offered to become one). A folder dropped on the window or on
  the app's icon opens too, and so does `cat-engine open <folder>` from a terminal.
- **A window per project.** Each runs the editor's own server for its folder (`editor/start.mjs`, in a process of its
  own, on a private port of this computer), so windows don't see each other's files. File → New Window, Open Recent,
  Reveal in Explorer.
- **The engine is inside the app**, with three.js and the editor: a project needs no `node_modules` to be edited (the
  editor finds `cat-engine` itself). `npm run build` in a project still makes its website from the npm package.
- **Versions**: a project made here gets `engineVersion` in its `engine.config.json`; the app says so when it opens one
  made with another version.
- **Updates**: installed, it checks the GitHub releases and offers the new one.

## Working on it

```sh
cd desktop
npm install          # Electron and electron-builder (the engine's own packages: npm install in the folder above)
npm start            # the app, on this engine (not from a VS Code terminal: it sets ELECTRON_RUN_AS_NODE)
npm run dist         # dist/Cat-engine-Setup-<version>.exe, the Windows installer
```

A release: set `version` in this `package.json`, then `git tag v<version> && git push --tags`. The GitHub Action
(`.github/workflows/desktop.yml`) builds the installer and puts it on the release; installed apps update from it.

Not yet: an icon of its own (it has Electron's), code signing (Windows warns about an unknown publisher the first
time), thumbnails of the scenes on the start screen.
