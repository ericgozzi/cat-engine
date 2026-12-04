# Setups

A plugin of the Cat engine: a scene in several versions. A **setup** is a named layer of changes over a scene, kept
in its file: Christmas (the tree, the lights, the sofa pushed aside), yoga (two mats rolled out, the two of you on
them), a dinner for six. A page switches setups on and off. In the editor you see one, and edit it: what you do then
goes into the setup, and the scene underneath stays as it was.

```json
"setups": {
  "xmas": {
    "label": "Christmas", "icon": "tree-pine",
    "add":    [{ "asset": "xmasTree", "x": 8.1, "z": 6.4, "size": 0.7 }, { "asset": "adventWreath", "at": "advent" }],
    "change": { "sofa": { "x": 9.2, "turn": 1.571 } },
    "hide":   ["plant"]
  },
  "yoga": {
    "label": "Yoga", "icon": "dumbbell",
    "add":    [{ "asset": "yogaMat", "x": 8.2, "z": 5.65 }],
    "people": [{ "who": "cat", "look": "@cat", "at": [8.2, 5.65], "turn": 0, "act": "yoga", "spot": "mat0" }]
  }
}
```

- **add**: things, as the layout has them (`asset`, `x`, `y`, `z`, `turn`, `size`, `p`), or **at a place** of the
  scene (`at`: its name; `point`: which of its points; `turn`: more than the place faces). One at a place goes where
  the place is, so a cake on the counter moves with the counter.
- **change**: a thing of the scene by its `name`: the settings that are different in this setup (`null`: taken out).
- **hide**: things of the scene, by their names.
- **people**: who's there in this setup, as the scene's `locals` have people (`look`, `at`, `turn`, `act`, `pose`),
  with `who` (the page's someone) and `spot` (where the page sends them).

Several can be on at once; where two change the same thing, the one that came on later wins.

## On a page

```js
const setups = scene.plugin("setups");   // (or world.plugin("setups"))
setups.on("xmas");                        // pops in (pop: false: at once)
setups.off("xmas");
setups.set(["xmas", "xmasLots"]);         // exactly these
setups.people();                          // [{ who, spot, at, act, … }] of the ones on: the page sends them there
```

What a setup adds is built the first time it's on. The scene's places and spots follow what's moved (`restate`). The
people are data for the page: it brings its own someone there (they're drawn in the editor, to see the setup).

## In the editor

- **The Setups panel** (the **Setups** key by Rehearse): each setup with its **eye** (see the scene with it; several
  at once) and its **Edit** key (pressed in while it's being edited). Under the one being edited: what it adds,
  changes and hides (a click picks it in the view, a key takes it back), its icon, and **people**: someone of the
  cast, doing a move, at a spot.
- **While one is being edited**, everything you do in the view is the setup's: a thing added (from the library, Shift
  A, Ctrl D) is added by it, one of the scene's moved, turned or recoloured is changed by it, one deleted is hidden by
  it. Walls, lights and the rest are the scene's as always.
- **Shown but none edited**: a new thing is the scene's, a setup's own thing stays its setup's, a setting a setup
  changes stays that setup's (the last on).
- The status line says which setups are shown, and the one being edited. Undo, redo and saving go by the file.
- How it works: the editor's **lens** (`ed.lens`, docs/plugins.md): the plugin shows the file another way
  (`applySetups`, each thing marked with where it comes from) and writes what's done to it back (`recordEdit`).

## The plugin

- **Engine part** (`index.js`): its field and checks, the whole scene's check (the places things go to are there),
  its build (the switch a page gets: `createSetups`), and the pure functions the editor uses. It imports nothing: what
  it builds comes from `build`'s api (`place`).
- **Frontend** (`editor/`): the panel, the word in the status line, the key by Rehearse and in F3.
- **Off**: the setups in a file stay there; the scene is shown and built as it is underneath.
- **Tests** (`npm test` here): the plugin on its own. The contract it follows is the Cat engine's `docs/plugins.md`.
