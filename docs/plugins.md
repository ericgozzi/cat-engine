# Plugins

The Cat engine is becoming a **small core** with **every feature a plugin**, each a package of its own (roadmap phase
18). This page is the contract between them. It grows as features move out of the core; what's here is what the core
already asks and gives.

## The rules

1. **The core never imports a plugin.** The engine's own plugins are named in one file, [plugins.js](../plugins.js),
   which `loadScene` and `validateScene` load, so pages, the editor and the tests all have them.
2. **A plugin imports nothing of the engine.** Its engine part gets what it may use in the `api` its functions are
   handed; its frontend imports only `vue`, `catuix` and `@cat-engine/editor-api`. So a plugin can't reach into the
   core's insides (nor the editor's), nor into another plugin's.
3. **Plugins don't know about each other.** Something two features share (a railing: the fences, the stairs, the
   terraces) is a building block of the core's (`kit.railingAlong`), not one plugin's.
4. **A field is one plugin's.** Two plugins can't both have `fences`.
5. **Scene files don't change.** A feature moved into a plugin reads the same file as before.

[test/plugins.test.mjs](../test/plugins.test.mjs) holds rules 1, 2 and 4.

## A plugin's package

```
packages/character/
  package.json      "catEngine": { "engine": "./engine.js", "editor": "./editor/index.js" }
  engine.js         its part of scenes: fields, checks, build (below)
  editor/index.js   its frontend: what it contributes to the editor's slots (The editor's side)
  editor/*.vue      its own components
```

A package is a plugin when its `package.json` says `catEngine`; either part can be missing (a plugin that's only a
button has no engine part; fences have no frontend yet). Pages only ever load the engine part.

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
| `fields` | its part of a scene file: each key, and `check(value, json, helpers)` reporting problems with `helpers.err(path, message)` (it doesn't work) or `helpers.warn` (it works, but). `helpers`: `isNum`, `isPt(v, [2, 3])`, `onLevel(path, x)` (a `level` that's one of the file's floors). A file key a plugin has is a scene setting (no "left over?" warning) |
| `build(root, json, api)` | its part of the 3D, called only when the file has one of its fields. Returns `{ doors, tickDoors(dt) }` (optional): its doors are the scene's (`world.door(name)`, the auto ones open when someone comes) |

### The api a build gets

| | |
|---|---|
| `THREE` | three.js (the engine's: one copy) |
| `kit.box`, `kit.mat` | a rounded box, a material (core/kit.js) |
| `kit.railingAlong(group, points, { height, color })` | a railing along a line of points |
| `floorY(level)` | a floor's height (no level: 0) |
| `groundAt(x, z)` | the ground's height there (an island's hills), or `null` (no ground) |

The api is frozen: a plugin can't change what the next one gets.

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
| `doc` | a kind of file: a tab on top, its own view and workspaces (Scene, Character, World, Material) | `id`, `label`, `icon`, `view` | to come |
| `workspace` | a mode of a kind of file: Layout, Plan, Lights, Animate, Look | `doc`, `id`, `label`, `icon`; `tip`, `set`, `after` / `before` | yes |
| `panel` | a panel in any dock (left, right, under the view), that can go in a window of its own: Timeline, Nodes | `id`, `title`, `icon`, `component`; `home`, `docs` | yes |
| `inspector` | a key on the inspector's rail (as Sun & sky's), and/or its part for a kind that's picked | `component`, and `rail: { id, icon, title }` or `kinds` | yes |
| `outliner` | a section of the outliner, its rows | `section`, `rows(scene)` | to come (fences) |
| `tool` | a key in the view's tools, in some workspaces | `id`, `label`, `icon`; `key` | to come (fences) |
| `menu` | a button in a menu: `top-bar` (by Rehearse, Export), `add` (Shift A), `context` (right-click), `search` (F3), `file`, `view-header` | `in`, `label`, `icon`, `run(ed)`; `tip`, `keys` | `top-bar`; every button in F3 too |
| `status` | something in the status line | `component` | yes |
| `viewport` | what it draws and lets you pick in the 3D view (handles, marks) | `draw(view)` or `component` | to come |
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
| `ed.scene` | the file's data: read it; change it only through `ed.change` |
| `ed.change(what, fn)` | an edit: `fn(scene)` changes it, one undo step, saved; `what` is how Undo says it |
| `ed.picked`, `ed.select(s)` | what's picked; pick something (`null`: nothing) |
| `ed.playhead` | the timeline's moment (seconds): read and set |
| `ed.status(text, ok)` | a word in the status line |
| `ed.view` | the 3D view, or `null` |
| `ed.open(file)` | open a file in a tab |

Components use catUIX for their controls (`<Fader>`, `<Seg>`… are there without importing), so a plugin looks like
the rest of the editor in both themes.

### How the editor finds them

Every `packages/*/editor/index.js` is found by itself (the editor's `plugins.js`), checked against the slots
(`editor/src/slots.js`, held by [test/slots.test.mjs](../test/slots.test.mjs)), and its entries go in their slots: its
panels and workspaces join the editor's own tables, the rest is read where each slot is drawn.

## What's a plugin now

| Plugin | Package | Engine part | Frontend |
|---|---|---|---|
| Fences | [packages/fences](../packages/fences) | `fences` | not yet: its tool, inspector part and outliner rows are still the editor's |

## To come

As features move out, the contract gets what they need, one at a time (the roadmap's phase 18):

1. ~~The slots and `@cat-engine/editor-api`~~ (done: workspace, panel, inspector, menu `top-bar` and F3, status).
2. **Fences' frontend** into `packages/fences/editor/`: its tool, its inspector part, its outliner rows (the `tool` and
   `outliner` slots shown then), and `scene/fences.js` goes.
3. **Which plugins a project uses**: `"plugins": […]` in its `engine.config.json`, a Settings → Plugins page with a
   switch each, a one-button plugin to show it; a scene that needs one that's off says so and keeps its data.
4. Then the editor's own features, one at a time (the Timeline, Look, Architecture, Lights, Character): the slots
   proved by moving them.

Later: a plugin's **upgrade steps**, its **keyable numbers**, its part of the **world API**, the services it adds to
(light blockers, picking); **publishing** (a scope first: `@cat-engine/…` is what the packages say now).
