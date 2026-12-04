# Plugins

The Cat engine is becoming a **small core** with **every feature a plugin**, each a package of its own (roadmap phase
18). This page is the contract between them. It grows as features move out of the core; what's here is what the core
already asks and gives.

## The rules

1. **The core never imports a plugin.** The engine's own plugins are named in one file, [plugins.js](../plugins.js),
   which `loadScene` and `validateScene` load, so pages, the editor and the tests all have them.
2. **A plugin imports nothing of the engine.** Its engine part imports only `three` (one copy: a peer dependency, as a
   frontend's `vue`; decided 2026-12-02) and its own files, and gets what it may use of the engine handed to it; its
   frontend imports only `vue`, `catuix`, `three` and `@cat-engine/editor-api` (and its own package's files). So a plugin
   can't reach into the core's insides (nor the editor's), nor into another plugin's.
3. **Plugins don't reach into each other.** Something two features share (a railing: the fences, the stairs, the
   terraces) is a building block of the core's (`kit.railingAlong`), not one plugin's. A plugin can **need** another
   (below): then it builds on what that one gives (its hooks, its services), never on its files.
4. **A field is one plugin's.** Two plugins can't both have `fences`.
5. **Scene files don't change.** A feature moved into a plugin reads the same file as before.
6. **A plugin is a package that could be a repository of its own** (decided 2026-12-03): its own npm name
   (`@cat-engine/…`), `package.json`, README and tests; nothing in it reaches out of its folder (no `../../`: not in
   its code, nor in its README's links); what it uses that isn't its own (`three`, `vue`, `@cat-engine/editor-api`) is
   a peer dependency. Its own tests run without the engine (`npm test` in the package: its checks, its lines, its
   part of the walking network); the engine's tests build it in scenes.

[test/plugins.test.mjs](../test/plugins.test.mjs) holds rules 1, 2, 4 and 6.

## A plugin's package

```
packages/character/
  package.json      "catEngine": { "engine": "./engine.js", "editor": "./editor/index.js" }
  engine.js         its part of scenes: fields, checks, build (below)
  editor/index.js   its frontend: what it contributes to the editor's slots (The editor's side)
  editor/*.vue      its own components
```

A package is a plugin when its `package.json` says `catEngine`, and its folder's name is its id. Either part can be
missing (a plugin that's only a button has no engine part). Pages only ever load the engine part.

```json
"catEngine": { "label": "Fences", "icon": "fence", "about": "Railings, fences, hedges…", "engine": "./index.js", "editor": "./editor/index.js" }
```

`label`, `icon` and `about` are what Settings → Plugins shows.

## Plugins that need others

A plugin can build on another (decided 2026-12-03: roads and stairs build on the walking network; people don't: with
it off they stand where they are). It says so in its
`package.json` and its engine part, the same ids in both (a test holds it):

```json
"catEngine": { "label": "Roads", "icon": "road", "needs": ["walking"], … }
```

- A plugin whose need is off (or isn't there) **is off too** (`isPluginOn`); a loop is never on.
- In Settings → Plugins, switching one **on** switches on what it needs; switching one **off** switches off what needs it.
- **The graph** (Settings → Plugins, `PluginGraph.vue`): read top to bottom, the core at the top, each plugin with its
  icon and its name under what it needs (none: under the core); an off one faint, its lines dashed. The engine's own:
  `pluginGraph()` → `{ nodes: [{ id, label, needs, depth }], problems }` (depth 1: the core alone).

Now:

```mermaid
graph TD
  core["The core"] --> character["Characters"]
  core --> fences["Fences"]
  core --> stats["Scene stats"]
  core --> setups["Setups"]
  core --> walking["Walking network"]
  walking --> roads["Roads"]
  walking --> stairs["Stairs"]
```

## Which plugins a project uses

A project says it in its `engine.config.json`:

```json
{ "plugins": ["fences", "scene-stats"] }
```

None said: all of them (a new plugin is on). Settings → Plugins has a switch each: it writes the list (all on again: the
setting taken out) and the editor starts again with it, its tabs as they were. A plugin that's off:

- leaves **nothing in the editor**: no tool, workspace, panel, inspector part, outliner rows or button (its slots skip it);
- **isn't built or checked** in scenes (the core still knows it: `setPluginsOn(ids)`, `isPluginOn(id)`, `knownPlugins()`);
- a scene that has some of it **keeps it as it is** (saving writes only what changed) and **says so** in its problems:
  "`fences` needs the Fences plugin, off in this project".

The engine on its own (no project) uses all its plugins. Pages still build every plugin's fields for now: choosing them
for pages comes with loading the engine parts on demand.

## The engine's side

### A plugin's engine part

```js
// packages/fences/index.js
export default {
  id: "fences",
  fields: {
    fences: { check(value, json, { err, warn, isNum, isPt, onLevel }) { … } },
  },
  build(root, json, api) {
    // add to root (a THREE.Group: the scene's)
    return { doors, tickDoors(dt) { … } };   // all optional
  },
};
```

| | |
|---|---|
| `id` | its name: lowercase letters, numbers and `-` |
| `fields` | its part of a scene file: each key, and `check(value, json, helpers)` reporting problems with `helpers.err(path, message)` (it doesn't work) or `helpers.warn` (it works, but). `helpers`: `isNum`, `isPt(v, [2, 3])`, `onLevel(path, x)` (a `level` that's one of the file's floors). A file key a plugin has is a scene setting (no "left over?" warning). `items` (optional): the field is a list of **things in the scene** (below) |
| `build(root, json, api)` | its part of the 3D, called only when the file has one of its fields. Returns (all optional) `{ doors, tickDoors(dt), tick(t, dt), ready(scene), api }`: its doors are the scene's (`world.door(name)`, the auto ones open when someone comes); `tick` every frame the scene's ticked (a world given a scene it didn't build, `createWorld(json, { loaded })`, ticks only these: `tickParts`); `ready(scene)` once the scene is all built (loadScene's result: its things, `places`, `restate`); `api`, what a page gets for this scene: `scene.plugin(id)`, `world.plugin(id)` (🎄 setups: `on("xmas")`) |
| `paths(json)` | its part of the **walking network**, called only when the file has one of its fields (below) |
| `wells(json, y)` | where its things go up **through a floor** at height `y`: convex outlines `[[x, z]…]` the floors, their slabs and the ceilings under them leave open (🪜 the stairs'), called only when the file has one of its fields |
| `check(json, helpers)` | its look at the **whole scene** when it's on, after the fields' checks: `helpers` as the fields', and `data` (`resolveScene`'s: the rooms, the spots, the network) |

### The api a build gets

| | |
|---|---|
| `THREE` | three.js (the engine's: one copy) |
| `kit.box`, `kit.mat` | a rounded box, a material (core/kit.js) |
| `kit.floorTexture(color, tiles)` | a paving's texture (a walkway's) |
| `kit.railingAlong(group, points, { height, color })` | a railing along a line of points |
| `kit.material(name, tint)` | a material of the scene's or the library's by its name (`"@oak"` or `"oak"`), ready to draw, tinted; none: `null` |
| `floorY(level)` | a floor's height (no level: 0) |
| `groundAt(x, z)` | the ground's height there (an island's hills), or `null` (no ground) |
| `own(group, kind, i)` | says a group is item `i` of that kind: the editor picks it by that |
| `place(item)` | a thing of the library built as a layout item is (`asset`, `x`, `y`, `z`, `turn`, `size`, `p`), into the scene's root but not one of its layout's (the editor doesn't pick it) → its group; its lamps say `lampIn` (🎄 what a setup adds, built when it's first on) |

The api is frozen: a plugin can't change what the next one gets.

### Its part of the walking network

A plugin whose things people (or cars) go along adds to the scene's walking network with `paths(json)` (the 🛣 Roads
plugin: a walking line a lane):

```js
paths(json) { return { nodes: { road0_0: [x, z], road0_1: [x, z, y] }, edges: [["road0_0", "road0_1", { use: ["drive"], oneWay: true }]],
                       uses: { road0_0: ["drive"] }, ends: [{ n: "road0_0", skip: (name) => name.startsWith("road0") }] }; }
```

| | |
|---|---|
| `nodes`, `edges` | its points and lines, joined to the file's own (`paths`); an edge's meta says who goes along it (`use`: walk, run, cycle, drive; none: people), `oneWay`, `crossing`, `turn` |
| `uses` | who goes to each of its points (none: people) |
| `ends` | its **loose ends**: once everything's in (the file's paths, the stairs, every plugin's), the core joins each to the nearest point within 1.2 m that someone who goes there can use too, but not one `skip(name)` says is its own. `resolveScene(json).ends` lists them (`[{ n, use }]`): a world joins a plugin's scene's to the scenes round it |

### Services: what the core asks a plugin for

A plugin can **provide** a service by name; the core asks for it where it needs what the plugin does, and goes
without when it isn't there (no plugin, or off):

```js
export default { id: "character", provides: { people: { buildCharacter, poseFor, makeWalker, … } } };
```

`service("people")` → it, or `null`; `providerOf("people")` → the plugin that has it, on or off (to say which one is
missing). The Characters plugin's `people`: the scene builder draws the people living in a scene with it, the cast
and the editor's view their people, `world.character` makes someone with it. Without it: nobody is drawn, the people
stay in the file (the scene says they need the plugin), `world.character` throws "needs the Characters plugin".

### Loaded when it's needed

A big plugin can be **known at once and loaded later** (the Characters plugin: a page without people never downloads
the rig). `plugins.js` registers it with `registerLater({ id, label, provides: ["people"], load: () => import(…) })`:
it's in the lists, on or off, and `providerOf("people")` names it, but its services are `null` until it's loaded.

| | |
|---|---|
| `readyFor(json, { cast, people })` | loads what a scene needs (people: someone living there, the cast's routes or tracks, a cast to show, or `people: true`), before `loadScene`, `createWorld`, `createPlayer` |
| `needService(name)` | a service, its plugin loaded if it's on and isn't yet; `null` when none is on |
| `loadPlugin(id)`, `loadPlugins()` | one plugin, every plugin in use (the editor loads them all at its start, their frontends too) |

`open()` and the exported play page call `readyFor` themselves (`open(el, scene, { characters: true })`: someone
can be brought in though the scene has nobody). A plugin that's off is never loaded, its frontend neither. The
engine's main entry (`index.js`) doesn't say the Characters functions any more: **`cat-engine/characters.js`** does
(`buildCharacter`, `poseFor`, `applyPose`, `makeRig`, `wardrobeKit`…), for a page or an app that builds someone
itself; importing it loads the plugin. An app that builds its own scenes with people (`loadScene`, `createWorld`)
imports it, or awaits `readyFor` first.

### The engine's api for a plugin's files

A plugin whose files need the engine **as they load** (the Characters plugin: a material made once, a building kit)
gets the engine's api before they run: [plugin-api.js](../plugin-api.js) puts it where its files read it (a global;
`packages/character/lib/engine.js`), and `plugins.js` loads it first. Still nothing imported: the engine hands it over.

| | |
|---|---|
| `kit` | core/kit.js: boxes, cylinders, spheres, materials, shared geometry; `ball`, `shade`, `mix`, `lum` |
| `parts`, `materials` | core/parts.js (a look's parts, worn), core/materials.js (textures) |
| `looks`, `registry` | the looks (animals, tops, hats…), the registry (moves, the cast, skeletons, channels) |
| `skeleton`, `probe` | core/skeleton.js (channels, rest poses, angles), core/probe.js (the ground under a point, a target's point) |
| `floors` | a scene's floors and what's on them: `levelsOf(json)`, `levelOf(json, id)`, `levelY(json, id)`, `floorHeight(json, id)`, `floorOutlines(json, id)` (its rooms' and slabs' outlines), `insidePolygon(pts, x, z)` (the Stairs plugin: how high, the floor up there) |

(The engine's own modules can be waiting on something as they load (a top-level `await`), so a plugin's file may run
before the api is there: it then waits for it, which plugin-api.js says when it's set.)

### Things in the scene: a field's items

A field whose value is a list of things (fences) says so with `items`, and the editor then handles them **by itself**:
picks them, moves them, drags their points, deletes them (Del), mirrors them and copies them to a new floor, keeps
the picked one picked across undo, and lists a gate's name among the script's doors. The plugin's build marks each
one's group with `api.own(group, kind, i)`.

```js
fields: { fences: { check, items: { kind: "fence", points: true, level: true, plan: true, layer: "outdoor", standOn: false, doors: (f, i) => gateNames } } }
```

| | |
|---|---|
| `kind` | what a picked one is (`{ kind: "fence", i, k? }`: `k`, one of its points) |
| `points` | each has `points: [[x, z, y?]…]`: moved by moving them, a handle on each, mirrored |
| `at`, `turn` | **placed** instead: each has `at: [x, z]` (and `turn`, radians): moved (and turned) with the gizmo, mirrored (🪜 stairs) |
| `snap(json, item)` | where one's being moved (`item` at it): `[dx, dz]` onto something, or `null` (stairs onto the floor's edge up there); Alt held: not |
| `copy: false` | a floor copied above or below doesn't take them (stairs: they'd go up from the floor they reach) |
| `level` | each can be on a floor (`level`): added on the floor in view, copied with it, counted in its floor's row |
| `plan` | picked in the Plan (the view's walls mode) |
| `layer` | the view's layer it's shown with (`outdoor`) |
| `standOn: false` | spots and places aren't put on top of it |
| `lift` | a point's handle goes up and down too: its height (`[x, z, y]`; a road climbs) |
| `mirror(item)` | what else changes when it's mirrored (its points are, by the editor): a road's lanes change sides |
| `world` | a **world file** can have the field too (below) |
| `doors(item, i)` | the names of its doors (the script's door list) |

### In world files: things between the scenes

A field whose items say `world: true` can be in a world file too, each item with a `name`, and so can the plugin's
other fields (🛣 `roads` and `driveOn`). They're **a scene of their own**, named after the plugin (`"roads"`), loaded
once the scenes are in; its loose ends (above) that people can use are joined to the scenes' walking points near them.
`validateWorld` checks the names, then the plugin's own checks. The editor's World page shows the plugin's section
there (its `world` slot) and draws its things' points as dots, moved with the arrows; a new one is drawn point by point.

### Registering

```js
import { definePlugin, registerPlugin } from "./core/plugins.js";
import mine from "./packages/mine/index.js";
registerPlugin(definePlugin(mine));
```

`definePlugin` checks its shape; `registerPlugin` refuses a second plugin with the same id, or a field another one has.
`pluginList()`, `pluginById(id)`, `fieldOwner(key)`, `usesPlugin(json, plugin)` read the registry.

## The editor's side

Each plugin brings **its own frontend**: its own `.vue` components and buttons. The editor's frame is a set of named
places, **slots**; a plugin's `editor/index.js` says what it puts in which, and the editor shows it there. A plugin
that isn't there leaves nothing behind: no tab, no workspace, no button, no menu entry, and its code never loads.

```js
// packages/character/editor/index.js
export default {
  id: "character",
  contributes: {
    doc:       { id: "character", label: "Character", icon: "cat", view: () => import("./CharacterView.vue") },
    workspace: [{ doc: "scene", id: "rig", label: "Rig", icon: "bone", after: "animate" }],
    panel:     [{ id: "pose", title: "Pose", icon: "person-standing", home: "right", component: () => import("./PosePanel.vue") }],
    inspector: [{ kinds: ["bone", "ik"], component: () => import("./BoneProps.vue") },
                { rail: { id: "rig", icon: "bone", title: "The rig" }, component: () => import("./RigTab.vue") }],
    tool:      [{ id: "bone", label: "Add a bone", icon: "bone", key: "B" }],
    menu:      [{ in: "context", label: "Mirror the pose", icon: "flip-horizontal", run: (ed) => … }],
  },
};
```

A plugin that's only a button:

```js
export default { id: "screenshot", contributes: { menu: [{ in: "top-bar", label: "Screenshot", icon: "camera", run: (ed) => ed.view.snapshot() }] } };
```

### The slots

| Slot | What it is | Needs | Shown |
|---|---|---|---|
| `doc` | a kind of file: a key on the top bar, its own main view, inspector, outliner and library parts, workspaces (Animation, Character…) | `id`, `label`, `icon`, `folder` (its content folder: a file there is one), and **either** `view` (its own main view) **or** `asScene(json)` (shown in the editor's 3D view: the scene it makes of the file; `viewKey()`: shown again when it changes, `viewNote()`: a word in the view's header); `inspector`, `outliner`, `library` (components; `libraryTip`, `find`, `libraryHint`: the library's words), `workspaces`, `tip`, `first(ed)` (the file the top bar's key opens), hooks: `opened(ed)`, `tabState: { get, set }` (kept per tab), `fix(scene)` (after an undo), `live(data, ed)` (registered as it's edited) | yes |
| `workspace` | a mode of a kind of file: Layout, Plan, Lights, Animate, Look | `doc`, `id`, `label`, `icon`; `tip`, `set`, `after` / `before` | yes |
| `panel` | a panel in any dock (left, right, under the view), that can go in a window of its own: Timeline, Nodes | `id`, `title`, `icon`, `component`; `home`, `docs` | yes |
| `inspector` | a key on the inspector's rail (as Sun & sky's), and/or its part for a kind that's picked | `component`, and `rail: { id, icon, title }` or `kinds` | yes |
| `outliner` | a section of the outliner, its rows | `id`, `section`, `icon`, `rows(scene)` → `[{ icon, label, note, sel }]`; `under: "plan"`; or `under: "top"`: a section of its own where the modes' order puts its `id`, with `groups(scene)` → `[{ id, label, rows, add?: { label, tip, run(ed) } }]` (sub-lists, each with its ＋) and `note(scene)` | in the Plan's group |
| `tool` | a key in the view's tools, point by point (Enter, or the last point again, finishes), or one click (`once`) | `id`, `label`, `icon`, `mode` (the view's: `walls`…), `done(ed, points)`, or its own clicks: `click(ed, point)` on the floor, `pick(ed, sel)` on things (no floor clicks then), `off(ed)` when put away; or a plain button, `run(ed)` with `on(ed)` (lit); `hint` (a component in the hint line; none: its `tip`), `min` (points, 2), `once` (one click: `done(ed, [point])`, the tool put down: stairs at their foot) | in the Plan's tools |
| `menu` | a button in a menu: `top-bar` (by Rehearse, Export), `add` (Shift A), `context` (right-click), `search` (F3), `file`, `view-header` | `in`, `label`, `icon`, `run(ed)`; `tip`, `keys`, `group`, `mode` (`add`: the view's mode it's for); `search`: `when(ed)` (shown only then), `label(ed)` may be a function | `top-bar`, `add` (Shift A); every button in F3 too |
| `status` | something in the status line | `component` | yes |
| `world` | its section of the World page, for its things between the scenes (its field's items say `world: true`) | `field`, `title`, `icon`, `component`: it gets `def` (the world file), `items`, `drawing` (the points of the one being drawn, or null), `set(target, key, value)` (empty takes it out; saved), `remove(name)`, `draw(item)` (a new one: what it is; drawn in the view), `finish()`, `drop()` | yes |
| `viewport` | what it draws in the 3D view, and the handle and moves of what it picks there | `draw(view)` (every frame it changes: `view.add(obj)`, `view.THREE`, `view.data` the resolved scene, `view.mode`, `view.picked`, `view.shows(k)`, `view.onFloor(y)`, `view.colors`); `kinds` with `handle(sel, view)` → `{ at, turn, turnable, lift, move }` and `moved(sel, where)`; `remove(sel)` (Del); `pick(sel)` → true: a click the view was waiting for, used; `puts: { kind: { put(at, into), floor? } }` (a new one where it's clicked: `ed.placeFrom(kind)`); `hint` with `hinting(ed)` (the status line then); `shows: [{ key, icon, label }]` in the view's :eye: menu (`showsAll`: a mode that shows them all) | yes |
| `settings`, `help` | a section of Settings; help pages | `title`, `component` (`help`: `id`) | to come |

Every entry can say **for which files** (`docs: ["scene"]`) and **when** (`when(ed) → true`), and **where among the
editor's own** (`after: "animate"`, `before: "look"`; several after the same one stay in the order they came, and
plugins load in the order of their ids, so it doesn't depend on which came first). A component is
`() => import("./X.vue")`: it loads the first time its slot shows. An entry that's missing something is said (in the
console, and kept in the registry's `problems`) and its plugin is left out, not half shown.

### What a frontend may use: `@cat-engine/editor-api`

The one thing of the editor a plugin's component imports. `useEditor()` in a component's setup (a button's
`run(ed)` gets the same):

| | |
|---|---|
| `ed.doc`, `ed.file` | the kind of file in front, its path |
| `ed.scene` | the file's data: read it; change it only through `ed.change` (with a lens: the file as the lens shows it) |
| `ed.lens`, `ed.file0` | **a lens**: the file shown another way by a plugin, what's done to it written back by it (🎄 setups: the scene with some on, the one being edited). Set `{ id, label, info, get(file) → shown, put(shown, file) → file }` (null: as it is); read: `{ id, label, …info }` or null. What's picked is let go; undo, redo and saving go by the file itself; another file or tab puts it down. `ed.file0`: the file as it is, underneath |
| `ed.showPanel(id)` | a panel shown (in front where it is, else in its dock): a plugin's own by its id |
| `ed.change(what, fn)` | an edit: `fn(scene)` changes it, one undo step, saved; `what` is how Undo says it |
| `ed.picked`, `ed.select(s)` | what's picked; pick something (`null`: nothing) |
| `ed.playhead` | the timeline's moment (seconds): read and set |
| `ed.status(text, ok)` | a word in the status line |
| `ed.view` | the 3D view, or `null` |
| `ed.open(file)` | open a file in a tab |
| `ed.add(kind, item, what)` | a new thing of a kind the plugin owns (its field's items), on the floor in view → its index |
| `ed.floors`, `ed.floor`, `ed.moveToFloor(sel, id)` | the file's floors (`[{ id, label, y, ground }]`), the one in view (`{ id, label, y }`: what's drawn goes on it); something onto another floor |
| `ed.sel`, `ed.batch(what, fn)`, `ed.resolve(json)` | what was picked last; several edits as one undo step; a scene file's resolved data (spots, places, the network) |
| `ed.linking`, `ed.placeFrom(what, from)`, `ed.placing`, `ed.placeInto` | the view waits for a pick (the viewport entry's `pick`: :link: the point to link to); the next click puts a new one of a kind (its `puts`; null: none), what's being put now and from what |
| `ed.mode`, `ed.tool`, `ed.show`, `ed.redraw()` | the view's mode (set it too), the tool in use, what's shown over the view (`{ key: on }`), what the plugins draw drawn again (their own state changed) |
| `editorService(name)` (the core's side) | a frontend's `provides`, while its plugin is on (null when off): the core's forwarders for what moved out (`actions.js`: walking) |
| `ed.useTool(id)`, `ed.draft` | a tool of the view in use (a plugin's: its id); what it has drawn so far (set it: the line on to the mouse, from a point) |
| `ed.version` | goes up at every change of the file (to read it again in a computed) |
| `ed.setProp(key, value)`, `ed.setBadge(badge)` | the open file's own settings, its badge (one undo step) |
| `ed.fileOf(folder, id)`, `ed.deleteFile(kind, id)` | a file of a content folder by its id; one deleted |
| `ed.playing`, `ed.cast`, `ed.files(folder)` | the view running or still (read and set); the project's cast; a content folder's files (`[{ id, file }]`) |
| `ed.engine` | the engine's view tools for a kind of file's own view: `createRenderer`, `createMover` (the move-and-turn handles), `badgeText` |

A frontend's modules that aren't components get the same api with **`setup(ed)`** (the plugin's `editor/index.js`:
`setup: (ed) => …`, called when the editor registers it). The editor's own `<Badge>` and `<BadgeField>` are there for a
plugin's components, as catUIX's are, and `<MaterialPick>` (a material of the library's or the project's: the stairs').

A frontend may also import its own package's files, its engine part too (fences' take their kinds from it).

Components use catUIX for their controls (`<Fader>`, `<Seg>`… are there without importing), so a plugin looks like
the rest of the editor in both themes.

### How the editor finds them

Every `packages/*/editor/index.js` is found by itself (the editor's `plugins.js`), checked against the slots
(`editor/src/slots.js`, held by [test/slots.test.mjs](../test/slots.test.mjs)), and its entries go in their slots: its
panels and workspaces join the editor's own tables, the rest is read where each slot is drawn.

## What's a plugin now

| Plugin | Package | Engine part | Frontend |
|---|---|---|---|
| Scene stats | [packages/scene-stats](../packages/scene-stats) | none | one button by Rehearse: what the scene holds (the smallest plugin: an example to start one from) |
| Characters | [packages/character](../packages/character) | the `people` service (people living in scenes, the cast, `world.character`) | [editor/](../packages/character/editor): the **Character** kind of file (them in a pose in the editor's 3D view, their look, the poses, the wardrobe) and the **Animation** kind (its own view, keys and curves, inspector, outliner and library parts). People in scenes are core data: the editor's controls for them show only when a plugin provides `people` (`hasPeople()`) |
| Roads | [packages/roads](../packages/roads) | `roads`, `driveOn` (its items: `road`, lifted, mirrored, in world files too); its part of the walking network (a line a lane) | [editor/](../packages/roads/editor): the road tool (its hint: the kind), Shift A, its rows in the outliner, its part of the inspector (its plan, its lanes across, width and height at a point, lanes, crossings, which side cars keep to), its section of the World page |
| Walking network | [packages/walking](../packages/walking) | `paths`, `spots`, `places`; the `walking` service (the scene's network with what the others' `paths` add, their loose ends joined; routes); its look at the whole scene (`check`) | none yet: the editor's own Paths workspace, mode and outliner section show only when it's on (`hasWalking()`) |
| Stairs | [packages/stairs](../packages/stairs) (needs Walking network) | `stairs` (its items: `stairs`, placed and turned, snapped onto the floor's edge up there); its build, its walking line (`paths`), the stairwells (`wells`) | [editor/](../packages/stairs/editor): the stairs tool (one click: their foot), Shift A, its rows in the outliner, its part of the inspector (their plan and side step by step, how comfortable, the top and the end to drag; everything they say) |
| Setups | [packages/setups](../packages/setups) | `setups` (a scene in several versions: what each adds, changes, hides, its people); its build: the switch a page gets (`scene.plugin("setups")`); the whole scene's check | [editor/](../packages/setups/editor): the Setups panel (an eye each, the Edit key; what it adds, changes and hides; its people), a word in the status line, the Setups key by Rehearse; it edits through the **lens** |
| Fences | [packages/fences](../packages/fences) | `fences` (its items: `fence`) | [editor/](../packages/fences/editor): the fence tool (its hint: the kind), Shift A, its rows in the outliner (the Plan's), its part of the inspector |

## To come

As features move out, the contract gets what they need, one at a time (the roadmap's phase 18):

1. ~~The slots and `@cat-engine/editor-api`~~ (done: workspace, panel, inspector, menu `top-bar` and F3, status).
2. ~~Fences' frontend~~ (done: `packages/fences/editor/`; the `tool`, `outliner` and `add` slots shown; things in the
   scene handled by their items; `scene/fences.js` gone: the editor names no plugin).
3. ~~Which plugins a project uses~~ (done: `engine.config.json` "plugins", Settings → Plugins, Scene stats).
4. Then the editor's own features, one at a time: the slots proved by moving them. **Characters** (2026-12-02):
   ~~its engine part~~ (`packages/character`: the rig, poses, walking, models, the wardrobe; the `people` service);
   ~~its frontend~~ (the Character and Animation kinds of file: the `doc` slot), ~~loading it only when a scene has
   people~~. **Roads** (2026-12-03): ~~all of it~~ (its part of the walking network, `lift`, `mirror`, world files, the
   `world` slot). **Walking network** and **Stairs** (2026-12-03): ~~their engine parts~~ (the `walking` and `stairs`
   services, the `wells` hook, plugin-level `check`, the `floors` api); ~~the stairs' frontend~~ (placed items, `snap`,
   one-click tools); the walking network's frontend next (the Paths workspace). Then outdoor, the look, lights, filters, node materials, architecture.

Later: a plugin's **upgrade steps**, its **keyable numbers**, its part of the **world API**, the services it adds to
(light blockers, picking); **publishing** (a scope first: `@cat-engine/…` is what the packages say now).
