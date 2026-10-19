# The scene engine

Little 3D worlds in the browser: characters (big heads on thin necks, 23 animals, a wardrobe), their poses and
animations, things made of simple shapes (an asset library), floating islands with locals and routines, day and
night. Plus the **workshops** to make all of it with the mouse. Plain ES modules and [three.js](https://threejs.org),
no build step.

This folder doesn't import anything outside itself. To use it somewhere else, copy the `engine/` folder.

## Use it in a page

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
  import { createStage, buildCharacter, poseFor, blendPose, applyPose } from "./engine/index.js";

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

## What's in it

| | |
|---|---|
| `index.js` / `engine.js` | the public API (everything below) |
| `registry.js` | what the engine knows about: wardrobe, animations, assets, meshes, the cast. `register(…)` adds to it |
| `looks.js` | a look `{ animal, fur, top, topColor, pants, pantsColor, hat, acc }`: `normalizeLook`, `randomLook`, `lookKey`… (no three.js) |
| `core/kit.js` | shapes: `box`, `cyl`, `sphere`, `rod`, `group`, shared materials (`mat`) |
| `core/stage.js` | `createStage(el, { fit, target })`: renderer, an isometric camera, a gentle orbit, taps (`userData.tap`), a frame loop |
| `core/parts.js`, `core/mesh.js` | an asset's parts (shapes, meshes, text, pictures, lights, someone) → 3D |
| `core/sun.js` | `sunAt(date, latitude)`: where the sun is (no three.js) |
| `characters/character.js` | `buildCharacter(parent, kind, look)`, poses (`basePose`, `poseFor`, `walkPose`, `blendPose`, `applyPose`), animations as data (`playMove`) and as code (`codePose`, `CODE_ACTS`) |
| `characters/walker.js` | someone following a routine of steps (`makeWalker`, `startWalker`, `stepWalker`), and the things they carry (`addProps`) |
| `characters/wardrobe-kit.js` | the toolkit a wardrobe item's code gets |
| `islands/kit.js` | an island from its file: ground, parts, layout (assets placed), locals, steps, motions (`islandKit`) |
| `islands/view.js` | `createIslandView(el, { islands })` → `show(id, kinds, looks)`: one island at a time, day and night |
| `content/` | the starter pack |
| `workshops/`, `server.mjs` | the workshops and their server (only on your computer) |

## The starter pack: content/

All of it plain files, each with a guide:

- [`content/wardrobe/`](content/wardrobe/README.md): 23 animals, 10 tops, 10 trousers, 24 hats, 16 extras. One file
  each, code (`build()` with the wardrobe kit). [TUTORIAL](content/wardrobe/TUTORIAL.md)
- [`content/moves/`](content/moves/README.md): animations as key poses (`.json`). About 30 more are code, in
  `characters/character.js` (`codePose`); a file with the same name wins over the code.
- [`content/assets/`](content/assets/README.md): things made of shapes (`.json`): trees, benches, lamps, furniture,
  things worn (a flower crown)…; `assets/meshes/` the shapes several assets share.
- [`content/islands/`](content/islands/README.md): one island to start from, the park, and the guide to islands.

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

Islands aren't registered: you give them to the view, `createIslandView(el, { islands: { park, … } })`.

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
  "content": { "wardrobe": "engine/content/wardrobe", "moves": "engine/content/moves", "assets": "engine/content/assets",
               "meshes": "engine/content/assets/meshes", "islands": "js/islands" },
  "workshops": [{ "emoji": "🏠", "label": "House", "page": "dev/house.html", "edits": ["js/house"] }],
  "watch": ["engine", "js", "dev"],
  "cast": [{ "id": "hero", "emoji": "🐼", "label": "The hero" }, { "id": "friend", "emoji": "🦊", "label": "The friend", "look": { "animal": "fox" } }]
}
```

| Setting | What |
|---|---|
| `setup` | a module loaded with the engine, in the workshops too: where you `register(…)` your own content and cast |
| `content` | the folders the workshops show and save in (default: the starter pack's). The islands' folder has an `index.js` with `ISLAND_LIST` and `ISLANDS` (and `shownFor(id)` if you like) |
| `workshops` | your own workshop pages, in the menu (they can use `workshops/common.js`); `edits`: folders they may save in |
| `watch` | where a save rebuilds the workshops (default: `engine/` and the content folders) |
| `cast` | the two people the island workshop puts on an island (an island's `steps` and `steps2`) |

The server only saves in the content folders (and `edits`). It's for your computer: don't deploy `workshops/` or
`server.mjs` (this app's netlify.toml answers them with 404).

## How this app uses it

`js/engine-setup.js` registers the starter pack and the Cat & the Bunny (their looks from the drawings);
`js/looks.js` is the engine's looks with that setup. The app's own scenes (the apartment, the laundry room, the stops,
the party) are in `js/apartment/` and are built with the engine; `js/islands/` are the app's islands, picked from the
calendar; `dev/house.html` is its own workshop. All in `engine.config.json` at the repo's root.
