# The Cat engine

Little 3D worlds in the browser: characters (big heads on thin necks, 23 animals, a wardrobe), their poses and
animations, things made of simple shapes (an asset library), floating islands with locals and routines, day and
night. Plus the **workshops** to make all of it with the mouse. Plain ES modules and [three.js](https://threejs.org),
no build step.

This folder doesn't import anything outside itself, and it's an npm package (`cat-engine`): its own `package.json`
brings three.js (and the editor's Vite and Vue) along.

## The app

`desktop/`: the editor as an app on your computer (Windows): a start screen, **New project…**, **Open folder…**, a
window per project, the engine inside it (a project needs no `node_modules` to be edited). Its installer comes with
the GitHub releases; `cat-engine open <folder>` opens a folder in it. See [desktop/README.md](desktop/README.md).

## Start a new project

```sh
npm install github:ericgozzi/cat-engine     # the engine, and three.js with it
npx cat-engine new                      # index.html, scenes/first.json, the scripts below (nothing is overwritten)
npm run dev                               # your page, live
```

The page it makes is all you write. No import map, no three.js:

```html
<div id="stage"></div>
<script type="module">
  import { open } from "cat-engine";

  const world = await open("#stage", "scenes/first.json");
  const fox = world.character("fox");
  await fox.walkTo("stand");
  fox.say("Hello!");
</script>
```

| | |
|---|---|
| `npm run dev` | serves the project and opens `index.html`. A page without an import map gets one, so `"cat-engine"` and `"three"` are found in `node_modules` |
| `npm run editor` | the scene editor, saving in your `scenes/` |
| `npm run build` | `dist/`: your pages, the engine and the bits of three.js it uses (about 3.5 MB), each page with its import map. Any static host serves it |

Scenes: `scenes/first.json` starts as a copy of the starter park; change it in the editor, or add more files next to
it. `open("#stage", "park")` opens the starter one by its name. What to do with a scene once it's open: the
[guide](docs/api-guide.md).

### Where things are saved

One rule: **the editor and the workshops save only in your project.** The starter pack (`content/` in
`node_modules/cat-engine`) is read-only there: `npm install` would put it back as it was.

```
my-project/
  scenes/                 every scene (subfolders too; islands in scenes/islands/)
  content/
    index.js              registers what's below on top of the starter pack (the server writes it)
    assets/  assets/meshes/  materials/  moves/  characters/     one file each, and an index.js with the list
```

- **＋ New** (a scene, an asset, a material…) makes it in your project.
- **Changing a starter pack's thing** makes your copy, the first time: the bench you change becomes
  `content/assets/bench.json`, with the same id, so it takes the starter's place everywhere in your project. The
  starter pack's stays as it was. (Its wardrobe and the assets written as code can't be copied: change those in the
  engine itself, below.)
- The editor says where you are (📁 Project or 🧰 Engine, at the top) and whose each thing is (🧰 starter or 📁 yours,
  on its card in 📂 Browse).
- Your pages load your own content with `import "./content/index.js";` before `open()` (`npx cat-engine new` puts it in).

Other folders: say so in `engine.config.json`'s `content` (see [The workshops](#the-workshops)).

## Work on the engine itself (no project)

Here the engine is the project, and its starter pack is what you change (`content/`: new scenes go in `content/islands/`).

```sh
npm start                  # in this folder: the scene editor, on content/islands/
npm run workshops          # the workshops, saving in content/
npm link                   # once: then `cat-engine engine` (and `cat-engine engine workshops`) work from any folder
```

Or `cat run engine` (and `cat run engine workshops`) from anywhere, with a `cat` that hands `run …` to the engine and prints files otherwise.
cmd: a `cat.cmd` in a folder on your PATH (e.g. `%USERPROFILE%\.local\bin`):

```bat
@echo off
if /i "%~1"=="run" (node "%USERPROFILE%\Documents\cat-engine\cli.mjs" %*) else (type %*)
```

PowerShell (in `$PROFILE`; profiles need `Set-ExecutionPolicy RemoteSigned -Scope CurrentUser` once):

```powershell
Remove-Item Alias:cat -Force -ErrorAction SilentlyContinue
function cat { if ($args[0] -eq "run") { node "$HOME\Documents\cat-engine\cli.mjs" @args } else { Get-Content @args } }
```

Git Bash (in `~/.bashrc`):

```sh
cat() { if [ "$1" = run ]; then node "$HOME/Documents/cat-engine/cli.mjs" "$@"; else command cat "$@"; fi; }
```

## Use it in a page (without the dev server)

three.js comes from an import map (the engine is tested with 0.186.1):

```html
<script type="importmap">
{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/"
} }
</script>
<div id="stage" style="height: 400px"></div>
<script type="module">
  import { createStage } from "./engine/index.js";
  import { buildCharacter, poseFor, blendPose, applyPose } from "./engine/characters.js";   // (the Characters plugin: its own entry)

  const stage = createStage(document.querySelector("#stage"), { fit: [2.5, 2.5], target: [0, 0.9, 0] });
  const fox = buildCharacter(stage.scene, "someone", { animal: "fox", top: "hawaiian", hat: "cowboy" });
  const state = { seed: 0.2, blink: 2, twitch: 3, phase: 0 }, pose = poseFor("idle", "stand", 0, 0);
  stage.onFrame((t, dt) => {
    blendPose(pose, poseFor("dance", "stand", t, state.seed), Math.min(1, dt * 8));
    applyPose(fox, pose, state, t, dt);
  });
</script>
```

`engine/index.js` is everything, with the **starter pack** registered (below). `engine/engine.js` is the same without it.

**The easy way: [`api/`](api/README.md).** Open a scene and tell it what to do, everything by the names the editor
gave it: `world.character("cat").walkTo("sofa0")`, `world.lamp("floorLamp").set({ color: "#FF6FAE" })`,
`world.time("21:30")`. To try it: the editor's **▶ Play** (`npm run editor`, open a scene), the scene alive with
buttons, examples and a script of your own to run and keep.

## What's in it

| | |
|---|---|
| `index.js` / `engine.js` | the public API (everything below) |
| `registry.js` | what the engine knows about: wardrobe, animations, assets, meshes, the cast. `register(…)` adds to it |
| `looks.js` | a look `{ animal, fur, top, topColor, pants, pantsColor, hat, acc }`: `normalizeLook`, `randomLook`, `lookKey`… (no three.js) |
| `core/kit.js` | shapes: `box`, `cyl`, `sphere`, `rod`, `group`, shared materials (`mat`) and geometries (`sharedGeometry`: the same shape and size, the same geometry; `userData.shared`: never change one in place, copy it), `disposeTree(root)` (frees what is only that tree's) |
| `core/renderer.js` | `createRenderer({ canvas, quality })`: the one renderer (WebGPU, else WebGL), `picture()`, quality levels |
| `core/stage.js` | `createStage(el, { fit, target, quality })`: renderer, an isometric camera, a gentle orbit, taps (`userData.tap`), a frame loop |
| `core/parts.js`, `core/mesh.js` | an asset's parts (shapes, meshes, text, pictures, lights, someone) → 3D |
| `core/sun.js` | `sunAt(date, latitude)`: where the sun is (no three.js) |
| `packages/character/lib/character.js` (the Character plugin) | `buildCharacter(parent, kind, look)`, the body on the skeleton's bones (`c.bones`), poses (`basePose`, `poseFor`, `walkPose`, `blendPose`, `applyPose`), animations (`playMove`: keys + waves), `showHolds` |
| `characters/skeleton.js` | a skeleton as data → its channels (`channelsOf`) and rest poses (`restPose`); no three.js |
| `packages/character/lib/walker.js` | someone following a routine of steps (`makeWalker`, `startWalker`, `stepWalker`), and the things they carry (`addProps`) |
| `packages/character/lib/wardrobe-kit.js` | the toolkit a wardrobe item's code gets |
| `scene/data.js` | a scene file as data (no three.js): `resolveScene` (rooms, spots, places, paths), `walkGraph`, `validateScene` |
| `scene/build.js` | `loadScene(json)`: a scene file → 3D, with `find(name)`, `route()`, day and night |
| `scene/rooms.js` | an interior's floors and walls (they fold down when they face the camera) |
| `scene/kit.js` | what a scene's things are built with: ground, parts, assets, locals, steps, motions (`sceneKit`, also `islandKit`) |
| `scene/animations.js` | an asset's animations (still, or one of its own: keys and motions, a loop or once): `animator`, `playAnimation(thing, name)` |
| `scene/props.js` | `createProps(parent)` → `add(asset, place, { p, scale, offset, phase })`: things an app shows now and then, popping in and out (`show(on)`), their motions running |
| `scene/view.js` | `createSceneView(el, { scenes })` → `show(id, kinds, looks)`: one scene at a time on a stage, day and night |
| `docs/scene-format.md` | the scene file format |
| `docs/architecture.md` | building with the editor's 🏛 Architecture mode: walls, rooms, doors, floors, stairs, roofs, roads, outdoors |
| `docs/roadmap.md` | where the engine and editor go next: the decisions, the rules, the phases (UI, desktop app, rendering) |
| `content/` | the starter pack |
| `editor/` | **the scene editor** (Vite + Vue): build any scene with the mouse ([its guide](editor/README.md)) |
| `workshops/`, `server.mjs` | the workshops and their server (only on your computer); `workshops/api.mjs` is what both save with |

## The starter pack: content/

All of it plain files, each with a guide:

- [`content/wardrobe/`](content/wardrobe/README.md): 23 animals, 10 tops, 10 trousers, 24 hats, 16 extras. One file
  each, code (`build()` with the wardrobe kit). [TUTORIAL](content/wardrobe/TUTORIAL.md)
- [`content/skeletons/`](content/skeletons/README.md): everyone's skeleton (`body.json`): bones, the ways each turns, rest poses.
- [`content/moves/`](content/moves/README.md): every animation (`.json`: key poses + waves on the skeleton's joints);
  no moves are code.
- [`content/assets/`](content/assets/README.md): things made of shapes (`.json`): trees, benches, lamps, furniture,
  things worn (a flower crown)…; `assets/meshes/` the shapes several assets share.
- [`content/islands/`](content/islands/README.md): one island to start from, the park, and the guide to islands.

## Scenes

A scene is one JSON file: a floating island, a flat, any little world. Its ground (an island) or its rooms and walls,
the things placed from the asset library (`layout`), its own shapes (`parts`), the people who live there (`locals`),
what the visitors do (`steps`), the walking network (`paths`), named places for your app's own things, what moves.
The format, field by field: [docs/scene-format.md](docs/scene-format.md).

```js
import { loadScene, createSceneView } from "./engine/index.js";
import park from "./engine/content/islands/park.json" with { type: "json" };

// shown on a stage, with whoever is there, day and night
const view = createSceneView(document.querySelector("#stage"), { scenes: { park } });
view.show("park", ["cat", "fox"]);

// or just built, for your own renderer
const s = loadScene(park);
myScene.add(s.root);
s.find("bench");                  // a thing by name ("tv/screen": a part of a thing)
s.places.fountain;                // a named place: { x, y, z, turn, points }
s.route(0, 0, "sofa0");           // a walk along the paths to a spot: [[x, z], …]
```

`resolveScene(json)` (in `scene/data.js`, no three.js) gives the rooms, spots and places without building anything,
and `validateScene(json)` lists what doesn't add up (the dev server checks every scene file on save).

## Your own content

Register it once, before you show anything. The same id replaces the starter's (in its place), a new one is added:

```js
import { register } from "./engine/index.js";
import myHat from "./my/hats/sombrero.js";
import wave from "./my/moves/bigWave.json" with { type: "json" };

register({
  wardrobe: { hats: [myHat] },          // animals, tops, trousers, hats, extras, topColors, pantsColors, extraFurs
  moves: [wave],
  assets: [],                           // and meshes: []
  // the cast: a kind's own look (buildCharacter(parent, "hero")) and the colour of the book they read
  cast: { hero: { look: { animal: "panda", top: "suit", hat: "crown" }, book: "#C95C93" } },
  defaultLook: { animal: "cat" },       // everyone else's look before it's filled in
  reserved: ["panda"],                  // animals only the cast are: the islands' locals never are one
  root: "/",                            // where a "picture" part's src is read from (default: the folder engine/ is in)
});
```

Scenes aren't registered: you give them to the view, `createSceneView(el, { scenes: { park, … } })`, or to `loadScene`.

## The editor

`npm run editor` (the first time `npm run editor:install`) opens the scene editor: pick a scene, move and turn things
with a gizmo, change their settings, place new ones from the library, undo. It saves into the scene files like the
workshops do (same API) and follows what you save elsewhere. Guide: [editor/README.md](editor/README.md). It's the
start of one editor for everything; the workshops below do the rest for now.

## Tests

```sh
node --import ./engine/test/three.mjs --test "engine/test/*.test.mjs"     # in your project's folder (this app: npm test)
```

They check that the content adds up (every file is in its `index.js`, ids are unique, animations move joints the
skeleton has, the materials and shared meshes assets name exist) and that everything builds: every asset, every
animal and piece of clothing (posed in a few animations), every scene of the project (`engine.config.json`'s
`scenes`, with its `setup`), played for a few seconds by day and night. In Node, without a browser: `test/three.mjs`
finds three.js in `node_modules` (the editor's, `npm run editor:install`) and pretends there's a DOM.

## The workshops

```sh
node engine/server.mjs          # in your project's folder; PORT=5180 to change the port, --no-open not to open the browser
```

It serves the project's folder and opens the 🎭 character workshop; the menu at the top has the others: 🏝️ islands,
🧩 assets, 🕺 moves. Save a file and the page rebuilds at once (it reloads the engine fresh). What you make with the
mouse is saved in the content's files.

What's where in your project goes in **`engine.config.json`**, next to `engine/` (every setting is optional):

```json
{
  "setup": "js/my-setup.js",
  "content": { "islands": "scenes/islands", "characters": "characters" },
  "workshops": [{ "badge": { "emoji": "🏠" }, "label": "House", "page": "dev/house.html", "edits": ["js/house"] }],
  "watch": ["engine", "js", "dev"],
  "cast": [{ "id": "hero", "badge": { "emoji": "🐼" }, "label": "The hero" }, { "id": "friend", "badge": { "icon": "rabbit" }, "label": "The friend", "look": { "animal": "fox" } }]
}
```

| Setting | What |
|---|---|
| `setup` | a module loaded with the engine, in the workshops too: where you `register(…)` your own content and cast |
| `content` | your folders, if not the usual ones (`content/assets`, `content/assets/meshes`, `content/materials`, `content/moves`, `content/characters`, `scenes/islands`). Never in the engine or `node_modules`: such a setting is left out (the server says so). The islands' folder has an `index.js` with `ISLAND_LIST` and `ISLANDS` (and `shownFor(id)` if you like) |
| `scenes` | folders with scene files, subfolders too: the server checks them on every save (default: `scenes/`) |
| `workshops` | your own workshop pages, in the menu (they can use `workshops/common.js`); `edits`: folders they may save in |
| `watch` | where a save rebuilds the workshops (default: the engine; your content folders always) |
| `cast` | the two people the island workshop puts on an island (an island's `steps` and `steps2`) |

The server only saves in your content folders (and `edits`), never in the engine or in `node_modules`. It's for your
computer: don't deploy `workshops/` or `server.mjs` (this app's netlify.toml answers them with 404).

## How this app uses it

`js/engine-setup.js` registers the starter pack and the Cat & the Bunny (their looks from the drawings);
`js/looks.js` is the engine's looks with that setup. Its scenes are in `scenes/`: the flat (`house.json`, loaded by
`js/apartment/scene.js` with `loadScene`, the app's things at its named places) and the islands (`scenes/islands/`,
picked from the calendar). The other dioramas (the laundry room, the stops, the unboxing) are code in `js/apartment/`,
built with the engine's shapes. `dev/house.html` is its own workshop. All in `engine.config.json` at the repo's root.
