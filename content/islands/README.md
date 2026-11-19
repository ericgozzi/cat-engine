# Islands

A little floating island with characters on it, doing something: lengths in the pool, the gym, a concert, the park.
**Each island is one `.json` file**: plain data, like the assets. Nothing in it is code.

- The starter pack has one, the park (`park.json` here). A project keeps its own in its own folder
  (`engine.config.json` → `content.islands`: this app's are in `scenes/islands/`, with a
  [TUTORIAL](../../../scenes/islands/TUTORIAL.md) that walks through one of them, the pottery).
- That folder's `index.js` lists them (`ISLAND_LIST`, `ISLANDS`), and may say what each is shown for (`shownFor(id)`,
  the island workshop shows it).
- [`../../scene/kit.js`](../../scene/kit.js) builds an island from its file: the ground, its things, its locals,
  the cast's steps, what moves. [`../../scene/view.js`](../../scene/view.js) shows one and runs it (walking, day
  and night, what they carry):

```js
import { createIslandView } from "./engine/index.js";
import { ISLANDS } from "./engine/content/islands/index.js";
const view = createIslandView(document.querySelector("#stage"), { islands: ISLANDS });
view.show("park", ["cat", "fox"]);            // who's there: their kinds (a look each: show(id, kinds, { fox: look }))
```

The cast: an island has steps for two people, `steps` for the first one and `steps2` for the second.

## Work on them live

```sh
npm run dev
```

Open the **🏝️ Islands** workshop (at the top of the page that opens). Pick an island, choose who's there, and move
the time of day to see it at night. Edit the island's file and save: it rebuilds at once, keeping your camera.

**Routes** draws each routine on the island:
- **lines** are where they go; **big dots** are where they stay, with a short line for which way they look;
- **blue** is the first person, **pink** the second;
- a line turns **red** when that move runs into something.

## Build an island with the mouse

In the island workshop, **🧱 Build**:

1. **＋ New island**: give it a name and a badge (an emoji or an icon; or none). It gets its own file (`<name>.json` in the islands' folder) with a round grassy
   ground, and it's added to `index.js`.
2. Tick **Build mode**, pick something in the palette (a tree, a bench, a lamp, a local…), and **click the island** to
   put it there. Keep clicking to place more. **Esc** stops.
3. **Click a placed thing** to select it:
   - drag the arrows to move it, or press **R** and drag the ring to turn it (snaps to 5 cm and 15°, **Shift** for free);
   - change its **settings** in the panel (size, colours, text, what a local is doing…);
   - **⧉ Copy** it, or **🗑 Delete** it (**Del**). **Ctrl Z** undoes.
4. **Ground**: its shape (disc, hex, blob, square, long) and colour.

## The cast's steps, with the mouse

In the island workshop, tick **🚶 Edit our steps** (who the two people are: `engine.config.json` → `cast`):

- **The list** shows the steps in order. Click one to choose what they do, for how long and in which pose. ↑ ↓ change
  the order, ✕ (or **Del**) removes it.
- **In 3D**, click a step's dot: drag it to move the step (the green arrow lifts it, for a stage or a chair), or press
  **R** and turn it to change which way they look.
- **＋ Go here / ＋ Stay here**, then click the island: a new step after the selected one.
- **🔵 The first one / 🩷 The second one**: who you're editing. The second one does the same steps (starting halfway
  through) until you press **Give them their own**, which makes `steps2`.
- **Ctrl Z** undoes.

## What an island's file looks like

```json
{
  "id": "pottery",
  "badge": { "emoji": "🏺" },
  "label": "Pottery",
  "about": "a clay studio: a spinning wheel (the pot grows and shrinks), glazing at the table, pots everywhere",
  "ground": { "shape": "square", "color": "#D8C7B0", "size": [3.6, 3.6], "planks": true },
  "layout": [
    { "asset": "local", "x": 0.765, "z": 1.072, "p": { "look": 61 } }
  ],
  "groups": { "g1": { "at": [-0.25, 0.38, 0.2] } },
  "parts": [
    { "shape": "box", "size": [1.5, 0.04, 0.3], "at": [-0.75, 0.57, -1.55], "color": "#8C6E54" },
    { "shape": "cylinder", "sides": 24, "size": [0.4, 0.04, 0.4], "at": [0, 0.02, 0], "color": "#7D868E", "in": "g1" },
    { "shape": "text", "size": [1.2, 0.3, 0.01], "at": [0.6, 1.45, -1.66], "text": "🏺 Clay Studio", "color": "#B5651D", "fg": "#FFFFFF" },
    { "shape": "light", "size": [0.08, 0.08, 0.08], "at": [0, 1.6, 0], "color": "#FFE2B8", "power": 2.2, "reach": 5 }
  ],
  "paths": {
    "nodes": { "p1": [-0.25, 0.8], "p4": [-0.15, 1.15], "p2": [0.9, -0.4] },
    "edges": [["p1", "p4"], ["p4", "p2"]]
  },
  "spots": {
    "wheel": { "at": [-0.25, 0.8], "face": 3.142, "pose": "chair", "node": "p1" },
    "glazing": { "at": [0.9, -0.45], "face": 3.142, "node": "p2" }
  },
  "locals": [
    { "look": { "animal": "fox", "…": "…" }, "at": [0.25, 1.45], "turn": 2.742 }
  ],
  "steps": [
    { "stay": 12, "spot": "wheel", "act": "type" },
    { "stay": 5, "spot": "glazing", "act": "chop" }
  ],
  "steps2": [ … ],
  "motions": [
    { "what": "g1", "spin": "y", "speed": 6 }
  ]
}
```

| Setting | What |
|---|---|
| `id`, `badge`, `label` | its name (`badge`: `{ "emoji": "🏺" }` or `{ "icon": "flame" }`; an older `emoji` still reads as it) (`index.js` uses `id`); `about`: what it is, in a few words |
| `ground` | the island itself: `"disc"` (radius 1.9), `"hex"`, `"blob"`, `"square"` or `"long"`, a colour, `size: [w, d]` (default 3.4 × 3.4), `tiles` / `planks` for a patterned floor. Rock underneath. |
| `layout` | things from the **asset library** ([../assets/](../assets/README.md)), placed: `asset`, `x, z` (`y` to raise it), `turn`, and `p` the settings you changed. What the builder places. |
| `parts` | the island's **own things**, made of shapes, exactly like an asset's parts (box, cylinder, ball, mesh, text, picture, light…: see [../assets/README.md](../assets/README.md)). Lights (`"light"`) come on at night; a `"glow"` finish glows at night (`bright: [by day, at night]`). Where an island came from code, its scenery is here; it can be split into assets later. |
| `groups` | parts that belong together, to move together: `"in": "g1"` on a part puts it in `groups.g1` (`at`, `rot`, `scale`, and `in` for a group in a group). Their numbers are then the group's. |
| `meshes` | the shapes of its mesh parts (see the mesh editor in engine/content/assets/README.md) |
| `paths` | the **walking network**: walking points (`nodes`: `{ name: [x, z] }`) joined by straight lines (`edges`: `[[a, b]]`), the same as the house's: from one stay to the next, people walk along it (below). A link can name a **place** too (`["gate", "p3"]`): that place is then a walking point as well |
| `spots` | **where someone stays**: `{ name: { at: [x, z], face, pose, y, node } }`, the same spots as the house's (below) |
| `places` | named points the app puts its own things at (`[x, y, z]`, `{ at, turn }` or `{ points: […] }`), the same as the house's places |
| `locals` | the people there: `look` (a whole look, as in the character editor, or a number for a made-up one), `at: [x, z, y?]`, `turn`, `act` (what they do, on a loop), `pose`, `props` (what they carry), `steps` (they walk round, like us), `parts` / `groups` (what they hold: they go where the local goes), `name` (for a motion) |
| `steps`, `steps2`, `solo` | **what we do**, on a loop (below): `steps` for the first of us, `steps2` for the second (else they do `steps`, starting halfway), `solo` when one of us is there alone (else `steps`) |
| `props` | what we carry the whole time (below) |
| `motions` | **what moves on its own**: a wheel spinning, ducks round the pond, a flame flickering (below) |

## Size and directions

- The island is about **4 m across**, centred on **x 0, z 0**. Its **top surface is at y 0**.
- **y is up.**
- The camera looks from the **front right**: from +x and +z, down at 45°. So the parts at **−x and −z are the
  back**. Put walls and tall things there, so they don't hide anyone.
- Everything is in metres, at character scale (a character is about 1.6 m tall).
- **Angles** (`face`, `turn`) are in radians around the vertical: `0` faces +z, `1.571` faces +x, `0.785` faces the
  camera. A part's `rot` is in degrees, as in the assets.

## Steps: what we do

A routine is mostly **stays**, one after the other: from one to the next, they walk along the island's **walking
network**, from the walking point of the spot they're at (its `node`) to the next spot's, then onto that spot, the
way the two of us walk round the house. A **go** step is for the way there that isn't a walk on the network:
climbing, swimming, riding, running, up some stairs, or across an island without a network.

| Step | What |
|---|---|
| `{ "go": [x, z], "act": "run", "y": 0.4, "face": 1.571 }` | walk there (or swim, ride… see `act`). `act` sets the speed: `"walk"` (the default) 0.7 m/s, `"run"` 1.5, `"swim"` 0.5, `"bike"` 1.3, `"climb"` 0.22. `y` is a height to end at (stairs, a stage). `face` keeps them looking one way while moving (climbing faces the wall). |
| `{ "stay": 12, "spot": "bench", "act": "read", "props": ["cup"] }` | go on to the spot `bench` and do `act` there for that many seconds (`"idle"` if none, or the spot's own `act`). `props` = things in hand for this step only. Coming from another stay, they walk the network there first. |

**No link, no way**: from one stay to the next (two stays in a row, at different spots), the two spots' walking
points must be linked by the network. If they aren't (or a spot has no `node`), they can't go there: that stay is
left out, and the file has a mistake ("no way from wheel to spot"), shown by the editor and the dev server. A go step
between two stays is a way of its own (a climb, a swim), so it needs no link.

**Spots** say where someone stays, the same way in every scene (an island, the house): `"spots": { "bench": { "at":
[x, z], "face": 0, "pose": "chair", "y": 0 } }`. `face` = which way they look (none: the way they came). `pose` =
`"stand"` (default), `"chair"`, `"sofa"` or `"bed"`. `y` = height (a stage, a climbing wall; a negative `y` with
`"chair"` sits on the ground). `node` = its walking point (or a place that's on the network): where they come
from and leave to (a spot without one isn't on the network: they only get there by go steps of their own). Two steps can stay at the same spot
(both of us, at different times). A spot can also be on a placed thing (`layout`: its `spots`, in its own numbers,
so it moves with it), like the house's chairs.

What they can do (`act`): `idle`, `walk`, `run`, `swim`, `bike`, `bikeStop`, `climb`, `read` (with a book),
`eat`, `dine`, `sip`, `toast`, `type`, `movie`, `stir`, `chop`, `sleep`, `lounge`, `yoga`, `stretch`, `curl`,
`punch`, `throw`, `kick`, `play`, `dance`, `wave`, `present`, `pour`, `swing`, and the animations made in the
🕺 animation workshop ([../moves/](../moves/README.md)). Try them in the character workshop under "All poses".

In the workshop, with **Routes** on, locals are **green**: their route, or a dot with what they're doing.

## Motions: what moves on its own

Each motion names what moves (`what`: a part's, group's, light's or local's `name`, or a list of them) and how:

| Motion | What |
|---|---|
| `{ "what": "g1", "spin": "y", "speed": 6 }` | turning round and round (radians a second; − the other way) |
| `{ "what": "a1", "wave": "scale.y", "base": 1.4, "by": 0.3, "speed": 13 }` | back and forth: `base` + `by` × a wave. `wave` is `"position.x"` (or y, z), `"rotation.x"` (y, z), `"scale.y"` (x, z) or `"scale"` (a scale is times the part's size), `"flicker"` (a light), `"glow"` or `"opacity"`. Without `base`: round where it is. Several waves on one thing add up. `shape`: `"sin"` (default), `"saw"` (0 → 1, again), `"tri"` (0 → 1 → 0), `"arc"` (a hop), `"bounce"`, `"jump"` (a hop at the end of each round). |
| `{ "what": "a1", "color": "emissive", "h": 0, "hSpeed": 0.07, "s": 0.45, "l": 0.5, "lBy": 0.05, "lSpeed": 6 }` | a colour that changes: `"color"`, `"emissive"` (its glow) or `"light"`: hue `h` going round at `hSpeed`, lightness `l` going up and down by `lBy` |
| `{ "what": ["a1", "a2"], "blink": 0.3, "on": 1.2, "emissive": "#FFD27A" }` | lit now and then, at night (windows in town) |
| `{ "what": "g7", "circle": [0.45, 0.3], "center": [-0.75, 1], "speed": 0.9, "face": true }` | going round (a dog, ducks), facing the way they go |

Also: `phase` (when it starts), `step` (in a list, each next one that much later: three ducks spread round the pond),
`when` (`"night"`, `"!night"`, `"swing"`, `"!swing"`: only then; `"swing"` = one of us is on the swing). A round is
2π (6.283): a wave with `speed` 6.283 goes once a second.

## Things to carry

`props: ["…"]` on the island (carried all along), or in a `stay` step (only for that step): `bike`, `dumbbells`,
`beer`, `cup`, `bottle`, `can`, `bags`, `racket`, `backpack`. They're made in `addProps()` in
[`engine/characters/walker.js`](../../characters/walker.js): add new ones there.

## Add a new island

1. **＋ New island** in the island workshop (or by hand: a new `.json` file and its line in `index.js`:
   `import picnic from "./picnic.json" with { type: "json" };` and its name in `ISLAND_LIST`).
2. **Show it** in your project: `view.show("picnic", kinds)` (this app picks the island from the calendar: see
   [scenes/islands/README.md](../../../scenes/islands/README.md)).
3. Look at it in the workshop with one person and with both, by day and at night.

## Good to know

- **The second person.** Try "Both" in the workshop: they mustn't walk through each other.
- **A local's look**: a whole look stays the same wherever they stand. A number (`"look": 41`) makes one up from
  the number and where they stand: moving them changes who they are.
- **Performance:** islands are small scenes, but every local is a whole character. A dozen is fine.
- **Code islands**: an island can also be a `.js` file with a `build({ g, ctx }, kit)` and a `routine({ n, solo }, kit)`
  (this app's were, until 2026-10-15); `engine/scene/kit.js` still runs them.
