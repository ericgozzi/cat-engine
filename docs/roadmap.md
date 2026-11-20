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
- [ ] With the renderer's post-processing (TSL): **tilt-shift / depth of field** (focus on a thing or a distance),
      **bloom**, **ambient occlusion** (GTAO), **outlines** (cartoon lines, and the editor's selection), **colour
      grading** (LUT), vignette, film grain, pixelate, halftone.
- [ ] Per camera, in order, each one on/off; every number keyable (a timeline track `camera-name.filter.key`).
- [ ] Quality: AO and DOF at half resolution on `medium`, off on `low`.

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
- [ ] **Look-at**: head and eyes follow a thing, a character or the camera (`lookAt` in scripts, a weight to blend).
- [ ] **Spring bones**: tails, ears, scarves, neckties, balloons swing and settle (a stiffness and a drag per bone,
      set in the skeleton file and the wardrobe).
- [ ] **Two-bone IK** (solved directly) for arms and legs: feet planted on stairs and uneven ground; hands **reach**
      and **hold** a thing (`reach(thing)`, `hold(thing)`, `letGo()` in the API and as script boxes).
- [ ] **Constraints**: attach to a bone, aim at, keep a distance.
- [ ] **GLTF characters** with their skin and animations can join a scene (a cast member that isn't one of ours).

### Phase 11: Water
- [ ] **Stylized water** (TSL): depth colour, foam where it meets edges and things, waves, ripples where someone walks
      or something falls in.
- [ ] `style: "real"`: three's `Water` (reflections) for a lake or the sea.
- [ ] Shapes: pools (today's, upgraded), ponds (an outline), rivers (along a curve, flowing), a sea round an island,
      waterfalls.

### Phase 12: Node materials, plugin kinds, code
- [ ] **Node material editor** (the material's *Nodes* workspace) on Vue Flow, like the script graph: noise, gradient,
      time, position, normal, fresnel, mix, maths, the material's own colour/finish as inputs; compiles to TSL.
      A material with `nodes` uses the graph; one without stays simple. Save as a library material (`@lava`).
- [ ] **Plugin kinds**: `registerKind("lava-lamp", { build, props, editor })` gives a project's own kind of thing a
      panel, a timeline track and saving, like the built-in ones (in `content/kinds/`).
- [ ] **Escape hatches**: a *code* script box, and `world.three` (the scene, renderer, camera) for raw three.js.

### Phase 13: Particles
- [ ] Particles as data: confetti, leaves, rain, snow, steam, sparkles, smoke; an emitter (a point, a shape, a thing)
      with a rate, a life, a speed, gravity, colours over life. Presets; keyable; quality-aware.
- [ ] The existing weather uses them.

### Phase 14: Physics (optional)
- [ ] Rapier (WASM), loaded only by scenes that use it: things that fall and roll, a ball you can kick, doors that
      swing, ropes; later ragdoll characters (on the springs and IK of phase 10).
- [ ] Per thing: `physics: { kind: "dynamic" | "fixed", mass, bounce }`.

---

## Open questions (decide when the phase starts)
- **Phase 2:** can a file be open in two tabs at once (two views of one scene)? Proposed: no, the tab is focused instead.
- **Phase 3:** where the app keeps its own settings and recent projects (Electron's `userData`), and whether the
  workshops open as tabs or in their own windows.
- **Phase 8:** whether the editor viewport shows filters all the time or only in *Look* view (proposed: only in Look).
- **Phase 12:** whether node graphs can also drive water, sky and particles (proposed: yes, later, with the same
  editor).
