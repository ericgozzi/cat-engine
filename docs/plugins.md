# Plugins

The Cat engine is becoming a **small core** with **every feature a plugin**, each a package of its own (roadmap phase
18). This page is the contract between them. It grows as features move out of the core; what's here is what the core
already asks and gives.

## The rules

1. **The core never imports a plugin.** The engine's own plugins are named in one file, [plugins.js](../plugins.js),
   which `loadScene` and `validateScene` load, so pages, the editor and the tests all have them.
2. **A plugin imports nothing of the engine.** What it may use comes in the `api` its functions are handed. So a plugin
   can't reach into the core's insides, nor into another plugin's.
3. **Plugins don't know about each other.** Something two features share (a railing: the fences, the stairs, the
   terraces) is a building block of the core's (`kit.railingAlong`), not one plugin's.
4. **A field is one plugin's.** Two plugins can't both have `fences`.
5. **Scene files don't change.** A feature moved into a plugin reads the same file as before.

[test/plugins.test.mjs](../test/plugins.test.mjs) holds rules 1, 2 and 4.

## A plugin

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

## Registering

```js
import { definePlugin, registerPlugin } from "./core/plugins.js";
import mine from "./packages/mine/index.js";
registerPlugin(definePlugin(mine));
```

`definePlugin` checks its shape; `registerPlugin` refuses a second plugin with the same id, or a field another one has.
`pluginList()`, `pluginById(id)`, `fieldOwner(key)`, `usesPlugin(json, plugin)` read the registry.

## What's a plugin now

| Plugin | Package | Fields |
|---|---|---|
| Fences | [packages/fences](../packages/fences) | `fences` |

## To come

As features move out, the contract gets what they need, one at a time (the roadmap's phase 18):

- **The editor's side**: a plugin's panels, tools and outliner rows, and what of it changes in place after an edit.
- Its **upgrade steps** (a format change of its own), its **keyable numbers** (the timeline), its part of the **world
  API**, the services it adds to (light blockers, picking).
- **Which plugins a project uses**: its `engine.config.json`, and a scene loading the ones its file needs.
- **Publishing**: each plugin on npm (a scope first: `@cat-engine/…` is what the packages say now).
