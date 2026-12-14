# Scene format: spec (draft for review)

Status: **built (2026-10-19).** What differs from the first draft is noted in "As built" at the end. Step 1 of the editor plan: one file format for every scene (an island, the
house, anything later) and one function that turns it into 3D, `loadScene()`. The editor (Vite + Vue, step 2) will
read and write these files; Cat & Bunny and other web apps load them.

## Goals

1. **One format** for islands and the house. Today they are two: islands are already data
   (`scenes/islands/*.json`), the house is code (`js/house/plan.js` rooms and walls, `paths.js`, `js/apartment/scene.js`
   building it) plus data (`layout.json`).
2. **Islands keep working as they are.** Their files are already very close to the format: they only gain a
   `"format": 1` line (and move to `scenes/islands/`).
3. **The house becomes one file**, `scenes/house.json`, replacing `plan.js`, `paths.js` and `layout.json`,
   with rooms and walls as data, ready for a wall-drawing tool.
4. **All scenes in one folder**, `scenes/` at the repo's root: `scenes/house.json`, `scenes/islands/*.json` (+ their
   `index.js`, pictures, README and tutorial), so the editor lists them in one place.
5. **The app keeps its behaviour as code on top.** A scene is what's there (walls, things, people, paths, lights);
   what the app does with it (the fridge notes, the to-do reminders, the party, the moods) stays app code that finds
   things in the scene **by name**.
6. **Looks the same.** After the switch, the apartment and every island render pixel-for-pixel like before
   (checked with screenshots at fixed times, animations paused).

Out of scope here: the editor itself, wall drawing, scene timelines (only reserved below), image/video renders.

## A scene file

Plain JSON, one file per scene. Every field is optional except `format` and `id`. Positions are metres, **y is up**,
angles: `turn` / `face` in radians around the vertical (0 faces +z), a part's `rot` in degrees (as now).

```json
{
  "format": 1,
  "id": "pottery", "badge": { "emoji": "🏺" }, "label": "Pottery", "about": "a clay studio…",

  "view":    { "fit": [5.8, 6.2], "target": [0, 0.45, 0], "center": [0, 0], "float": true },

  "ground":  { "shape": "square", "color": "#D8C7B0", "size": [3.6, 3.6], "planks": true },
  "rooms":   { "kitchen": { "label": "Kitchen", "rect": [1.4, 4.25, 2.6, 4.05], "floor": "#E9E4DA", "tiles": true } },
  "slabs":   [ { "rect": [0, 0.9, 4.65, 1.45] } ],
  "walls":   [ { "a": [0.15, 2.4], "b": [4.75, 2.4], "kind": "ext", "openings": [{ "from": 0.25, "to": 1.2, "type": "door" }] } ],
  "wallStyle": { "color": "#F3EEE6", "cap": "#4A4440", "extH": 2.6, "intH": 1.15, "rimH": 0.28, "doorH": 2.1 },

  "layout":  [ { "asset": "sofa", "name": "sofa", "room": "living", "x": 6.65, "z": 6.75, "turn": 1.571,
                 "spots": { "sofa0": { "at": [0.52, 0.03], "face": 0, "pose": "sofa", "node": "sofaF0" } },
                 "nodes": { "sofaF0": [0.52, 0.8] }, "places": { "fishbowl": [0.8, 0.45, -0.01] } } ],
  "groups":  { "g1": { "at": [-0.25, 0.38, 0.2] } },
  "parts":   [ { "shape": "box", "size": [1.5, 0.04, 0.3], "at": [-0.75, 0.57, -1.55], "color": "#8C6E54", "name": "shelf" } ],
  "meshes":  { },
  "assets":  { },

  "spots":   { "wheel": { "at": [-0.25, 0.8], "face": 3.142, "pose": "chair" }, "mat0": { "at": [9.2, 5.45], "face": 0, "node": "yoga0" } },
  "locals":  [ { "look": 61, "at": [0.25, 1.45], "turn": 2.742, "act": "read", "pose": "chair" } ],
  "steps":   [ { "stay": 12, "spot": "wheel", "act": "type" }, { "go": [-0.15, 1.15] } ],
  "steps2":  [ ],
  "solo":    [ ],
  "props":   [ "cup" ],

  "paths":   { "nodes": { "hall": [2.5, 3.1] }, "edges": [["door", "hall"]] },
  "places":  { "ourPlant": [6.25, 7.85] },

  "motions": [ { "what": "g1", "spin": "y", "speed": 6 } ],

  "timeline": null
}
```

### The fields

| Field | What | Today |
|---|---|---|
| `format` | the format's version (1). `upgradeScene()` brings an older file up to date when the format changes | new |
| `id`, `badge`, `label`, `about` | its name. `badge`: its little picture in the editor's lists and tabs, `{ "emoji": "🏺" }` or a [Lucide](https://lucide.dev) icon `{ "icon": "flame" }` (none: a scene's icon). An older file's `"emoji": "🏺"` reads as the badge; the editor writes it as `badge` the next time it saves the file (`engine/core/badge.js`). Assets, materials, characters, animations, meshes and scripts have one the same way | islands: same |
| `view` | how it's shown by default: `fit` [w, d] (what must fit on screen), `target` [x, y, z], `center` [x, z] (the point the camera turns round: the house's isn't the middle of its rectangle), `float: true` (an island bobs, with a soft shadow under it) | islands: in outings.js; house: `CENTER` in plan.js, camera in scene.js |
| `ground` | the ground (none: the scene has none): `shape` disc / hex / blob / square / long / outline (`outline: [[x, z], …]`, drawn), `size: [w, d]` (any shape but outline), `color`, `tiles` / `planks`, `material` (`"@grass"`: `color` tints it), `under` "rock" (an island's, the default) / "flat", `paint: [{ points: [[x, z], …], material, color }]` (areas of another material, on top), `relief: { step: 0.25, h: { "i,j": metres } }` (the height at x = i·step, z = j·step, blended between). `engine/scene/ground.js`; the editor's 🌍 Ground tab draws, paints and sculpts it | islands: same |
| `roads` | `[{ kind: "walkway" \| "path" \| "road" \| "street", points: [[x, z] or [x, z, y]], width, widths: [one a point], level }]`: a line of points, its corners rounded, as wide as it says at each point (a walkway can widen into a small road); paved, gravel, asphalt with a dashed middle, a street with kerbs; on the ground (an island's hills) or its floor (the Roads plugin: packages/roads). Its middle is a walking line (`road0_3`…), each end joined to the nearest walking point within 1.2 m. A world file's `roads` (with a `name` each) join its scenes. `lanes: [{ at (-1 its left edge … 1 its right), kerb, use: ["walk", "run", "cycle", "drive"], way: "on" | "back" }]`: its walking lines and who uses each, one way where it says (else its kind's: a walkway one, a small road a lane each way, a street those and a sidewalk on each kerb); `crossings`: where people cross (m along it; else one at each end with sidewalks either side). A car turns round at a road's end. `driveOn` (scene or world): "right" or "left". Characters: `walkTo(target, { by: "cycle" })` | new |
| `fences` | `[{ kind: "railing" \| "fence" \| "hedge" \| "wall", points: [[x, z] or [x, z, y]], height, color, level, gates: [{ at (m along it), width, name, open, auto, swing }] }]`: a railing (posts, a handrail, bars), a picket fence, a hedge or a garden wall along a line, on the ground or its floor (scene/fences.js; `railingAlong` for any line); a gate is a gap with a leaf that opens like a door (`world.door(name)`, by itself with `auto`) | new |
| `columns`, `beams` | `[{ at: [x, z], shape: "round" \| "square", size, h, color, level }]`, `[{ a: [x, z], b: [x, z], size: [w, d], y, color, level }]`: up to the floor above (or their own height), a beam just under it (scene/outdoor.js) | new |
| `terraces`, `pools`, `beds` | `[{ points: [[x, z]…], level, … }]`: a raised terrace (`height`, `color`, `steps`: the side they go down from, `railing: false`), a pool (`color` its water, `edge`, `ladder: false`), a garden bed (`height`, `color` its frame, `plants: false`). On hilly ground the ground is flattened under them and the rooms, easing back over 1.5 m (`groundOf`; `ground.flatten: false`: as drawn) | new |
| `dims` | `[{ a: [x, z], b: [x, z], level }]`: measurements kept on the plan (the editor's 📏), drawn in its Architecture mode | new |
| `levels` | the floors, one above the other: `[{ id, label, y, h }]` (`y`: where its floor is, m; `h`: how high its walls are, else `wallStyle`'s). Rooms, slabs, walls, roofs, stairs and roads say which floor they're on (`level: id`); a floor's walls go up to the floor above unless it says `h`; a wall can say its own `h` or `to` (a floor: up to it), stairs `to` (a floor) or their own `rise` (`wallHeight`, `stairsRise`, `stairsSteps`: about 18 cm a step); without one they're on the ground floor (y 0). No `levels`: just the ground floor. `levelsOf`, `levelOf`, `levelY` (scene/data.js). The editor's 🏢 picker: what's drawn goes on that floor, what's above it is cut away | new |
| `rooms` | `{ id: { label, rect: [x, z, w, d] or points: [[x, z]…] (any shape: its outline), floor: colour, tiles, material, pattern: "planks" As it's built, its floor is fitted to its walls (`fitRoomToWalls`, scene/data.js): an edge running along a wall of its floor (parallel, within 60 cm, beside 30 % of it or more) goes onto that wall's middle line, so the floor is flush with the walls whatever its own numbers say; what it stands on reaches their outer faces. The file keeps its own numbers | "herringbone" | "tiles" | "bigTiles" | "carpet", wall: { color, material } (the sides of the walls that look into it), skirting: true | colour, ceiling: true | colour (seen with the walls up) } }` (`material: "@woodFloor"`: `floor` tints it): a floor each, and what a tap / `roomAt(x, z)` finds | plan.js `ROOMS` (x, z, w, d as separate keys) |
| `slabs` | floors that aren't rooms (the stair landing): `{ rect, color }` | plan.js `LANDING` |
| `walls` | `{ a, b, kind: "ext" \| "int", t, openings: [{ from, to, type: "door" \| "window" \| "arch", sill, top }], show, cutH }` (an arch: open to the floor, its round top up to `top`). A door: `style: "single" | "double" | "sliding" | "garage"` (none: just a gap), `hinge: "a" | "b"` (the end it's hinged on), `swing: "left" | "right"` (the side it opens to), `open` (0 … 1), `auto` (it opens by itself while someone's by it), `name`, `color`, `frame`. A window: `style: "plain" | "french" | "round"`, `frame`, `shutters: true | colour` (outside; `open` 0 … 1, open unless it says), `name`. `world.door(name)`: `open()`, `close()`, `toggle()`; `world.doors()` (`t`: how thick, else 20 cm outside, 12 inside). Walls join: two at a corner are mitred, one ending against another's side stops at its face, three or more at a point overlap (`wallJoins`); `roomAround(json, x, z, level)` is the room the walls close off round a point. Each wall is built whole, full height, and cut by a plane of its own (what's above isn't drawn, a dark cap rides on the cut). `show`: `"auto"` (default: an outside wall lowers to its rim when it's in the way, an inside one is cut at `intH`), `"full"` (always up), `"cutaway"` (lowers to `cutH` when it stands between the camera and what it looks at), `"cut"` (always at `cutH`). `kind` is its thickness (and what auto means). Exterior walls go round clockwise (outside on the left of a → b). The viewer's `showWalls("up" \| "cutaway" \| "down")`: every wall up, each as it says, every wall cut | plan.js `WALLS`, built in scene.js |
| `wallStyle` | the walls' colours and heights; `material` (`"@brick"`): what they're made of; `show`, `cutH`: every wall's, unless it says | constants in scene.js |
| `roofs` | `[{ rect: [x, z, w, d] or points: [[x, z]…] or auto: true (over the top floor's outside walls), style: "gable" \| "hip" \| "flat" \| "shed", h, pitch (an outline's, degrees: 30), dir (a shed's: the way it goes up, degrees), over, ridge: "x" \| "z", color, material, windows: [{ at: [x, z], w, d }], dormers: [{ at, w, h, d }], chimneys: [{ at, w, d, h }] }]` (scene/roofs.js: hip and gable over a right-angled outline, made of the rectangles that cover it at one pitch; any other shape: flat or shed): on the outside walls' tops (`wallStyle.extH`); `h` the ridge's height (default a third of the width), `over` the overhang (0.3), `ridge` along the longer side by default. `showRoofs(false)` hides them (to look in) | new |
| `cameras` | `[{ name, at: [x, y, z], look: [x, y, z], fov, main, projection, zoom, roll, shiftX, shiftY, exposure, shake, shakeSpeed, near, far }]`: where the scene is seen from. Besides where it is and looks: `fov` (degrees, 35), `zoom` (2: twice as close), `roll` (degrees: the picture tilted), `shiftX`, `shiftY` (the picture moved without turning, as an architect's lens: a part of its width / height), `exposure` (× how bright), `shake` (0 … 1: held by hand) and `shakeSpeed`, `near`, `far` (metres drawn): `CAMERA_SETTINGS`, `applyCamera` (scene/lighting.js); its track's keys can have any of them. The one seen through is the `main` one (else the first), unless the timeline's cuts say another: a track `{ target: "cuts", keys: [[t, name], …] }` (from t on, that camera). Each camera's own track (`target`: its name) keys `{ at, look, fov? }`. The player starts through it. An older file's one `camera: { at, look, fov }` is a camera named `camera` (its track: `"camera"`) | new |
| `lighting` | `{ sun: { at, look, color, power }, sky: { color, ground, power }, place: { lat, lon, north } }`: what's left out is as usual (`LIGHTING`: the sun at [-6, 14, 8] shining at 0, 0, 0). The editor and the player light the scene with it. `place`: where the scene is on the Earth (degrees; `lat` default 47.4, `lon`: when its sun is highest, none: Central Europe's) and which way north is (`north`: degrees from −z towards +x; 0: north is −z): the editor's time of day and a page's `world.time` put the sun as it is there | new |
| `look` | `{ sky, environment, fog, night }`: how the scene looks round it (see [The look](#the-look)): a sky (one colour, painted, or physical), the light all round it from an HDRI, fog, and its night's stars, moon and fireflies. None: as before (the page's own background) | new |
| `lights` | `[{ name, type: "point" \| "spot" \| "area" \| "probe", at: [x, y, z], look (a spot's, an area's), color, power, reach, angle (°), soft (0 … 1), shadow, width, height (an area's, m), size ([w, h, d] m: a probe's) }]`: the scene's own lights, always on; point lights and spots cast shadows (walls and floors stop their light) unless `shadow: false`, the 4 strongest of each kind (`LIGHT_SHADOWS`, `shadowedLights`: the others shine through); their shadows also see what the view hides: an invisible copy of each wall at full height, each slab and roof (hidden or `invisible`), so a lamp's light stays in its room with the walls cut, the roofs or a floor hidden (`LID_LAYER`; the sun's shadows don't see them). Only what's there stops it: a room with no roof or floor over it is open above, and a lamp higher up lights it (until 2026-12-01 each room also had a lid, an invisible ceiling at its walls' top; `lid` is ignored now) a timeline moves them by name (`x`, `y`, `z`) and keys their `power`. `"area"`: a soft panel (a window, a screen, a soft box) facing its `look`, `width` × `height` (three's `RectAreaLight`; its tables, 300 KB, load when a scene has one; `shadow: true`: a soft spot light on the panel carries 60 % of its light and casts the shadows). `"probe"`: a room's bounce light, a box `size` round `at` (three's `LightProbeGrid`, a probe every metre or so), baked by the view when the scene opens, again by itself when the scene is rebuilt or the light round it changes, and on the editor's *Bake again*; it fades out past its box; none on `low` quality | new |
| `invisible` | on a wall, a roof or a slab: `true`: not drawn and not clicked, its shadows kept (the sun's and the lamps'): a roof hidden over a house still shades it (the editor's *Seen* switch; the renderer leaves `userData.unseen` meshes out of the camera's pass, `core/renderer.js`) | new |
| `stairs` | `[{ at: [x, z], turn, width, length, rise, steps, color, material, shape: "straight" \| "L" \| "U" \| "spiral", side: "left" \| "right", length2, gap, angle, railing: "both" \| "outside" \| "none", walk, landing }]` (their top meets the floor they reach: a landing on to it if the last step ends short of it, within 1.5 m, unless `landing: false`; the floors, slabs and ceilings they go up through are left open, a stairwell: `stairwellsAt`; the editor's magnet puts their top edge on a floor's edge when dragged, within 35 cm, Alt: not; L and U: a landing at the turn; spiral: round a pole, `at` its middle; `stairsLayout`; a walking line up their middle, joined to the floors at each end, unless `walk: false`): a straight flight, solid steps from the floor, going up along its own z from its foot `at` (defaults 0.9 wide, 3 m long, `extH` up, 13 steps) | new |
| `layout` | things from the asset library, placed: `asset`, `name`, `x, y, z`, `turn`, `size` (1: as it's made), `p` (settings), `room`, `anim` (which of its animations it plays: a name, or `"still"`; none: its default); and what comes with the thing, in its own numbers so it moves with it: `spots`, `nodes`, `places` | house layout.json; islands `layout` (same) |
| `groups`, `parts`, `meshes` | the scene's own things, made of shapes, exactly like an asset's | islands: same |
| `assets` | asset definitions only this scene uses (`{ id: asset }`), found before the library: makes a scene file self-contained | new |
| `materials` | materials only this scene uses (`{ id: material }`), found before the library's (engine/content/materials/README.md); `"@id"` everywhere | new |
| `locals` | people who live there (a look, a look number or a character: `"@grandma"`, `at`, `turn`, `act`, `pose`, `props`, `steps`, held `parts`) | islands: same |
| `spots` | where someone stays (sits, stands, sleeps), by name, the scene's own (a thing's are in its `layout` line): `{ name: { at: [x, z], face, pose, y, node, act… } }`. `face`: the way they look (none: the way they came); `pose`: stand / chair / sofa / bed; `y`: raised; `node`: the walking point they come from (an interior); `act`: what they do there unless they're told | house paths.js `SPOTS`; islands: in their steps |
| `steps`, `steps2`, `solo`, `props` | what the cast (the two people a scene is shown with) do there, on a loop: `{ stay: seconds, spot, act, props }` (at a spot; from one stay to the next they walk the walking network, `walkRoute()`) or `{ go: [x, z], act, face, y }` (a way there that isn't a walk on the network: a climb, a swim, a run) | islands: same, a stay had its own `at`, `face`, `pose`, `y`, and the walks were go steps |
| `paths` | the walking network: `nodes` `{ name: [x, z] }` (or `[x, z, y]`: a height, for stairs and floors; a point without one is at 0 as soon as any other has one), `edges` `[[a, b]]` (`[a, b, { oneWay: true }]`: only from a to b; `{ use: [...] }`: who goes along it); the house's and an island's alike. The way someone walks comes only from the edges. An edge (or a spot's `node`) can name a place: it's a walking point too (`resolveScene` puts it in `nodes`, `placeNodes` lists them). Two stays in a row need their spots linked (`stayGaps`, the validator: "no way from a to b") | house paths.js; islands: their go steps |
| `places` | named points the app uses (`[x, z]` or `[x, y, z]`) that aren't on a thing | plan.js `PLACES` |
| `motions` | what moves on its own | islands: same |
| `timeline` | an authored sequence on top of the living scene: who goes where and does what, when; things that move; the camera (below) | new |

Unknown fields are kept when the editor saves, and the validator warns about them (`cycle.json` has a stray `PATH`,
`hike.json` an `M`: leftovers of the code islands, to delete).

### Names are the hooks

Anything with a `name` (a layout item, a part, a group, a light, a local) can be found by the app:
`scene.find("tv/screen")` = the part `screen` of the layout item `tv`. That's how the app talks to a scene, and it
replaces `hooksOf()` in `js/apartment/furniture.js`. A part's `tap` (already in the asset format: `"tap": "fridge"`)
marks what a tap on it means; the app decides what happens.

## Loading one: `loadScene()`

In the engine (`engine/scene/`), no three.js knowledge needed by the caller:

```js
import { loadScene, createSceneView } from "./engine/index.js";
import pottery from "./scenes/islands/pottery.json" with { type: "json" };

// just the 3D (an app with its own renderer, like the apartment)
const s = loadScene(pottery);          // s.root: a THREE.Group, scene metres
myScene.add(s.root);

// or shown: a stage with the camera from `view`, the sun, day and night
const view = createSceneView(el, pottery, { latitude: 47.4 });
view.cast(["cat", "bunny"], looks);    // who's there (they follow steps / steps2)
view.setTime(date);
```

`loadScene(json, options)` returns:

| | |
|---|---|
| `root` | everything, in a group (scene metres; the view centres it) |
| `find(path)` | a thing by name: `"sofa"`, `"tv/screen"`, `"pendant/light"` |
| `rooms`, `roomAt(x, z)` | the rooms, and which one a point is in |
| `spots`, `places` | gathered from `spots`, `places` and every layout item (moved and turned with it) |
| `route(from, to)` | a walk along the paths network: `[[x, z], …]` from a point to a spot (Dijkstra, now in residents.js) |
| `cast(kinds, looks)` | puts people on it, following `steps` / `steps2` / `solo` |
| `tick(t, dt, { night })` | locals, motions, the cast, lights and glows (`night` 0 … 1) |
| `faceCamera(dir)` | the exterior walls that face the camera fold down |
| `dispose()` | frees it |

Options: `{ assets }` (extra asset definitions), `{ castSeeds }`, `{ shadows }`.

`createSceneView` = `createStage` + `loadScene` + the sun from `sunAt` + day / night for lights and glows. That's what
`createIslandView` does today, so it becomes `createSceneView` with a scene per island (`createIslandView` stays as
a thin alias while the app moves over).

## The house as a scene

`scenes/house.json`, made **once by a script** from today's files, then edited by the house workshop (and
later the wall tool):

| From | To |
|---|---|
| `plan.js` `ROOMS` (`x, z, w, d` keys) | `rooms` (`rect`) |
| `plan.js` `LANDING` | `slabs` |
| `plan.js` `WALLS` | `walls` (same shape) |
| `plan.js` `CENTER`, `SIZE` | `view.center`, `view.fit` |
| `plan.js` `PLACES` | `places` |
| `paths.js` `NODES`, `EDGES`, `SPOTS` | `paths` |
| `layout.json` | `layout` (same) |
| scene.js constants (wall colours and heights) | `wallStyle` |

Those three files go. `js/house/index.js` becomes a thin reader of the scene file for what other app modules
import (`ROOMS`, `SPOTS`, `BUSHES`…), so they don't all change at once.

`js/apartment/scene.js` keeps its renderer, camera tweens, moments-driven lighting, sky colours and taps, but the
**building** moves to the engine: the slab under the flat, the floors, the walls (with the fold-down), the
furniture (`furniture.js` goes), the walking network. It calls `loadScene(house)` and uses `find()` for its hooks.
`residents.js` keeps deciding who goes where (breakfast at the table, movie on the sofa…) but walks with
`scene.route()`.

## What stays app code, and a known gap

(2026-10-23: what `decor.js`, `moments.js`, `reminders.js` and `people.js` show is assets now, group decor / moments /
reminders, with motions; the modules only say when, with `createProps()`. `party3d.js`'s tables and decorations too
(group party), and the laundry room and the stops diorama are scenes: scenes/laundryroom.json, scenes/stops.json.)

These stay in `js/apartment/` and work on top of the loaded scene: `moments.js` (breakfast plates, laptops…),
`decor.js` (seasonal decorations), `party3d.js`, `reminders.js`, `weather3d.js`, `people.js`, `plant.js`, `fish.js`,
the mood lamp, the parcels.

**Decided: fixed in step 1.** They place things at hard-coded coordinates (about 200 lines of them in `decor.js`, `moments.js`, `party3d.js`,
`reminders.js`: the party's seats, the Christmas tree, the plates on the table). Today that's fine because the house
never moves. Once walls and furniture can be edited, those would end up in the wrong place. The fix is to move them
into the scene as named `places` / `spots`, ideally on the layout item they belong to (the plates as places of the
dining table, so they move with it). All of them move in step 1, each onto the layout item it belongs to
(else into the scene's `places` / `spots`), and the app modules read them from the scene by name.

## The timeline

A scene without a timeline is a living one (routines loop forever); with one, its tracks play on top. Made in the
editor (a scene's **🎬 Timeline**, under the view); played by the engine (`engine/scene/timeline.js`).

```json
"timeline": {
  "length": 20, "loop": true,
  "tracks": [
    { "target": "cast:0", "from": [-0.35, 0.5], "clips": [
        { "at": 1, "go": "bench" },
        { "at": 6, "act": "read", "for": 10 } ] },
    { "target": "local:baker", "clips": [ { "at": 0, "go": [1.2, 0.4], "as": "run" } ] },
    { "target": "door", "prop": "turnY", "keys": [[0, 0], [1.2, 80]] },
    { "target": "camera", "keys": [[0, { "at": [4, 6, 4], "look": [0, 0.2, 0] }], [8, { "at": [0, 3, 6], "look": [0, 0, 0] }]] }
  ]
}
```

- `length`: seconds; `loop`: `false` = a sequence with a beginning and an end (it plays once and stays at its end).
- **Someone's track** (`cast:0` / `cast:1`: the cast, from `from`; `local:<name or number>`: a local, from where they
  stand): their clips, each at its moment. `go`: a point `[x, z]` (or `[x, z, y]`), or a spot's, a place's or a walking
  point's name; `as`: walk (default), run, swim, bike, climb. `act` + `for`: something to do there for so long (any
  animation's id), with `pose`, `face`, `props`. They wait for a clip's moment; walking takes as long as walking that
  far takes; a clip that comes before the last one is done starts as soon as it can. Looping, they walk back to where
  they started in time for the next round. A track replaces their own steps.
- **A thing's track** (any named thing: a layout item, a group, a part): `prop` = `x`, `y`, `z` (metres, in its
  group's numbers), `turnX`, `turnY`, `turnZ` (degrees), `scale` (×), `show` (1 / 0), and `keys` `[[seconds, value]…]`,
  eased between them (before the first and after the last: they hold). A key wins over what moves on its own.
- **Markers** (`markers: [{ at, name }]`, beside `tracks`): named moments, each name once, `at` within the length.
  The editor shows them on its ruler and snaps to them; a page plays from, to and waits for them by name
  (`world.timeline`: `play({ from: "door opens" })`, `await reached("inside")`). `markersOf`, `momentOf` (scene/keys.js).
- **Eases** (every key track: things, cameras, the look, filters): a key can say how it leaves for the next one,
  `[seconds, value, ease]`: `"smooth"` (slows to a stop at both keys: the default, and what a key without one does),
  `"linear"`, `"in"` (starts slow), `"out"` (ends slow), `"hold"` (stays, then jumps at the next key), or a bezier
  `[x1, y1, x2, y2]` as CSS's `cubic-bezier()` (y past 0 … 1 overshoots). `engine/scene/keys.js` (`valueAt`, `eased`,
  `EASES`); no format bump: older files have no eases and play as before. E.g. `[[0, 0, "out"], [1.2, 80]]`.
- **The camera** (`camera`): keys of `{ at, look }`, for whoever shows the scene: `timelineCamera(timeline, t)`.

`loadScene` plays the things' tracks (its `timeline`, from when it was built); people's tracks become their routines
(`timelineRoutine`, `personSteps`).

## Scripts

Not part of a scene: a script is a file of its own (`scripts/greet.json`, the editor's **🧩 Scripts**), a piece of
story a world plays: `runScript(world, script)` → `{ done, stop }` (`engine/scene/script.js`). Boxes joined by
arrows, read top to bottom:

```json
{
  "id": "greet", "badge": { "emoji": "👋" }, "label": "Greet",
  "nodes": [
    { "id": "start1", "type": "start", "at": [0, 0] },
    { "id": "walk1", "type": "walk", "who": "fox", "to": "bench", "at": [0, 90] },
    { "id": "night1", "type": "night", "at": [0, 300] },
    { "id": "say1", "type": "say", "who": "fox", "text": "Good night!", "at": [0, 420] },
    { "id": "end1", "type": "end", "as": "greeted", "at": [0, 560] }
  ],
  "links": [{ "from": "start1", "to": "walk1" }, { "from": "walk1", "to": "night1" }, { "from": "night1", "out": "yes", "to": "say1" }, { "from": "say1", "to": "end1" }]
}
```

- **When** boxes start a chain: `start` (when it's played), `tap` (`on`: a thing's or someone's name; none: any
  tap), `every` (`seconds`).
- **Someone**: `appear` (`where`; `model`: a glTF character, phase 10), `walk` (ways out: `next` once they're there,
  `off` as they set off; `do`: the move they do once there, else what the spot says; `speed`: m/s), `do` (`move`:
  one, or several, `"disco, groove"`: one of them by chance), `say` (`for`: seconds), `face` (turn to face); phase 10: `look` (keep looking at `to`; none: ahead again), `reach`
  (`to`, `hand`), `hold` (pick up a `thing`), `letgo`.
  **The world**: `show`, `play`, `lamp`, `time` (`time`: `"21:30"`); phase 10: `attach` (a `thing` `to` someone's `bone`; no `to`: off),
  `aim` (a `thing` keeps facing `to`), `near` (a `thing` keeps near `to`, no farther than `distance`).
  **The camera**: `camera`.
- **Wait / choose**: `wait`; `chance` (`percent`), `night` and `if` (`value`, usually an input, `"$guestHome"`, is
  `is`, compared as text: `"yes"` by default), ways out `yes` / `no`; `all` (wait for all: `count`
  ways in, `in1`, `in2`…: on once something's come in by each); `end` (`as`: how it ended).
- A link: `out` (which way out; else the box's first), `in` (which way in; else its first). A box starts once the
  one before it is done; several arrows out start them all. A box that fails stops its chain and says why
  (`onStep({ node, state, error })`); one that's interrupted stops quietly.
- `done`: how it ended (an end box's `as`, else `"done"` once everything it started has stopped; its taps and
  every… stop then too). `endingsOf(script)`: the ways it can end.
- `scriptToJs(script)`: the same as plain JavaScript (`scripts/greet.js`: `export default async function (world)`,
  → how it ended), the editor's ⤓ As code. A script can be written as code from the start too: the world plays either.
- A **world's story** (a world file's `story`, the editor's 🌍 World → 🎬 Story) is the same, with `script` boxes:
  `{ "type": "script", "script": "scripts/greet.json", "ends": ["greeted", "done"] }` plays that script (a .js too)
  and goes on once it's ended, by the way out named as it ended (`ends`: the editor writes them in from its end
  boxes; none: one way, `next`). Someone's boxes are a script's; `script` boxes a story's (`boxesFor("script" |
  "world")`). `playStory(world, worldFile, { scripts })`: `scripts(file)` gives the script.
- `validateScript(script)`; `SCRIPT_NODES`: what each box is and its settings (the editor builds its boxes from it).
- A box's `at` is where the editor draws it. Someone comes in's place and Time of day's time were `at` once too (and
  clashed with it): they're `where` and `time` now; an older file's `"at": "bench"` (words) still reads as them.
- `scene` (optional): the scene it's made for, `"scenes/house.json"`; the editor's Try plays it there (picking another
  one there writes it). Try has a key for each signal its When a signal comes boxes wait for, to send it as a page does.
- A loop of boxes goes round for ever as long as something in it takes time (a wait, a walk, a move for so long); one
  where nothing does stops after 500 boxes.
- **A page plays them**: `playScript(world, script, { inputs })` → `{ done, stop() }` (boxes or code, a .json's object
  or a .js's function). A project's `scripts/index.js` lists them by name, `SCRIPTS` (written by the engine's server
  whenever the folder changes: `scriptsIndexText(files)`): `playScript(world, SCRIPTS.dinner, { inputs })`.
- `restsOf(script, inputs)` → `{ [who]: { at, act, shown } }`: where it leaves everyone, from its boxes (If… by the
  inputs, By chance the likelier way; taps and every… left out), without playing it: a page puts people straight there
  (opened in the middle of something, a cut in a film).

## The look

How the scene looks round it (docs/roadmap.md phase 6; `engine/scene/look.js` reads it, `engine/scene/environment.js`
draws it in every view: the editor's **Look** workspace and its inspector's Look key, the player, `open()`'s stage).
Every part is optional; what a part leaves out is as usual (`lookOf(json)` fills it in).

```json
"look": {
  "sky": { "kind": "painted", "top": "#7FB2E5", "horizon": "#DCEBF2", "ground": "#9DBBD6", "clouds": 0.4 },
  "environment": { "hdri": "park", "power": 1, "background": false, "blur": 0 },
  "fog": { "near": 20, "far": 80, "color": "#DCEBF2" },
  "night": { "stars": 0.6, "moon": true, "fireflies": 20 },
  "shadows": { "soft": 0.3, "contact": 0.5, "wide": "auto" },
  "lamps": { "power": 1.4, "color": "#FFB25C" },
  "dark": 0,
  "quality": "auto",
  "preset": "golden-hour"
}
```

- **`sky`**: `kind` `"color"` (`color`: one colour), `"painted"` (a gradient from the `horizon` up to the `top`, on down
  to `ground` under it, with round cartoon `clouds`, 0 … 1; a cartoon sun where the scene's sun is) or `"physical"`
  (three's `Sky`, its sun where the scene's sun is, so sky and shadows agree; `haze` and `clouds`, 0 … 1). Drawn so
  the colours come out as written (through the tone mapping's inverse). A flat (iso) camera sees a flat picture of it
  behind the scene, a backdrop.
- **`environment`**: the light all round from an HDRI: one of the engine's (`studio`, `park`, `sunset`, `overcast`,
  `night`: small ones, painted by `content/hdri/make.mjs`) or a project's file (`"content/hdri/beach.hdr"`, `.hdr` or
  `.exr`, from the project's folder; Export takes it along). `power`; `background: true` shows it behind the scene
  instead of the sky, `blur` 0 … 1. It lights the things always, in the editor too.
- **`fog`**: `{ near, far }` (metres: from, and hidden at) or `{ density }` (everywhere, thicker with distance);
  `color`, else the sky's horizon. A flat camera counts from the scene's near edge, not from where it stands.
- **`night`**: how the night looks when it's dark (the API's `world.time`, the editor's night preview, the player's
  `night`): `stars` 0 … 1, a `moon` (true / false), `fireflies` (how many). There's a night when there's a sky or an
  HDRI; darker as it gets dark, the HDRI's light too.
- **`shadows`** (phase 7): with it, the sun's shadow map is fitted round the scene, and `soft` (0 … 1, default 0.25)
  widens its edges (a penumbra up to 30 cm); `contact` (0 … 1) puts a soft dark spot under each character, where
  they stand, even out of the sun; `wide` (`"auto"`: for a scene 40 m across or more, `true`, `false`) draws the
  sun's shadows in two cascades (three's `SunLight`), sharp near the camera across a big island (never on `low`).
  Without it: the sun's shadows as before.
- **`lamps`**: every lamp of the scene (its own `lights`, its things' lamps): `power` times each one's own,
  `color` each one's halfway to it.
- **`dark`**: how dark it is when its page opens, 0 (day) … 1 (night): the player's and `open()`'s night until
  `world.time` says, and the editor's night preview when it opens.
- **`quality`**: `"auto" | "low" | "medium" | "high"`: the most its page (the player, `open()`) draws it at.
- **`preset`**: the look it was started from. The engine's (`LOOK_PRESETS`: `golden-hour`, `rainy-day`,
  `party-night`, `candle-dinner`, `studio`) and a project's (`content/looks/<id>.json`:
  `{ label, icon, look, lighting }`) are applied by writing their parts (sky, environment, fog, night, shadows, lamps,
  dark) and the sun and sky's `lighting` into the scene (`presetPatch`), so a file always says its whole look and opens
  the same without the preset; `presetFrom(json)` makes one from a scene (the editor's *Save as a look…*).

Its numbers can be keyed on the timeline: a track `{ target: "look", prop: "fog.far", keys: [[t, value], …] }`
(`LOOK_PROPS`: `sky.clouds`, `sky.haze`, `environment.power`, `environment.blur`, `fog.near`, `fog.far`, `fog.density`,
`night.stars`, `night.fireflies`, `shadows.soft`, `shadows.contact`, `lamps.power`, `dark`); only what the look has is keyed (a painted sky has no haze). No `format` change: a
file without `look` is as it was.

### Camera filters

A camera's `filters` (phase 8; `engine/scene/filters.js`, drawn by `engine/core/post.js`): what its picture goes
through after the scene is drawn, one of each kind, each `on` unless it says `on: false` (kept, not drawn):

```json
"cameras": [{ "name": "main", "at": [8, 6, 8], "look": [0, 0, 0],
              "filters": [{ "kind": "focus", "focus": "fox", "range": 2 }, { "kind": "bloom", "power": 0.8 }, { "kind": "grade", "warmth": 0.3 }] }]
```

| kind | what | its numbers (default) |
|---|---|---|
| `shade` | ambient occlusion (three's GTAO): corners and creases shaded | `power` (1), `reach` (0.4 m) |
| `focus` | depth of field: sharp at a distance, or on a thing (`focus`: its name) | `distance` (6 m), `range` (2 m sharp), `blur` (1) |
| `tiltShift` | a sharp band across the picture, the rest blurred (a little model); `focus`: the band follows a thing | `at` (0.5: 0 the bottom … 1 the top), `band` (0.15), `blur` (0.6) |
| `bloom` | glow round bright things | `power` (0.8), `reach` (0.4), `from` (0.85: how bright before it glows) |
| `lines` | cartoon outlines (where the depth bends or the surface turns; none past 150 m) | `width` (1 px), `power` (0.85), `color` |
| `grade` | colour grading | `contrast`, `vivid`, `warmth`, `tint`, `light` (all −1 … 1, 0) |
| `vignette` | darker edges | `power` (0.45), `size` (0.55), `color` |
| `grain` | moving film grain | `power` (0.25) |
| `pixels` | pixelate | `size` (6 px) |
| `halftone` | printed dots, as a comic | `size` (8 px), `angle` (45°), `power` (1) |

They're drawn in two stages, whatever the list's order: `shade`, `focus`, `tiltShift`, `bloom` (in that order) on the
scene's light, before tone mapping; then the rest on the picture, in the list's order. Quality: `shade`, `focus` and
`tiltShift` at half size on `medium`, off on `low`. Only WebGPURenderer draws them (its WebGL 2 backend too); the old
WebGLRenderer (phones, `?renderer=webgl`) draws the scene without them.

Every number can be keyed: a track `{ target: "<the camera's name>", prop: "filter.bloom.power", keys: [[t, v], …] }`
(`FILTER_PROPS`); the camera's own track of where it is has no `prop` (`poseTrack`). `filtersAt(json, cam, t)`
(`scene/lighting.js`) is a camera's filters at a moment. Seen through: the player's camera (the one live on the
timeline, else the one its view was set from, else the main one), `open()`'s shots from a scene camera
(`world.camera.filters`), and the editor's **Look** view (the camera looked through, else the main one). No `format`
change: a camera without `filters` is as it was.

## Playing one: `createPlayer()`

`createPlayer(el, json, { cast: [{ id, look }], size, view, follow, night })` (`engine/scene/player.js`): a scene on a stage
of its own, with the cast in it (their timeline track, else its steps: `withCast`), its timeline playing (`follow`:
through its camera), `play()`, `pause()`, `seek(t)`; its look over it (`night` 0 … 1, `setNight(n)`: its night's
stars, moon and fireflies; `ready`: its HDRI and sky are in). What an exported page shows (the editor's ⤓ Export → 🌐), and
what the editor takes pictures and videos with.

## Validation

`validateScene(json)` → `[{ path: "walls[3].openings[0]", message: "to is before from" }]`, used by the dev server
on save (as it already checks JSON), by the editor, and by a test that loads every scene in the repo. Plain JS, no
schema library.

## Steps to build it

0. **Commit `engine-extract`** (the engine split, still uncommitted on its branch) and merge it, so this starts
   from there.
1. `engine/scene/`: `loadScene` (ground, rooms, slabs, walls with fold-down, layout, parts, locals, motions, paths,
   spots, places, `find`, `route`), `validateScene`, `upgradeScene`. Mostly moved code: islands kit, `scene.js`'s
   walls and floors, `house/index.js`'s `placer`, `residents.js`'s `route`.
2. `createSceneView`; `createIslandView` becomes an alias for it. Islands: add `"format": 1`, delete the stray keys.
3. The house: the conversion script → `house.scene.json`; `scene.js`, `furniture.js`, `residents.js`,
   `house/index.js` switch to the scene; `plan.js`, `paths.js`, `layout.json` go.
4. Workshops: the island and house workshops save into the scene files; the server validates them.
5. The app's hard-coded coordinates (`decor.js`, `moments.js`, `party3d.js`, `reminders.js`, `people.js`, the
   mood lamp and parcels in `scene.js`) move into `scenes/house.json` as named places and spots.
6. Islands move to `scenes/islands/` (with `index.js`, `pictures/`, README, TUTORIAL; picture `src` paths updated);
   `engine.config.json` points there; `sw.js` caches `scenes/`.
7. **Check:** screenshots of the apartment (demo mode, fixed times: morning, evening, night, a party) and of every
   island, before vs after, must match; the smoke test; the old/new character comparison.

## Decided (2026-10-19)

1. All scenes in `scenes/` (`scenes/house.json`, `scenes/islands/`).
2. The hard-coded coordinates move into the scene in step 1.
3. Scenes can carry their own `assets` from step 1.

## As built

- **Spots, 2026-10-23**: one shape everywhere, `{ at: [x, z], face, pose, y, … }`, in the scene's `spots` (they
  were `paths.spots` with `x, z, rot`) or on a layout item; an island's stays name a spot (`{ stay, spot }`) instead
  of carrying their own `at`, `face`, `pose`, `y` (`splitStays()` turns written-out stays into spots: the timeline's,
  the island workshop's). The validator says when a stay has no spot.
- **Walking, 2026-10-23**: islands have a `paths` network too. Between two stays in a row at spots with a `node`,
  `walkRoute(steps, resolveScene(json))` puts in the walk along it (`{ go, via: true }` steps: node to node, then the
  stay slides them onto the spot); `routineOf`, the locals and `withCast` play that. The islands' plain walking go
  steps were made into networks once (29 of 52 routes; the others climb, swim, run, ride, take stairs or have one
  stay), checked: the same stays in the same order, along lines walked before.
- **Places** can also be `{ "at": […], "turn": … }` (turned) and `{ "points": [[x, y, z] | { "at", …extra }] }` (a few
  points: strings of lights, candles); the same name on several things adds their points up. `resolveScene` gives
  every place as `{ x, y, z, turn, points: [{ x, y, z, … }], …extra }`. Spots keep any extra fields (`act`, `chair`…).
- **`view`** is `{ center, size }` for an interior (`size`: the footprint, [w, d]); an island's view comes from the
  stage for now.
- **`wallStyle`** also has `slab` (the slab's colour); a slab can have its own `color`.
- **The view**: `createSceneView(el, { scenes, latitude, onTap, seeds })` → `show(id, kinds, looks)` (no separate
  `cast()`: `show` says who's there). `createIslandView(el, { islands })` is the same.
- **`loadScene`** returns `light(night)` and `tick(t, dt, { dark, who })` separately (the view sets the lights, moves
  the visitors, then ticks the scene), plus `graph` (`route`, `nearest` on node names).
- **Checked**: every apartment situation (moments, decorations, parties, weather, reminders, from the front and the
  back) and every island by day and at night render the same meshes in the same places as before (world positions
  within 1 cm; what differs is random blinks and bubbles). `tests/scenes.mjs` validates every scene and checks that
  every place and spot the app asks for exists.
