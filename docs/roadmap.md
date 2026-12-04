# Roadmap: from little worlds to a creative 3D tool

Where the Cat engine and its editor go next: a serious, Blender-like editor you install and point at a folder, and a
rendering layer that puts most of three.js (sky, HDRI, filters, physical materials, water, rigging, node shaders)
behind the engine's friendly scene files. This is the guide for that work: the decisions taken, the rules every step
follows, and the phases in order, each with what it changes and when it's done.

Written 2026-11-19. Tick the boxes as phases land; when a decision changes, change it here first.

---

## Decisions

| Topic | Decision | Why |
|---|---|---|
| Icons | **Lucide** (`lucide-vue-next`), behind our own `<Icon>` component | Clean, consistent at 14–16 px, ISC license, tree-shaken. The wrapper means a swap later is one file |
| Themes | **Graphite** (dark, the default; it replaced Pro gray on 2026-11-19) **+ Storybook** (the cream light theme, kept) | Picked from four looks on the design canvas (HUD, hardware, synth, hybrid): the panels are modules of a graphite device, the controls hardware keys and faders, the fields and readouts black OLED screens, orange for the active one, glass only on the view's floating toolbar. The library moved into the inspector (its rail's Library key); under the view there is only the timeline |
| Emojis | Gone from the UI chrome. **User things** (assets, scenes, materials, characters…) keep an optional badge: **an emoji or a Lucide icon**; none: a neutral icon for their type | The tool looks serious, the creations stay personal |
| Tabs | **File tabs** (open files) + **workspace tabs** per file (Layout, Plan, Paths, Lights, Look, Animate, Script) | Keeps things organised; workspaces replace today's `mode` buttons |
| Desktop app | **Electron**, **Windows first** (macOS and Linux later), **auto-update** from GitHub Releases | Reuses our Node server unchanged; one Chromium (and WebGPU) everywhere |
| Renderer | **`WebGPURenderer` + TSL now** (it falls back to WebGL2 by itself) | Opens node materials and the new post-processing; cheap now (no custom shaders yet) |
| Materials | Simple materials stay; a **node graph is a layer on top** (any material can be opened as one) | Easy by default, deep when wanted; old materials unchanged |
| Water | **Stylized by default**, three's reflective `Water` as an option | Fits the look; realism when a scene wants it |
| Physics | **Last and optional** (Rapier, loaded only by scenes that use it) | Big dependency; nothing before it needs it |
| Old files | **Always open, upgraded on save** (`format` + `upgradeScene()`, as [scene-format.md](scene-format.md) has it) | Nobody's scenes break |
| Order | **UI first** (phases 1–4), then rendering (5–14); **phase 9 before 8** (2026-11-20: materials and the node editor first, camera filters after) | The Look workspace is ready when the rendering features arrive |
| Timeline | **Theatre.js's ideas, not its code** (2026-12-01): easing per key, a graph view, aggregate rows, key selections, markers, a sound (phase 16, done right after phase 10) | Its studio is AGPL-3.0; our scene file stays the format |
| Priorities | **2026-12-01: catUIX, then phase 16, then the engine as a core with plugins**; phases 11–14 and phase 15's second view **later** | The timeline is what's wanted next; water, plugin kinds, particles and physics can wait |
| Design system | **catUIX** (`packages/catuix`): the editor's controls as a Vue package of their own, its stories in **Histoire** | Reused in other projects and developed on its own; the editor is its first user |
| Architecture | **A small core, everything else plugins**, each plugin **its own npm package**; the core's API is the only contract | Nothing reaches into anything else: a feature can't depend on another's insides |

---

## Rules for every phase

1. **Data first, friendly words.** Every new feature is a field in a scene, asset or material file, named the engine's
   way (`power`, `reach`, `soft`, `blur`), with a default so files that leave it out stay as they were. No three.js
   names in files unless there's no friendlier one.
2. **An editor panel for everything.** If a file can say it, the editor can set it, with a live preview.
3. **Everything keyable.** Any number in the Look, light, filter or material panels can go on the timeline (a track
   by the thing's name, as lights and cameras already work in [scene/lighting.js](../scene/lighting.js)).
4. **Old files open.** A format change bumps `format` and adds a step to `upgradeScene()`, with a test that opens an
   older file.
5. **Pay only for what you use.** three.js addons (Sky, Water, HDR loaders, Rapier, post-processing passes) are loaded
   when a scene uses them, so a page with a plain scene stays as light as today (`npm run build` ≈ 3.5 MB).
6. **Phones are real users.** The engine also draws small dioramas in other apps' pages (the stage in
   [core/stage.js](../core/stage.js)). Every costly feature (filters, shadows, water, AO) obeys a **quality** level
   (`low | medium | high | auto`), and `auto` picks by device.
7. **Docs and tests with the code.** Each phase updates [scene-format.md](scene-format.md), the
   [API guide](api-guide.md) or a guide of its own, and adds `test/*.test.mjs` cases.
8. **A screenshot to check.** UI phases end with screenshots in both themes and at a narrow and a wide window.

---

## The order now (decided 2026-12-01)

1. **Phase 17: catUIX**, the design system (started 2026-12-01).
2. **Phase 16: the timeline**, after Theatre.js, built with catUIX's controls.
3. **Phase 18: a core and plugins**, the contract first with one plugin to prove it, then the others one at a time.

**Later**, in no order yet: phase 11 (water), the rest of phase 12 (plugin kinds, which phase 18 replaces, and the
escape hatches), phase 13 (particles), phase 14 (physics), phase 15's second view. Each of them will be a plugin.

---

## Part A: the editor

### Phase 1: Pro gray theme and icons
- [x] **Theme tokens** in [editor/src/style.css](../editor/src/style.css): the `:root[data-theme="dark"]` set becomes
      *Pro gray*:
      ground `#1D1D1D`, panels `#2B2B2B`, section bars `#323232`, wells `#252525`, fields `#3A3A3A`,
      text `#D4D4D4` / `#9A9A9A` / `#6E6E6E`, hairlines `#1A1A1A`, one muted blue accent for selection (`#4A7FC1`),
      orange for the active object (`#E39B3C`); `--x --y --z` stay. Light stays the Storybook theme as it is.
      Settings: *Pro gray* (default), *Storybook*, *As the computer*.
- [x] **Denser layout**: 11 px UI text, 20 px rows, 3 px corners, collapsible panel sections (a chevron in `h2`),
      number fields you drag left/right to change (Shift: finer, Ctrl: snapped).
- [x] **Viewport ground** follows the theme (a gray gradient and grid in Pro gray; cream in Storybook). A **Look**
      toggle in the view header shows the scene as its page will draw it.
- [x] **`<Icon name size>`** in `editor/src/components/Icon.vue` over `lucide-vue-next`, stroke 1.5; and
      `editor/src/icons.js`: one table from today's emoji to its icon name (`"📂" → "folder-open"`, `"🧲" → "magnet"`…),
      reviewed in one place.
- [x] The top bar, toolbar, outliner, properties and status bar use icons.

**Done 2026-11-19.** Also: a whole drag of a number field is one undo step (`scrub` in the store), sections
remember being closed by their name (`folds.js`), and the top bar and view header fit a 1280 px window (tabs and modes
as icons).

*Done when:* the main editor screen has no emoji in its chrome, both themes are checked by screenshot, and
`npm test` passes.

### Phase 2: File tabs and workspace tabs
- [x] **Split the store** ([editor/src/store.js](../editor/src/store.js)) into *app-wide* (`config`, the library lists,
      `settings`, `snap`, `planSnap`, `recent`, `page`, `browse`) and *per file*: `file`, `doc`, `scene`, `version`,
      `sel`, `multi`, `hidden`, `locked`, `undo`, `redo`, `tl`, `anim`, `mesh`, `level`, `mode`, `tool`, `draft*`,
      `bottom`, `lit`, `walls`, `charPose`, `refCat`, and the view's camera.
- [x] **`state.tabs` / `state.tab`**: switching tabs puts the per-file fields of the tab being left away and brings
      the other tab's back, so the rest of the code keeps reading `state.sel`, `state.scene` as today.
- [x] **File tabs** in the top bar: type icon (or the user's badge) + name, × to close (middle-click too), Ctrl+Tab /
      Ctrl+Shift+Tab, drag to reorder, the open tabs remembered per project. Closing is always safe: everything is
      saved at once.
- [x] **Open in a tab**: double-click a placed asset (or a cast member, a material in a picker) → its file in a new tab;
      back in the scene, it already shows the change (the registry is live).
- [x] **Workspace tabs** under the top bar, per kind of file, each a panel layout of its own (sizes remembered):
      - scene: **Layout · Plan · Paths · Lights · Look · Animate · Script** (Plan, Paths and Lights are today's modes;
        Look is new and empty until phase 6)
      - asset: **Layout · Mesh · Animate**
      - material: **Edit · Nodes · Preview** (Nodes from phase 12)
      - character: **Look · Poses · Moves**
- [x] Viewports rebuild on switch (no cache needed so far); the view's camera comes back where it was.

**Done 2026-11-19, with these differences from the plan:**
- A scene's workspaces are **Layout · Plan · Ground · Paths · Lights · Cameras · Animate · Look** (Ground and Cameras
  were modes already; scripts stay files of their own, in their own tabs, so a scene has no Script workspace).
- Materials, characters, animations and scripts have one workspace each for now (Nodes comes with phase 12).
- A workspace is what it sets (mode, the panel under the view, Look): the one in use is worked out from those, so a
  mode picked from the command search moves the tab too. Panel sizes are still shared by all workspaces.
- Tab keys: Ctrl Tab / Ctrl Shift Tab (the desktop app; a browser keeps them), Alt Page Down / Alt Page Up.
- A tab back in front is read again from disk if its file changed meanwhile.
- The top bar's kinds (scenes, assets…) open the last tab of that kind, else its first file in a new tab; Play (the
  rehearsal page) is now **Rehearse**, so it isn't confused with the view's Play.

*Done when:* five files open in tabs, each comes back with its selection, undo, camera, playhead and workspace as left.

### Phase 3: The desktop app
- [x] **`desktop/`** in the repo: `main.mjs` (Electron's main process), `preload.mjs`, `electron-builder` config.
      The editor is prebuilt (`vite build`); no dev server inside the app.
- [x] **A project folder per window.** [workshops/api.mjs](../workshops/api.mjs) fixes `ROOT` and `CONFIG` when it's
      imported; it becomes `createApi(root)` so each window serves its own folder. [server.mjs](../server.mjs) and the
      CLI call it with the current folder, as today.
- [x] Each window starts the server on a private `127.0.0.1` port and opens the editor on it (the workshops and live
      reload work as now).
- [x] **Start screen**: recent projects (with a thumbnail of their main scene), **New project…** (an empty folder gets
      what `cat-engine new` makes), **Open folder…** (a folder without `engine.config.json` is offered to become a
      project), the version and what's new.
- [x] **Menus**: File → New Project, Open Project, Open Recent, New Window, Reveal in Explorer; Help → Docs, Report a
      problem.
- [x] **The engine ships inside the app**: a project needs no `node_modules` to be edited. `engine.config.json` gets an
      `engineVersion`; the app warns when a project expects another one. `npm run build` keeps making the website from
      the npm package.
- [x] **Windows installer** (NSIS `.exe`) built by a GitHub Action on a tag; **auto-update** from GitHub Releases
      (`electron-updater`). macOS (`.dmg`, needs signing and notarisation) and Linux (AppImage) later.
- [x] `cat-engine open <folder>` opens the app on a folder when it's installed.

**Done 2026-11-19, with these differences from the plan:**
- No `createApi(root)`: each window runs the editor's own dev server (`editor/start.mjs`) for its folder as a process
  of its own, with the app's Node (`ELECTRON_RUN_AS_NODE`), on a free port (`EDITOR_PORT`). Windows are fully apart
  and `api.mjs` is unchanged. The editor isn't prebuilt: a project's own content is part of what it loads.
- The editor resolves `cat-engine` (a project's `content/index.js` imports it) to this engine itself, so a project
  needs no `node_modules` to be edited.
- The start screen shows each project's first scene's emoji and name, not a picture of it (yet).
- Not yet: an icon of its own, code signing (Windows warns the first time), macOS and Linux builds.
- Tested: the packaged app, run from a folder outside the repository (so Node can't find the repository's own
  `node_modules` above it), opens a project made by `cat-engine new` with no `node_modules`; the start screen lists
  it. (electron-builder leaves `node_modules` out of the engine it copies: `desktop/after-pack.cjs` puts them in.) The installer builds (`desktop/dist/`, about 130 MB). Updating itself
  needs a first release on GitHub to be tried.

*Done when:* installed from the `.exe`, the app opens a project folder from the start screen, edits and saves into
it, and updates itself from a newer release.

### Phase 4: Icons everywhere and badges
- [x] The rest of the editor's panels, browsers, menus and the command palette; then the workshops
      ([workshops/](../workshops/)); labels like `"🪵 Wood grain"` in [core/materials.js](../core/materials.js) become an
      icon name + text (the engine keeps no emoji in UI strings).
- [x] **Badges** on user things: `badge: { emoji: "🦊" }` or `badge: { icon: "flame" }`. The old `emoji` field still
      reads as a badge (upgraded on save). Picker: today's emoji picker plus a Lucide tab. Without a badge: the type's
      icon.
- [x] Emojis keep working **inside the 3D scenes** (speech bubbles, signs): that's content, not chrome.

**Done 2026-11-20, with these differences from the plan:**
- Labels with an icon are written `":trash: Delete"` (a Lucide name between colons), in the editor, the workshops and
  the engine's label tables (`PATTERNS`, `MATERIAL_GROUPS`, `WEAR`, `HOLDS`…); `<Label>` draws them, `plainLabel()`
  drops the icon where only text goes. The engine's own lists (the shapes, the script boxes, the kinds of road and
  fence) say `icon: "box"`. The emoji → icon table is gone from the editor: a user's emoji always shows as itself.
- Any Lucide icon can be a badge (the whole set is in the editor's bundle already: it's served by Vite, not built).
- No scene `format` bump: `badge` is a new optional field and an older `emoji` still reads as one, so old files are
  valid as they are; the editor writes `badge` instead of `emoji` with the first change it saves to a file
  (`upgradeBadge`). The starter pack's files keep their `emoji` until they're edited.
- The workshops draw icons through `workshops/icons.js`, made from Lucide by `workshops/make-icons.mjs`.
- Left as they are: the server's terminal lines (✎ saved…) and an exported page's ▶ / ⏸ button.
- Checked: `test/badges.test.mjs` (badges, the upgrade, the engine's lists, and a search of `editor/src` and
  `workshops/` for emoji), and the editor and the workshops driven in Electron, scanned for icon names left as
  text or emoji in their chrome, in both themes at 1600 and 1280 px.

*Done when:* a search of `editor/src` and `workshops/` finds emoji only in content, the emoji picker and tests.

---

## Part B: rendering

All of it lives in a scene's new **`look`** block (and per camera, for filters), set in the **Look** workspace:

```json
"look": {
  "quality": "auto",
  "sky": { "kind": "painted", "clouds": 0.4 },
  "environment": { "hdri": "park", "power": 1 },
  "fog": { "near": 20, "far": 80 },
  "preset": "golden-hour"
},
"cameras": [{ "name": "main", "at": [8, 6, 8], "look": [0, 0, 0],
              "filters": [{ "kind": "tiltShift", "focus": "fox", "blur": 0.6 }, { "kind": "bloom", "power": 0.8 }] }]
```

### Phase 5: The renderer switch
- [x] One place makes the renderer (`core/renderer.js`): `WebGPURenderer` (WebGL2 fallback), the colour space, tone
      mapping and shadows as today; [core/stage.js](../core/stage.js), the scene view and the editor viewport use it.
- [x] Renderer creation is async (`await renderer.init()`): the stage and `open()` wait for it.
- [x] Check what changes: clipping planes (interiors), `ShadowMaterial`, line materials, canvas textures, sprites,
      the editor's helpers and `TransformControls`.
- [x] **Quality levels** (rule 6) start here: pixel ratio, shadow map size, shadow type.

**Done 2026-11-20, with these differences from the plan:**
- `createRenderer()` makes the renderer at once (no await): `three/webgpu` is loaded when `core/renderer.js` is (a
  top-level await), so `createStage`, `createPlayer` and the editor's views keep their plain calls; `renderer.ready`
  is the promise to wait for before drawing a picture (`open()` and `world.snapshot` wait for it). A page whose import
  map has no `three/webgpu` gets the WebGLRenderer, as before (an app's own pages: nothing to change). The server adds
  `three/webgpu` to a page's import map from the same place as its `three` (one `three.core.js`); the site build and
  an exported page carry it. `?renderer=webgl` (or `webgl2`: WebGPURenderer's WebGL 2 backend) in a page's address,
  or `SETTINGS.renderer`, picks one.
- What WebGPURenderer does differently, made the same: it tone-maps the whole frame, the background colour too, so a
  colour background is drawn through ACES's exact inverse (`untoneMapped`, tested); it ignores a material's
  `clippingPlanes` and clips by `ClippingGroup`s instead, so each wall is one (`core/renderer.js` gives
  `ClippingGroup`, a plain group without WebGPU) with the same plane as its materials; its viewport counts from the
  top (`world.snapshot` reads that corner); there's no `preserveDrawingBuffer`, so pictures are drawn and taken at
  once (`player.picture()`, `picture()`, the browser's thumbnails); lines with no points yet need a position.
- Quality: `low` (phones: pixel ratio 1, 1024 shadows, no antialias), `medium`, `high`, `auto`. Only the stage and the
  player use `auto`; the editor's views are `high`.
- The cost: `three.webgpu.js` is 2.3 MB (three.module.js and three.core.js together 2.1 MB), loaded by every page
  that has it in its import map, except on phones: they draw with the WebGLRenderer and don't download it
  (`PHONES_USE_WEBGL` in `core/renderer.js`; `?renderer=webgpu` tries WebGPU on a phone anyway).
- A browser with neither WebGPU nor WebGL 2 shows a message where the view would be (the renderer is a stand-in:
  drawing does nothing, a picture or a video says it can't); `?renderer=none` shows it.
- Videos: `record(renderer)` starts the recorder and resolves once it's taking frames (the first recording in a WebGPU
  page waits about 1.7 s for the encoder; started at once, it lost most of its start), and on WebGPU hands the
  recorder each frame as it's drawn (`videoStream`). Export and the world's story video use it.
- Checked in Electron 45 (Chromium), each page on WebGPU, on WebGPURenderer's WebGL 2 backend and on the old
  WebGLRenderer, compared pixel by pixel: the editor (the park, the cafe with its cut walls, an asset, an animation)
  and the three workshops differ by 0.02–2.4 % of their pixels, at edges (antialiasing) and where people walk (they
  were caught at other moments), with no errors in the console. Pictures: `world.snapshot`, `player.picture()` and the
  browser's thumbnails come out the same on both. The gizmo (`TransformControls`) draws and drags (a spot moved
  with real mouse events, saved) on WebGPU and WebGL; Export records a video on WebGPU.

*Done when:* every starter scene and workshop looks as before (compared by screenshot) in Chrome with WebGPU and with
WebGPU turned off.

### Phase 6: Environment
- [x] **Sky**: `physical` (three's `Sky`, with the sun from [core/sun.js](../core/sun.js) so sky and sun agree) and
      `painted` (a gradient with drawn clouds, the cartoon one); `color` (one colour, as now).
- [x] **HDRI**: `.hdr` / `.exr` via `PMREMGenerator` into `scene.environment` (and optionally the background, blurred).
      A few small ones ship (Studio, Park, Sunset, Overcast, Night); a project can add its own (`content/hdri/`).
- [x] **Fog**: `near`/`far` or `density`, colour from the sky unless set.
- [x] **Night**: stars, a moon, fireflies; tied to the editor's night preview (`state.lit.night`).
- [x] The **Look** workspace: these settings with a live view.

**Done 2026-11-20, with these differences from the plan:**
- The data is `scene/look.js` (no three.js: `lookOf`, `lookAt`, `lookProblems`, `paintSky`), the drawing
  `scene/environment.js` (`createEnvironment(scene, { renderer })` → `set(json)`, `show()`, `setArea()`,
  `update(camera, { t, night, sun })`), used by the editor's viewport, the player (`night` option, `setNight`,
  `ready`) and the stage (`stage.setLook(json)`, `stage.setNight(n)`: `open()` and the island view). The `look` block
  has `sky`, `environment`, `fog`, `night`; `quality` and `preset` came with phase 7. No `format` bump (a new optional
  block).
- No `PMREMGenerator` of our own: both renderers prefilter an equirectangular `scene.environment` themselves. The
  HDRIs are painted, not photographed (`content/hdri/make.mjs`, 256 × 128 RGBE, 4–12 KB each), so they're ours and tiny.
- The painted sky is a half-float picture made on the CPU (512 × 256, about 70 ms; 256 on `low`), drawn through the
  tone mapping's inverse so its colours come out as written; its `ground` (under the horizon) defaults to a deeper
  blue, since a floating scene seen from above shows mostly that. The physical sky gets its own exposure (0.45, as
  three's examples draw it at), and drops under the horizon as it gets dark.
- A flat (iso) camera can't see a sky all round: it gets a flat picture behind the scene (the painted one, or the
  physical / HDRI sky's top and horizon colours), the stars on a sheet, the moon high on the right; its fog counts
  from the scene's near edge (the camera stands 40 m back, a distance that means nothing).
- The editor: the Look workspace opens the inspector's new **Look** key (`LookPanel.vue`): sky keys and colours,
  the HDRI (the engine's, the project's `content/hdri/` via `GET /__hdri`, or a file), fog, the night (with the night
  preview fader). The HDRI lights the view in every workspace; the sky, fog and night's things only in Look.
- Keyable (rule 3): a timeline track `{ target: "look", prop: "fog.far" }` (`LOOK_PROPS`), from the panel's ◆
  buttons or the timeline's Track menu. A painted sky's clouds are repainted when keyed (in steps of 0.05).
- Fixed on the way: Vite took `new URL("../", import.meta.url)` for an asset and pointed it at the package's entry,
  so the engine's own pictures (`src: "engine/…"`) didn't load in the editor (`core/parts.js`); both files now go
  through a name.
- Fixed after it (2026-11-20): Export, for a project whose engine is outside it (the desktop app's projects: the
  engine is the app's), copied the engine to its path from the project (`../../…`), out of the export and anywhere on
  the disk, and the page pointed there. The engine now goes in the export's `node_modules/cat-engine/` (where it is
  in the project, if it's inside it), without `desktop/` either (the app and its installer); `test/export.test.mjs`.
- Checked: `test/look.test.mjs` (defaults, validation, keys, the painted sky, the HDRIs read by three, the drawing on
  and off); the editor's Look workspace in Electron (painted, physical, HDRI, night with stars and fireflies; Graphite
  and Storybook; 1600 and 1280 px; WebGPU and WebGL), `open()`'s flat stage and the player, each on WebGPU and WebGL.
- Not yet: the night doesn't dim the scene's own lighting in the player (the API's `world.time` does that for pages);
  the island's wide shadow catcher shows its shadow against a sky too.
- Added after it (2026-11-20): **the sky screen** (`SkyScope.vue`, from the HUD mockups' "One screen for the sky"):
  one schematic on top of the inspector's **Sun & sky** key (`SkyPanel.vue`: the Sun and Look keys made one, the
  looks to start from as small keys over it), lines on black (an instrument, black in both themes): the hours
  across, the sun's day at the scene's place, the moon's night, the sky's colours, clouds and haze, the fog from the
  eye along the ground, stars, fireflies, a compass. Keys under it pick a focus (Sun, Sky, Fog, Night): its lines
  light up, the rest dim, and the panel shows its controls: a pair of standing faders as a mixer (sun, sky), ring
  knobs (haze, clouds), a range (fog's from and hidden-at), a slot with a scale (fog's density), a cap that is a
  screen (the night preview), a fader with a meter (stars), an endless encoder (fireflies): `Fader.vue`'s looks
  (`look`, `vertical`, `meter`), `RingKnob.vue`, `Range.vue`, `Encoder.vue`, `controls.js`. The moon has no knob of
  its own: it's where the light comes from at night (the Sun key's time).
  Shadows, lamps and quality went to a **Render** key of their own (`RenderPanel.vue`); each focus shows only its own
  controls, no hints (where the scene is: one line, opened for its numbers). Panels: `sky` and `render` (`panels.js`).
- And **where the scene is**: `lighting.place: { lat, lon, north }` (`core/sun.js`: `sunAt` takes a longitude,
  `sunDirection` turns north, `placeOf`): the Sun key's latitude, longitude, a city, and north on a knob; the hour
  stays and the sun moves; south of the equator the "summer's day" is in December. A page's `world.time` puts the
  sun as at the scene's place too (`open()`'s `latitude`: only for a scene that doesn't say). `test/sun.test.mjs`.
- And **a key that's on looks pressed in** (`--on`, `--on-ink`, `--on-shadow` in `style.css`: Graphite, sunk with
  its label lit orange; Storybook, sunk and navy), never a light cap or a grey fill: every key, tab, segment and
  tool across the editor. The light cap stays for what's dragged (a fader's cap) and the picked row.

### Phase 7: Lights
- [x] **Area lights** (`type: "area"`, a width and height: windows, screens, a soft box).
- [x] **Shadows**: `soft` (PCF soft / VSM), contact shadows under characters, cascaded shadows for big islands.
- [x] **Look presets**: *Golden hour*, *Rainy day*, *Party night*, *Candle dinner*, *Studio*: each bundles sky, sun,
      fog, lamps and filters; a project can save its own (`content/looks/`).
- [x] **Light probes**: a room's bounce light baked on demand, so interiors stop looking flat.

**Done 2026-11-20, with these differences from the plan:**
- All of it is three r186's own: `RectAreaLight` (its LTC tables for both renderers, loaded the first time a scene has
  an area light; the light stays dark till they're in), `SunLight` (two cascades, fitted to the view; its node
  registered on WebGPU), PCF's `radius` for soft edges (PCF soft is gone from three), `LightProbeGrid` /
  `LightProbeGridWebGL` for the bounce light.
- Area lights and probes are lights of the scene (`lights[].type: "area" | "probe"`): named, placed, picked, moved
  and their power keyed like the others; the inspector, the outliner (+ Panel, + Bounce), the Lights workspace's
  toolbar and Shift A add them. A probe is a box round a room (`size`); it's baked by the view (a few probes a frame,
  the editor's overlays hidden), not stored: the bake is on the GPU (an 8 × 6 m room was done within the 6 s the check waited; not timed closer), so
  every page bakes it when the scene opens. Each grid fades out past its box, so one room's doesn't light the next or
  the garden. None on `low`; a coarser grid on `medium`.
- Shadows, the spots under people and the bounce light are the look's, drawn by `scene/environment.js` (the view's
  sun is handed to `update()`): `look.shadows: { soft, contact, wide }`. Without `shadows` the sun is as before. Contact
  shadows are a soft spot on each character (cheap: phones too), not a rendered pass.
- Presets write their parts into the scene (`presetPatch`) instead of being referred to, so a scene file opens the
  same anywhere (an export, another project) without the preset; `look.preset` keeps the name. They bundle sky, sun
  and sky light, HDRI, fog, night, shadows, the lamps (`look.lamps: { power, color }`, new) and how dark it opens
  (`look.dark`, new: night presets would otherwise open at noon); filters wait for phase 8. The project's own are
  `content/looks/*.json` (`GET /__looks`, `POST /__look`; the Look panel's *Save as a look…*).
- `look.quality`, waiting since phase 6: the most a page (the player, `open()`) draws the scene at (`atMost()` in
  `core/renderer.js`); the editor's views stay `high`.
- Checked: `test/lights.test.mjs` (the new look parts and their keys, every preset applied and valid, saving one,
  area lights and probes built, the lamps' power and colour with keys, the sun's box fitted and soft, wide shadows on a
  big scene and never on low, the spots under characters, quality); the editor in Electron on WebGPU and on WebGL,
  Graphite and Storybook, 1600 and 1280 px: each preset on the park and the cafe, a panel light and a bounce light
  baked in the cafe, no console errors.
- After it (2026-11-20): an area light with `shadow: true` casts shadows (three's can't): a wide, very soft spot light on
  its panel carries 60 % of its light (`AREA_SHADOW_SHARE`, its power × width × height, keys too) and casts them, the
  panel draws the rest. A probe is baked again by itself when the scene is built again (any edit in the editor) or
  when the light round it changes (a lamp on, off, brighter, the night, the HDRI's power; in steps of about 20 %, and
  once it has stayed so for 0.6 s, so a candle's flicker or a fader being dragged doesn't restart it). The player's
  night (its look's `dark`, `setNight`) dims the sun and the sky to moonlight (`createLighting().set(json, night)`,
  the editor's night preview uses the same) and switches an island's lamps on. Golden hour is warmer.

### Phase 8: Camera filters
- [x] With the renderer's post-processing (TSL): **tilt-shift / depth of field** (focus on a thing or a distance),
      **bloom**, **ambient occlusion** (GTAO), **outlines** (cartoon lines, and the editor's selection), **colour
      grading** (LUT), vignette, film grain, pixelate, halftone.
- [x] Per camera, in order, each one on/off; every number keyable (a timeline track `camera-name.filter.key`).
- [x] Quality: AO and DOF at half resolution on `medium`, off on `low`.

**Done 2026-12-01, with these differences from the plan:**
- The data is `scene/filters.js` (no three.js, and no imports at all: see below): `FILTERS` (ten kinds, each a label
  with an icon, a tip, a stage, its numbers with their range and default, its colours), `filtersOf`, `drawOrder`,
  `forQuality`, `filterProblems` (validateScene checks each camera's). The friendly names: `shade` (GTAO), `focus`
  (depth of field), `tiltShift`, `bloom`, `lines`, `grade`, `vignette`, `grain`, `pixels`, `halftone`. A camera's
  `filters: [{ kind, on, ...numbers }]`, one of each kind; `on: false` keeps one without drawing it; the focus kinds
  follow a thing by its name (`focus: "fox"`). No `format` bump (a new optional field).
- "In order" is two stages: the light ones (shade, focus, tilt-shift, glow) work on the scene's light before tone
  mapping, always in that order; then tone mapping; then the picture ones in the camera's order.
- Drawn by `core/post.js` (`createPost(renderer, scene).render(camera, filters, { where })`): three's `RenderPipeline`
  and its TSL nodes (GTAO, DepthOfField, GaussianBlur for tilt-shift, Bloom, Film, FXAA), loaded the first time a
  camera has one on; lines, grade, vignette, pixels and halftone are our own TSL. Built again only when the kinds, their
  order, the camera or the quality change; the numbers are uniforms. Only WebGPURenderer draws them (either backend);
  the old WebGLRenderer draws the scene as it is (`canFilter`), and the camera's inspector says so.
- Shade, focus and lines read the depth, which a multisampled pass can't give them: with one of them on, the scene's
  pass has one sample and FXAA smooths the picture at the end. Lines are where the depth bends (1 / depth changes
  evenly across a plane, so steep floors get none) or the surface turns; none past 150 m (the sky).
- **Colour grading is numbers, not a LUT** (contrast, vivid, warmth, tint, light); `.cube` LUTs can come later.
- **Not the editor's selection outline**: the editor keeps its own selection box.
- Phase 5's background trick (a colour background drawn through ACES's inverse) also works in a filter pass: the
  pipeline turns tone mapping off while it draws, so `post.render` hands the real one over
  (`renderer.userData.toneLater`).
- Keys: a track `{ target: "<camera>", prop: "filter.bloom.power" }` (`FILTER_PROPS`); the camera's own track of where
  it is has no `prop` (`poseTrack`, used by `cameraPose`; the editor's camera keys skip the filter tracks).
  `filtersAt(json, cam, t)` lives in `scene/lighting.js`.
- Where they show: the player (the camera live on the timeline, else the one its view came from, else the main one;
  its pictures and videos too), `open()` (a shot from a scene camera; `world.camera.filters` sets a page's own;
  `stage.setFilters(fn, at)`), and the editor's Look view only (the open question, as proposed: the camera looked
  through, else the main one; the rack says "Shown in the Look view" otherwise).
- The editor: a **Filters** rack on the camera's inspector (`FilterRack.vue`): a module per filter (its on key pressed
  in, a "?" with its tip, up / down, take it off; faders with a diamond each; a colour; *Follows* a thing), and an Add
  key per kind it doesn't have yet. Filter tracks show on the timeline as "Glow: power".
- On the way: the editor's dev server hung at start (Vite's `createServer` never returned) once `scene/data.js`
  imported `scene/filters.js` while that imported the timeline (an import cycle with a top-level await in it, in the
  config's bundle). filters.js now imports nothing, and a test says so.
- Checked: `test/filters.test.mjs` (defaults, ranges, the order drawn, quality, keys without disturbing the camera's
  pose, validation, the fallback); the editor in Electron 45 on WebGPU, Graphite at 1600 px and Storybook at 1280 px:
  lines, glow, colour and vignette through the main camera, glow keyed 0 to 2.5, shade, focus on a thing and grain
  through a second camera, halftone, pixels with tilt-shift; no console errors. On WebGL: the scene without them, and
  the rack's note.
- Not yet: look presets that bring filters (phase 7's note); the player's and `open()`'s pages looked at in a browser
  (only the editor's view was); a LUT.

### Phase 9: Physical materials
- [x] `MeshPhysicalMaterial` behind new finishes: **velvet** (sheen: wool, fur), **glazed** (clearcoat: ceramic, car
      paint), **glass** for real (transmission, IOR, thickness), **bubble** (iridescence), **brushed** (anisotropy:
      steel), **toon** (cel-shaded). Existing finishes keep their look.
- [x] **Relief from patterns**: the canvas patterns ([core/materials.js](../core/materials.js)) also make a normal map
      and a roughness map (bricks, planks, tiles, weave get depth). `relief: 0 … 1`.
- [x] Image textures: a material can take a colour, normal and roughness image (`content/textures/`).
- [x] The material panel gets a **preview** (sphere, cube, cloth, a cat) under the scene's HDRI.

**Done 2026-11-20 (before phase 8), with these differences from the plan:**
- Finishes (`core/materials.js`: `FINISHES`, `FINISH_INFO`, `finishLook()` → a type and three.js settings,
  `makeMaterial()`): `velvet` (`sheen`), `glazed` (`coat`), `clear` (real glass: `ior`, `thickness`), `bubble`
  (`shimmer`), `brushed` (`brush`; 0.8 metal, not 1: fully metal it only mirrors the HDRI), `toon` (`steps`: 2 … 6 flat
  bands, three's `MeshToonMaterial`). Real glass is a new finish, **`clear`**: `glass` keeps its look (as the rule
  says). A part can have them too, not only a material. The first five are exactly as before (tested).
- Relief: `relief: 0 … 1` on a patterned material; the pattern drawn white on black is its height, its slopes a normal
  map and its low parts rougher (`reliefTextures()`, 256², shared). No relief: as before.
- Pictures: `image: { color, normal, rough, size }` (from the project's `content/textures/`, `GET /__textures`; the
  inspector's *Pictures*; Export takes the folder along), laid on in metres like a pattern. The editor now tells the
  engine where the project is (`register({ root })`, from a Vite `define`), so a project's pictures, picture parts
  and HDRIs load there.
- The preview: the material workspace's ball, cube, pot, board and wall, plus a heap of cloth (a poly mesh) and a little
  cat made of parts, under one of the engine's HDRIs (the inspector's *Preview · Light*; not saved: a material has no
  scene). It's not the scene's HDRI: a material is used by many scenes.
- New starter materials: velvet, glazed clay (with a little relief), crystal, soap bubble, brushed steel, cartoon
  paint, stone tiles (relief 0.7).
- Checked: `test/materials.test.mjs` (the old finishes unchanged, each new one's three.js material, sharing, relief, pictures,
  a glazed relief floor); the editor in Electron on WebGPU and WebGL, Graphite and Storybook, 1600 and 1280 px: each new
  material, a material with a colour and a normal picture; no console errors.
- Not yet: the swatches (palettes) draw the finishes flat (a sheen, a coat, glass, toon look alike there); `clear` and
  `bubble` need WebGPU / WebGL 2 transmission (they see the solid things behind, not other glass).

### Phase 10: Rigging and kinematics
Characters are rigid parts on bones moved by channels ([characters/skeleton.js](../characters/skeleton.js)); all of
this works on top of channels, so moves and poses keep working.
- [x] **Look-at**: head and eyes follow a thing, a character or the camera (`lookAt` in scripts, a weight to blend).
- [x] **Spring bones**: tails, ears, scarves, neckties, balloons swing and settle (a stiffness and a drag per bone,
      set in the skeleton file and the wardrobe).
- [x] **Two-bone IK** (solved directly) for arms and legs: feet planted on stairs and uneven ground; hands **reach**
      and **hold** a thing (`reach(thing)`, `hold(thing)`, `letGo()` in the API and as script boxes).
- [x] **Constraints**: attach to a bone, aim at, keep a distance.
- [x] **GLTF characters** with their skin and animations can join a scene (a cast member that isn't one of ours).

**Done 2026-12-01, with these differences from the plan:**
- One module, `characters/rig.js`, run after `applyPose` each frame (moves and poses unchanged under it): springs,
  look-at, `twoBone()` (the mid joint a hinge round its x, as the elbow and knee channels are; its bend kept in the
  channel's range; the middle joint towards a pole), `groundProbe()` (the floor under a point: upward faces of what's
  shown, not people, the meshes gathered once a second), `targetPoint()`. `makeRig(c, { feet })`.
- Springs: a part's children move into a `swing` group that the spring turns, so whatever animates the part itself
  (the tail's wag, the ears' twitch) still does. Friendly numbers 0 … 1: `stiffness`, `drag`, and `weight` −1 … 1
  (− floats: the balloon). `springs: { tail, ears }` in `body.json`, an animal's own `springs` (the bunny's ears
  floppier, the elephant's heavy), and `kit.spring(group, …)` for wardrobe items (the tie, the scarf's end, the
  balloon on its string). Everyone has them, scene people and locals too (stepped by `applyPose`); parts under 5 cm
  (a cotton puff) don't swing.
- Look-at: the head turns as far as 85 % of its channels go, the eyes glance the rest; nothing right behind (fades from
  120° to 150°). `person.lookAt(target, { weight })`; targets come from `world.targetOf()` (someone's face, a thing's
  middle, `"camera"`, a metre over a spot, `[x, z, y]`). No waist twist yet.
- Feet: on for `world.character` people standing or walking (not lying, swimming, lounging): each ankle goes to the floor
  under it (±35 cm), the hips go down for the lower one, the foot keeps its turn. Scene people (the cast, locals) don't
  plant their feet yet (they have no world probe).
- Reach and hold: `reach(target, { hand })` (none: the nearer hand) eases in on the clock (a newer reach of that hand
  takes over: Interrupted). `hold(thing)`: reach, then the thing goes into the paw and the arm eases back to its move
  from where it was (not chasing what it now carries). `letGo()`: the hands back, the thing back in the scene, falling
  upright to the floor under it (none: the scene's ground). It stays in the paw through `wear()`. They don't walk over
  to reach.
- Constraints are the things' (`api/thing.js`): `attachTo(someone | thing, { bone, at })` / `detach()`,
  `aimAt(target, { tilt })`, `keepNear(target, { min, max, speed })`; `person.bone("left hand")` in everyday words.
  They're API and script boxes, not scene-file fields yet.
- Script boxes: *Keep looking at* (`look`), *Reach for*, *Pick up* (`hold`), *Let go*, *Attach a thing*, *Keep facing*
  (`aim`), *Keep near*; the old `face` box is now called *Turn to face*. Their target field is `to` (a box's `at` is
  where the editor draws it).
- glTF characters: `characters/model.js`. `world.character(name, { model, height })` or a cast member's `model`; the file
  loads once (GLTFLoader and SkeletonUtils only then), each person is a clone. A move plays its clip of that name
  (exactly, a word of it, or a likely one: walk → *Walking*); its own clips by name too. Its head bone (`…Head`) looks at
  things. `content/models/` (`GET /__models`, Export takes it; the Appear box's *As a model*). Not yet: arm IK and
  holding for models, feet for models, models in scene files' locals.
- The editor: the Moves preview has a rig (springs swing there) and a *Look at me* key. The springs' numbers are in the
  files (skeleton, animal, wardrobe item), not on a panel yet.
- Checked: `test/rig.test.mjs` (springs from the files, a spring's lag and settling, IK to a point and out of reach, look-at
  left / behind / down / back, a foot on a step up and one down, the ground probe, hold → walk → wear → let go, reach,
  attach / aim / keep near, a glTF character's clips and head) and a script of the new boxes, as boxes and as code; a
  page in Electron on WebGPU (a cat on a step looking at the camera, a fox holding a cup with its balloon); the editor at
  1600 and 1280 px, Graphite and Storybook: the Moves view with *Look at me*, a script with every new box. (On the way:
  the Curve editor's key icons had grown huge from a too-broad `svg` rule; fixed.)
- Not yet: a waist that turns with the look; the springs on a panel; scene-file constraints; a script box's `at`
  field (Appear, Time of day) still shares its name with the box's place on the graph (older than this phase).

### Phase 11: Water — later (2026-12-01)
- [ ] **Stylized water** (TSL): depth colour, foam where it meets edges and things, waves, ripples where someone walks
      or something falls in.
- [ ] `style: "real"`: three's `Water` (reflections) for a lake or the sea.
- [ ] Shapes: pools (today's, upgraded), ponds (an outline), rivers (along a curve, flowing), a sea round an island,
      waterfalls.

### Phase 12: Node materials, plugin kinds, code — the rest later (2026-12-01)
- [x] **Node material editor** (the material's *Nodes* workspace) on Vue Flow, like the script graph: noise, gradient,
      time, position, normal, fresnel, mix, maths, the material's own colour/finish as inputs; compiles to TSL.
      A material with `nodes` uses the graph; one without stays simple. Save as a library material (`@lava`).
- [ ] **Plugin kinds**: `registerKind("lava-lamp", { build, props, editor })` gives a project's own kind of thing a
      panel, a timeline track and saving, like the built-in ones (in `content/kinds/`).
- [ ] **Escape hatches**: a *code* script box, and `world.three` (the scene, renderer, camera) for raw three.js.

**The node editor done 2026-11-20 (plugin kinds and the escape hatches not yet), with these differences from the plan:**
- The graph is the material's `nodes: { boxes: [{ id, kind, at, …its values }], links: [{ from, out, to, in }] }`,
  read left to right into its one Output (`color`, `rough`, `metal`, `glow`, `opacity`, `puff`: pushed out along the
  surface). `core/nodes.js`: `NODE_KINDS` (its own colour/roughness/metal, colour, number, time, where, facing, rim
  (fresnel), noise (smooth or cells), stripes, checks, gradient, maths, mix, range, output), `nodesProblems()`
  (validateScene checks a scene's own materials' graphs), `compileNodes()` → TSL, `nodeMaterial()`. A way in that
  nothing is joined to takes the box's own value; joined across types it converts (a number → a grey, a colour → its
  brightness). The finish stays: a velvet material with a graph is a physical node material with its sheen.
- Only WebGPURenderer draws node materials (its WebGL 2 backend too). The old WebGLRenderer (phones,
  `?renderer=webgl`, a page without three/webgpu) draws the material without its graph (`nodeMaterialsOK()` in
  `core/renderer.js`); the editor says so under the graph. three/tsl loads with the engine where node materials can
  be drawn (it's small next to three/webgpu, which is loaded already).
- The editor: a material's *Nodes* workspace puts the graph under its preview (the bottom panel, as the timeline):
  boxes on the left (click or drag in), drag a right dot onto a left dot to join (one thing per way in), Del takes out,
  values on the boxes; *Use nodes* starts with its own colour into the output, *No nodes* takes the graph out. The
  material's inspector has a *Nodes* line. The look of the boxes is a first pass.
- Checked: `test/nodes.test.mjs` (every box compiles, problems, loops, types, a node material with its finish, the
  fallback, a scene's materials checked); the editor in Electron: a lava graph (where → noise → mix → colour and glow)
  on WebGPU, and the fallback on WebGL.
- Not yet: graphs for water, sky and particles (the open question below); a box's preview; groups of boxes.

### Phase 13: Particles — later (2026-12-01)
- [ ] Particles as data: confetti, leaves, rain, snow, steam, sparkles, smoke; an emitter (a point, a shape, a thing)
      with a rate, a life, a speed, gravity, colours over life. Presets; keyable; quality-aware.
- [ ] The existing weather uses them.

### Phase 14: Physics (optional) — later (2026-12-01)
- [ ] Rapier (WASM), loaded only by scenes that use it: things that fall and roll, a ball you can kick, doors that
      swing, ropes; later ragdoll characters (on the springs and IK of phase 10).
- [ ] Per thing: `physics: { kind: "dynamic" | "fixed", mass, bounce }`.

---

## Part C: the editor again

### Phase 15: Panels you move, stack and pop out
Decided 2026-11-20: **three docks** (left, right, bottom) round the view, not Blender's free tiling; pop-outs **in the
browser too** (popups), not only the desktop app; a panel in its own window **follows the tab in front** (Blender).
- [x] **Panels by name** (`editor/src/panels.js`): Outliner, Inspector, Library, Sun & sky, Look, Timeline, Nodes;
      each with its icon, title, the kinds of file it's for and its home dock.
- [x] **A layout is data**, one per workspace (`doc:workspace`), kept in this browser: each dock up to two stacks of
      tabs, the docks' sizes and the split between two stacks. The grid in `App.vue` is drawn from it; a dock with
      nothing for the file in front takes no room. Sizes are per workspace (the open note of phase 2).
- [x] **Tab bars**: every stack has one (icon + title, ⧉ its own window, × close). Drag a tab: orange drop zones (a
      tab in that stack, a second stack in that dock, an empty dock along the view's edge); let go outside the
      window: its own window. Right-click: move to left / right / bottom / own window, close.
- [x] **Panels menu** (the workspace bar's layout key and the command search): show any panel, reset the layout.
- [x] Library, Sun & sky and Look stay the Inspector's rail keys too; a rail key hides while its panel is shown
      elsewhere.
- [x] **Own windows**: `window.open` + Vue `<Teleport>`, so a window is the same app with the same `state` (no
      syncing); its styles and theme copied in, its keys sent on to the editor's, number fields drag there too
      (`scrub.js` per window). Closing it docks the panel back; the editor closing closes them (and they come back
      next time where they were). Electron: `setWindowOpenHandler` allows them, kept on a screen that's there.
- [ ] Later: a **second view** in a window (the scene through a camera, or as its page shows it).

*Done when:* in a scene's Layout the Outliner goes to the right under the Inspector, the Library to the bottom, the
Timeline into its own window on a second screen and back; each workspace keeps its own layout after a restart;
screenshots in both themes, 1600 and 1280 px.

**Done 2026-11-20 (not the second view), with these differences from the plan:**
- The components are mapped in `DockStack.vue`, not `panels.js` (the Inspector imports `panels.js`: no cycle).
- A window holds one stack; tabs aren't dragged into or out of a window: ⧉ / let go outside sends a panel out, the
  window's *Back* key or closing it brings it back (into the dock it came from).
- Windows are the editor's, not a workspace's: they stay while you switch workspaces; their panel leaves the docks.
- A browser that blocks popups when the editor starts: the workspace bar shows *Open n windows* (a click opens them).
- Right-click menus (the Outliner's…) of a panel in a window still open in the editor's window.
- The old `editor-panels` sizes seed each workspace's first layout; Settings' reset puts every workspace back.
- Checked in Electron: drag to the right dock, the Library under the view, the Timeline in a window and back, F3 from
  the window, kept after a reload, Graphite and Storybook at 1600 and 1280 px, a material's Nodes, a script (no docks).

---

### Phase 16: The timeline, after Theatre.js
Added 2026-12-01 from a reference the user found: [Theatre.js](https://www.theatrejs.com), a motion-design editor for
the web (a sequence editor with keyframe rows, a graph editor with bezier tweens, a details panel where any number can
be "sequenced"). **Its ideas, not the library**: its studio (the editor part) is AGPL-3.0 (only `@theatre/core` is
Apache-2.0), it keeps its own state format where ours is the scene file (rule 1), and our timeline already plays
people, things, cameras, the look and the filters. What to take:
- [x] **Easing per key** on a scene's number tracks: `[t, v, ease]`, `ease` one of `linear`, `smooth` (today's, the
      default), `in`, `out`, `hold`, or a bezier `[x1, y1, x2, y2]`: the same kinds as the Moves curve editor has.
      Done 2026-12-01, with these differences: the ease is the key that *leaves* (as in Moves: one per stretch, not a
      side each); the bezier is CSS's normalised one, not Moves' handles in seconds; the maths moved to a three-free
      `scene/keys.js` (the look's own copy is gone); it applies to every key track, cameras and cuts' neighbours
      included (cuts themselves have none). The editor: a key's *Leaves* keys, the bezier's numbers, its curve drawn;
      on the lane a hold is a square, another ease a hollow diamond. Not yet: dragging the bezier's handles (the
      graph view, below).
- [x] **A graph view** for number tracks (things, lights, the look, filters): the Moves' `CurveEditor.vue` made
      general, values on a scale, handles to drag, several tracks at once in their own colours.
      Done 2026-12-01, with these differences: not Moves' `CurveEditor.vue` made general but a new catUIX component,
      **`CurveGraph`** (it knows nothing of the engine: tracks of `[t, v, ease]`, it says `move`, `ease`, `add`,
      `remove`, `seek`), since Moves' curves are another model (a side each, handles in seconds); Moves keeps its own
      editor for now. The timeline's header has **Keys / Graph**; the graph's list shows or hides each track, and
      *Each fitted* puts each on its own scale (default on). Handles: the picked key's two stretches; dragging one makes
      that stretch a bezier from the very curve it was (each named ease is a bezier exactly). Not yet: zoom and pan
      (it shows the whole length and all values), a box to pick several keys (that's *Selections of keys*), handles
      on a flat stretch move only in time (a normalised bezier can't say height there).
- [x] **Aggregate rows**: a thing's (or a camera's) row shows all its tracks' keys together, folded; unfold it for one
      row per number. Keys at the same moment move together.
      Done 2026-12-01, with these differences: only for a target with two tracks or more (one track stays its own
      row); the look's tracks are one too; "the same moment" is within 0.02 s (as keying at a moment finds a key);
      folded is the default and it's kept while the editor is open, not in the file. A moment: drag (its keys go
      together, one undo step), **Del** (they go), click (its first key is picked); double-click the folded lane: a
      key of each number there, one step. On the Keys view only; the graph shows each number anyway.
- [x] **Selections of keys**: box-select, Shift-click, drag them in time, stretch them (Alt-drag the selection's
      edge), copy and paste at the playhead.
      Done 2026-12-01, with these differences: the keys are picked with the editor's own picking (`state.sel` +
      `state.multi`: keys pick together among themselves, never with things), so **Del** takes them all out as one
      step and **Leaves** sets all their eases. A box is drawn on the lanes (a click there still moves the playhead;
      dragging on the lanes no longer scrubs it: the ruler does). "The selection's edge" is its first or last key:
      Alt-drag either and the others stretch from the other end. **Ctrl C / Ctrl V**: pasted on the tracks of the same
      thing and number (none here: left out, said), a key at the same moment replaced, the pasted ones picked. A
      folded row's moment picks all its keys. Keys view only; the graph picks one key at a time still. Also fixed: a
      key deleted from the graph with **Del** was taken out twice.
- [x] **A focus range**: a part of the timeline that Play loops while working (kept per file, not in the scene).
      Done 2026-12-01: kept in this browser per file (an asset's: per animation), `editor/src/focus.js`. The
      timeline's **Focus** key turns it on (the picked keys' span, else a quarter of the timeline from the playhead)
      or off; on the ruler it's a lit band: drag it or its ends; **Shift-drag** the ruler draws a new one; the graph
      shades it too. Play starts at the playhead if it's inside, else at its start, and goes back to its start at
      its end (the viewport rebuilds that moment, as a seek does). Pages and exports play the whole timeline.
- [x] **Markers**: named moments in the file (`timeline.markers: [{ at, name }]`), on the ruler, snapped to; for pages,
      `await world.timeline.reached("door opens")` and `world.timeline.play({ from, to, loop, bounce })`.
      Done 2026-12-01, with these differences: `world.timeline` is a playhead of its own (`api/playhead.js`, no
      three.js) that the world ticks; also `pause`, `resume`, `seek`, `time`, `markers`, `at(name)`; `play()` →
      a promise, done at its end (a newer one takes over: Interrupted); `from` after `to` plays backwards. What follows
      it: the timeline's things (`timelinePlayer().drive`), the look's keys (`stage.setKeyTime`) and the camera's
      filters. **Not people's clips**: they're walking routines that can't jump, so they still play from the start on
      the world's clock. In the editor: a flag on the ruler (double-click the ruler: one; drag it; click: its name and
      the page code to use it); keys, clips, the focus range and the playhead snap to it (6 px); the graph draws it.
      Exported pages (`scene/player.js`) don't have `world.timeline`: they play the whole timeline.
- [ ] **A sound to time to**: an audio file on the timeline with its waveform (`timeline.sound`), played with it and
      in exported videos. **Skipped (2026-12-01, the user's call)**: not part of phase 16 now; later, if wanted.
- [x] **Keyed numbers look keyed** everywhere: a fader whose number has a track shows it (a lit diamond, its fill in
      the key colour); right-click: key it here, remove its keys, show its track.
      Done 2026-12-01, with these differences: the ◆ beside each keyable number is one editor component, `KeyDot`
      (the look's numbers, the render's, a camera's filters, and now a light's power), coloured as Blender does:
      hollow (no track), green (it has a track), yellow and full (a key at the playhead); a fader in the same row takes
      that colour as its fill (style.css, `:has`); a ring knob or a range keeps its own. Right-click: key it here,
      take out the key here, take out all its keys, show its track (the timeline opens, its row unfolded and picked).
      Not yet: the numbers typed in fields (a thing's x, y, z, its turns), which auto key (⏺) covers.

**Phase 16 done 2026-12-01**, but for the sound (skipped).

## Part D: the engine's shape

### Phase 17: catUIX, the design system
Decided 2026-12-01: the controls the editor has grown (Graphite's keys, faders, knobs, the colour picker…) become a
package of their own, **catUIX** (`packages/catuix`), to reuse in other projects and develop separately, its stories in
**[Histoire](https://histoire.dev)**. Nothing in it knows about the engine: what it asks of an app is a few hooks.
- [x] **The package**: `packages/catuix`, its own `package.json` and `node_modules` (Histoire, Vite, Vue: none of it in
      the engine or the desktop app). The editor takes it through an alias, as it takes the engine (`catuix` →
      `packages/catuix/src`), so a project still needs no `node_modules` of its own.
- [x] **The components**: Fader, Range, RingKnob, Knob, Encoder, Rotary, Seg, Toggle, Swatches, Nudge, Help, Palette,
      ColorPicker, Icon, Label; the drag helpers, number fields that drag (scrub), the colour maths (OKLCH), the icons.
- [x] **The tokens and both themes** (`tokens.css`) and plain elements (`base.css`: keys, fields, sliders, menus, tab
      strips); the editor keeps only its frame's (the view's ground and grid, the top bar, the status line, panels).
- [x] **Hooks, not imports**: `app.use(CatUIX, { dragStart, dragEnd, openPage, colors })`: the editor's undo (a drag is
      one step), its help pages, the scene's colours and light for the picker. Palette draws an item's picture through a
      slot (the editor puts its badges there).
- [x] **Stories**: tokens, keys and fields, icons, every control with its variants and docs; Histoire's moon / sun
      switch is the theme.
- [ ] More of the editor's pieces when they're general: the panel docks and windows (`DockStack`, `PanelWindow`), the
      curve editor (phase 16 makes it general: done 2026-12-01 as `CurveGraph`, with `ease.js`), the file tabs, the
      outliner's rows.
- [x] Its own tests (the colour maths, the controls' keys and drags) and a check that a story looks the same in both
      themes. Done 2026-12-01 with Vitest in happy-dom (`npm test` in the package, 42 cases); the theme check is on
      the tokens (both themes set the same ones, and every token a control reads is set), not on pictures: a story's
      screenshot in both themes stays a by-hand check (rule 8). It found a bug: an emptied Fader screen set 0.
- [ ] Publishing: the npm name `catuix` is someone else's: a scope or another name first.

**Started 2026-12-01.** Checked: every story builds and shows (both themes, the colour picker open in its story), the
editor on the house scene with the controls from the package (the Look workspace), the engine's 236 tests.

### Phase 18: A core and plugins
Decided 2026-12-01: the engine becomes **a small core**, and **every feature a plugin, each its own npm package**, so
features are completely apart: **the core's API is the only contract** between them.
- **The core keeps**: the renderer and the stage, scene files (load, `upgradeScene`, validation, saving), the registry
  of plugins, the levels (floors), the walking network, the timeline and the clock, the `world` API, and the services
  plugins add to (light blockers, keyable numbers, picking).
- **Plugins**: architecture (walls, rooms, roofs, stairs, slabs), roads, fences, outdoor, characters, the look (sky,
  HDRI, fog, night), lights, camera filters, node materials; later water, particles, physics.
- **What a plugin says** (the contract): its part of the file (its fields, defaults, upgrade steps, checks), how it's
  built in 3D and what of it changes in place after an edit (the editor's `edit()`), its keyable numbers (the timeline),
  its panels, tools and outliner rows in the editor, and its part of the `world` API.
- **Steps**: the contract with one small plugin to prove it (fences or roads); then the others one at a time, the tests
  green after each; scene files unchanged (rule 4).
- [x] **The contract, the engine's side, proved with fences** (2026-12-01): [docs/plugins.md](plugins.md). The registry
      is `core/plugins.js` (`definePlugin`, `registerPlugin`, `pluginList`, `fieldOwner`); a plugin has `fields` (its
      part of the file, each with `check`) and `build(root, json, api)` (→ its doors). **A plugin imports nothing of the
      engine**: the core hands it an `api` (`THREE`, `kit.box / mat / railingAlong`, `floorY`, `groundAt`), so the api
      is the contract and no package needs resolving in pages or tests. Fences are `packages/fences`
      (`@cat-engine/fences`, private); `railingAlong` moved to the core's kit (the stairs and terraces use it too: a
      building block, not one feature's). The engine's own plugins are named in one file, `plugins.js`, which
      `loadScene` and `validateScene` import; the export, `cli build` and the desktop app carry `packages/*` (not
      catUIX). `test/plugins.test.mjs` holds the rules (a plugin imports nothing; the core imports no plugin; a field
      is one plugin's). Fences chosen over roads: roads reach into the walking network, world files and the world's
      paving; fences only into the build and the checks. Fences' scene files unchanged; their tests pass as they were.
- **The contract, the editor's side** (decided 2026-12-01 with the user, [docs/plugins.md](plugins.md)): each plugin
  brings **its own frontend**, its own `.vue` components, and says what it puts in the editor's **slots**: `doc` (a
  kind of file, a tab: Character, World), `workspace` (a mode: Architecture, Lights, Animate), `panel`, `inspector` (a
  rail key, or its part for a picked kind), `outliner`, `tool`, `menu` (`top-bar`, `add`, `context`, `search`,
  `file`, `view-header`), `status`, `viewport`, `settings`, `help`. Its components import only `vue`, `catuix` and
  `@cat-engine/editor-api` (`useEditor()`: the file, edits with undo, picking, the playhead, the view). A plugin
  that's off leaves no tab, mode or button, and its code never loads. Steps:
  - [x] **1. The slots and the editor's api** (2026-12-01): `editor/src/slots.js` (the slots, what each entry needs,
        `after` / `before`), `editor/src/plugins.js` (finds every `packages/*/editor/index.js`, registers, loads
        components when first shown), `packages/editor-api`. Shown now: workspaces, panels, the inspector (a rail key,
        a picked kind), `top-bar` buttons, every button in F3, the status line. Checked live with a plugin made in the
        page (all five, in both themes; one with a bad entry left out and said). A package is a plugin when its
        `package.json` says `catEngine` (fences' does).
  - [x] **2. Fences' frontend** (2026-12-01): `packages/fences/editor/` (the fence tool and its hint, Shift A, its
        outliner rows, its inspector part with a plan of its own). With these differences: fences also lived in the
        3D view (picking, point handles, moving), floor copies, mirroring, Del and the script's door names, so a
        plugin's field now says its **items** (`kind`, `points`, `level`, `plan`, `layer`, `standOn`, `doors`) and the
        build marks them (`api.own`): the editor does all that **by itself** for any plugin's things, no fence code
        left in it (`test/plugins.test.mjs` now checks `editor/src` names no plugin either; `scene/fences.js` gone). A
        frontend may import its own package's files (fences' take their kinds from their engine part). The `tool`,
        `outliner` (the Plan's) and `add` (Shift A) slots shown. Not kept: ArchScope's drag of a fence's height on its
        side view (the plugin's plan has no side; the height is its fader). Checked live: draw a hedge with the
        plugin's tool, its inspector and rows, a point out, a gate, Del, Undo; both themes.
  - [x] **3. Which plugins a project uses** (2026-12-02): `"plugins": [ids]` in `engine.config.json` (none: all), the
        core's `setPluginsOn` (an off plugin known, not built nor checked; a scene's field of it said in its
        problems and kept), the editor's slots skip it, **Settings → Plugins** (a switch each, from each package's
        `catEngine`: label, icon, about; it writes the file through `/__plugins` and the editor starts again, tabs
        kept), and **Scene stats** (`packages/scene-stats`): a plugin that's only a button. Checked live: fences off
        (no tool, rows or hedges; the scene's problem; its 2 fences kept), on again (the setting taken out).
        `test/pluginchoice.test.mjs`. Not yet: pages choosing (they build every plugin's fields), loading engine parts
        on demand.
- **Characters into a plugin** (started 2026-12-02; the user's calls: engine first, and a plugin may import `three`):
  - [x] **1. Its engine part** (2026-12-02): `packages/character` (the rig, poses and moves, walking, models, the
        wardrobe: `characters/` moved, history kept), the core asking its **`people` service** (`service()`,
        `providerOf()`: the scene builder's people living in scenes, the cast, the editor's view, `world.character`;
        the world API itself stays the core's, as this phase says). What the core shares stayed the core's:
        `core/skeleton.js` (the registry of moves uses it), `core/probe.js` (`groundProbe`, `targetPoint`: the world
        and things use them), `ball`, `shade`, `mix`, `lum` in `core/kit.js` (asset building uses them). The plugin's
        files get the engine's api handed over before they load (`plugin-api.js`; they wait for it when the engine's
        own modules are still waiting on a top-level `await`). Off: nobody drawn, the scene says its people need the
        plugin and keeps them, `world.character` throws that it needs it. `engine.js` still says the plugin's
        functions (the editor uses them) till step 2. Checked: 273 tests (`test/pluginchoice.test.mjs`: the park with
        Characters off), the editor live (people moving in a scene, an Animation file, no errors).
  - 2. Its frontend:
    - [x] **2a. The `doc` slot and the Animation kind of file** (2026-12-02): a plugin brings a kind of file (its
          content folder, its own main view, inspector, outliner and library parts, workspaces, a key on the top bar;
          hooks for opening, tabs, undo, live registering). The Animation kind is the Characters plugin's: `MovesView`,
          `CurveEditor`, `MoveProps`, `Dial`, `moves.js` moved into `packages/character/editor` (history kept), the
          move actions out of the editor's `actions.js`; they reach the editor only through its api (new: `version`,
          `setProp`, `setBadge`, `fileOf`, `deleteFile`, `engine` (renderer, mover), a frontend's `setup(ed)`). A
          frontend may import `three` too. With Characters off: no Animation key, an Animation file says it needs the
          plugin (the view and the inspector), kept as it is. The core still lists the files (by content folder:
          the browser, thumbnails). Checked live: open one (its view, keys, inspector, library), add a key, undo; off
          and on.
    - [x] **2b. The Character kind of file** (2026-12-02): a kind of file can also be shown in the editor's own 3D
          view (`asScene(json)`: the scene it makes of the file; `viewKey`, `viewNote`) instead of a view of its own.
          The Character kind is the Characters plugin's: the look's inspector (`CharacterProps`), the poses in the
          outliner (`CharacterPoses`, their state the plugin's, kept per tab), the wardrobe in the library
          (`Wardrobe`), `setLook` and `randomOutfit`, the scene a character is shown as; the editor's api grew
          `playing`, `cast`, `files(folder)`. The asset editor's reference cat keeps its own poses (`REF_POSES`: 2c).
          The file browser leaves out a kind whose plugin is off (2a's Animations too). Checked live: a new character,
          its look, a pose (the view and its header follow), a hat from the wardrobe and undo; off and on.
    - [x] **2c. People in scenes** (2026-12-02), with these differences: a scene's people (`locals`, the cast's
          routes, people's timeline tracks) stay **core data**, as step 1 decided (routes on the walking network), so
          their controls stay the editor's, but they **show only with someone to draw them**: `hasPeople()` (the
          `people` service there: the Characters plugin, on). Off: no People in the outliner, no "a local" in the
          library or Shift A, no people's tracks on the timeline (kept in the file), no cat by an asset, no people's
          examples in Rehearse; the people in a scene stay as they are. **`engine.js` keeps saying the plugin's
          functions**: it's the engine's public api as distributed (with its plugins), and the house project's
          `js/apartment/portrait.js` uses them (`buildCharacter`, `poseFor`…); the editor itself uses none of them any
          more (its last imports of them were dead). Checked live: the park's People, Shift A, Rehearse, an asset's
          cat, on and off.
  - [x] 3. Loading it only when a scene has people (pages and exports too). Done 2026-12-02, with these differences:
          the user's call: the Characters functions **move out of the main entry** to `cat-engine/characters.js`
          (importing it loads the plugin), and the house app changed with them (`portrait.js` imports from there;
          `scene.js`, `outings.js`, `zurich.js` import it: they build scenes with people themselves). The core
          knows a plugin before it's loaded (`registerLater`), `readyFor(json)` / `needService` load what a
          scene needs; `open()` and the exported play page call it; the editor loads every plugin in use at its
          start, frontends too (`loadPluginsInUse`), an off one never (checked live: off, only its package.json).
          Tests: test/lazy.test.mjs, each case in a fresh Node (`CAT_LAZY=1`); the other tests load every plugin.
          `plugin-api.js` was missing from the CLI's build list since step 1 (fixed with `characters.js`).
- **Each plugin a package that could be a repository of its own** (the user's call, 2026-12-03): its npm name, its
  `package.json` with its peers (`three`, `vue`, `@cat-engine/editor-api`), its README and its own tests (no engine
  needed), nothing reaching out of its folder. Rule 6 of [docs/plugins.md](plugins.md), held by `test/plugins.test.mjs`.
- [x] **Roads** (2026-12-03): `packages/roads` (`@cat-engine/roads`): `roads` and `driveOn`, its build, its checks,
      its lanes. With these differences: the contract grew what roads need: a plugin's **part of the walking network**
      (`paths(json)`: its points and lines, who uses them, its loose ends, which the core joins to what they meet,
      as roads' were), items that are **lifted** (`lift`: a point's height) and **mirrored** (`mirror`: a road's lanes
      change sides), fields in **world files** (`world`: a scene of their own named after the plugin, `"roads"`, its
      loose ends joined to the scenes; `validateWorld` runs the plugin's checks) and the editor's **`world` slot** (the
      World page's Roads section is the plugin's; the page draws the points and new ones). `kit.floorTexture` joined
      the build api. The editor names no road any more (the tool, its hint, Shift A, the outliner rows, the inspector,
      the World page: the plugin's; picking, moving, points up and down: its items'). Not kept: the road's part of the
      architecture screen (ArchScope): its inspector draws its own plan and its lanes across. Checked live: a street
      drawn, its inspector, a point lifted 1 m, the World page's Roads. 279 tests, and the package's own 6.
- [ ] **The walking network a plugin** (the user's call, 2026-12-03: the paths, spots and places), which this phase
      first kept in the core. Others build on it (roads add their lanes, stairs their lines), so it comes with the
      plugins that need others (below). Characters don't need it (the user's call, 2026-12-03): with it off, people
      stand where they are.
  - [x] **Its engine part** (2026-12-03): `packages/walking` (`@cat-engine/walking`): `paths`, `spots`, `places`, their
        checks (a plugin-level `check(json, helpers)`, the whole scene, with `resolveScene`'s data), and the `walking`
        service (`resolve`: the network with what the others' `paths` add, loose ends joined; `walkGraph`, `walkRoute`,
        `stayGaps`, `splitStays`). The core asks the service; off, no spots, places or routes, and `world.pointOf`
        says why. Roads need it. The editor's Paths workspace, mode, view toggles and outliner section show only when
        it's on (`hasWalking()`). Checked live: the graph (the core → Walking network → Roads), and with it off no
        Paths tab, Roads off with it.
  - [x] **Stairs, a plugin needing it** (the user's call, 2026-12-03): `packages/stairs` (`@cat-engine/stairs`): their
        layout, build, checks, walking line (`paths`) and the stairwells, through a new hook (`wells(json, y)`: the
        floors leave them open). The contract grew `kit.material(name, tint)` and the plugin api's `floors` (levels,
        a floor's height, its outlines: what stairs measure against). The editor asks the `stairs` service for their
        numbers (its tool, Shift A, outliner rows, inspector, snapping to the floor's edge), shown only when it's on
        (`hasStairs()`). 283 tests, and the package's own 6.
  - [x] **The stairs' frontend** (2026-12-03): `packages/stairs/editor`: the stairs tool, Shift A, their outliner
        section, their inspector with their own screen (plan and side step by step, how comfortable, the top and the
        end to drag: ArchScope draws no stairs any more). The contract grew **placed items** (`at`, `turn`: the editor
        moves, turns, mirrors, deletes them and counts them on their floor), `snap(json, item)` (stairs onto the
        floor's edge up there, as before), `copy: false`, **one-click tools** (`once`), `ed.floor` (the floor in view)
        and the floors' `y`; `<MaterialPick>` is there for plugins. The editor names no stairs any more; the `stairs`
        service went (nothing asked it). With these differences: a floor copied above or below never took stairs and
        still doesn't (`copy: false`); the outliner lists them in their own section, not with the roofs.
        Found on the way: the editor's server hung at start (Vite runs the workshops' api from its bundled config,
        and plugin-api.js importing scene/data.js made a cycle a top-level await blocked): the floors now reach
        plugin-api.js through core/plugins.js (`provideFloors`), and `test/configbundle.test.mjs` keeps plugin-api.js
        clear of that cycle. Checked live: the tool, the inspector and its screen, moving and turning, the floor's
        count, off. 284 tests, and the package's own 7.
  - [x] **The walking network's frontend into its package** (2026-12-03): `packages/walking/editor` has it all: the
        Paths workspace (its mode, "paths"), its tools (• walking points, :compass: a walk checked and the whole network,
        :link: links, a new spot or place), its drawing over the view with the handles and moves of its points, spots and
        places (the `viewport` slot, now shown), the inspectors of a walking point, a link, a spot and a place, the
        paths' map open big, its outliner section, its words in Shift A and the search, and the view's :eye: toggles.
        The slots grew for it: a tool's own `click`, `pick`, `off`, or a `run` button; a viewport entry's `pick`,
        `remove`, `puts`, `hint`, `shows`; an outliner section of its own (`under: "top"`, `groups`); search entries'
        `when` and `label(ed)`; `ed.mode`, `tool`, `show`, `placing`, `redraw()`, `placeFrom`, `draft` set;
        `editorService(name)` (a frontend's `provides` while it's on). The core keeps two forwarders (`isMark`,
        `setMarkOwner`: putting marks on things, its parenting), and `reframe` moved into the package. With these
        differences: Shift A in paths mode lists the things to add as well (the walking ones in their group); the walk
        checked is drawn by the plugin over the view (no `setWalk` in the view any more: `redraw()`); the view still
        knows the mode by name ("paths": all marks shown, the ghosting) and the show keys' defaults. Checked live: the
        tab, the five tools, the outliner, a point added and linked, a walk checked, the inspectors, the map, deleting,
        a spot put from a point, all of it off (no tab, no section). 284 tests, and the package's own 5.
- [x] **Plugins that need others** (2026-12-03): a plugin says which it needs (`catEngine.needs`, and `needs` in its
      engine part: a test holds them the same); one whose need is off is off too; Settings' switches carry them along;
      and **a graph of them** (Settings → Plugins, `PluginGraph.vue`; `pluginGraph()` in the core; docs/plugins.md):
      each plugin with its icon and name, read top to bottom, the core at the top. Checked live, both themes.
- [x] **Setups, a new plugin** (2026-12-04, the user's idea: the house for yoga, for Christmas…): `packages/setups`.
      A setup is a named layer of changes in the scene's file (`setups`: what it adds, at a place or not, changes by a
      thing's name, hides, and its people); a page switches them (`scene.plugin("setups")`, `world.plugin`), several at
      once, the later winning. The user's calls: **the amount** (a little, some, lots) is the app's, not the engine's:
      a setup is on or off, so the house has one setup per amount (`xmas`, `xmasSome`, `xmasLots`). **People** are in
      setups too (drawn in the editor; data for the page). The contract grew for it: build's api `place(item)` (a
      thing of the library built as a layout item is), build's `ready(scene)`, `tick`, `api` (what the page gets:
      `scene.plugin(id)`, `world.plugin(id)`), layout items' `size`; in the editor, **the lens** (`ed.lens`: the file
      shown another way, its edits written back by the plugin; undo and saving by the file), `ed.file0`,
      `ed.showPanel(id)`. Its frontend: the Setups panel (an eye each, the Edit key pressed in while it's edited, what
      it adds / changes / hides, its people), the status line's word, the Setups key by Rehearse.
- [ ] Then the others, one at a time: outdoor, the look, lights, filters, node materials, architecture (the order to
      decide as each starts).

## Open questions (decide when the phase starts)
- **Phase 2:** can a file be open in two tabs at once (two views of one scene)? Proposed: no, the tab is focused instead.
- **Phase 3:** where the app keeps its own settings and recent projects (Electron's `userData`), and whether the
  workshops open as tabs or in their own windows.
- **Phase 8:** whether the editor viewport shows filters all the time or only in *Look* view. Done as proposed: only
  in Look (2026-12-01).
- **Phase 16:** where it goes in the order: decided 2026-12-01, **right after phase 10** (rigging adds the most
  tracks). Easing per key: decided as proposed (2026-12-01): files that don't say are eased as before (smoothstep).
- **Phase 12:** whether node graphs can also drive water, sky and particles (proposed: yes, later, with the same
  editor).
- **Phase 17:** catUIX's npm name (`catuix` is taken: a scope?), and whether it moves to a repository of its own once
  it's published (proposed: it stays here till then).
- **Phase 18:** where the plugins live: as proposed, `packages/*` in this repository (2026-12-01; publishing each on its
  own: later, a scope first). Still open: how a
  project says which it uses (proposed: `engine.config.json`, and a scene loads the plugins its file needs).
