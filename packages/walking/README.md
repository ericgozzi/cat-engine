# Walking network

A plugin of the Cat engine: a scene's `spots`, `places` and `paths`, and the ways along them.

- **Spots**: where someone stands, sits or does something (`{ at: [x, z], face, pose, act, node }`); people's routes
  name them.
- **Places**: where things go (a candle, a cup): a point, or several under one name.
- **Paths**: walking points (`nodes`) and the lines between them (`edges`), each line saying who goes along it
  (`use`: walk, run, cycle, drive; none: people) and one way if it says (`oneWay`).

A placed thing can carry its own (a chair's seat, a table's places): they move and turn with it. Other plugins add
their lines through their `paths` hook, handed over by the engine (a road's lanes, the stairs' lines); their loose
ends are joined to the nearest point within 1.2 m that someone who goes there can use too.

```json
"spots": { "sofa": { "at": [4, 0], "pose": "sit", "node": "b" } },
"paths": { "nodes": { "a": [0, 0], "b": [4, 0] }, "edges": [["a", "b"]] },
"places": { "cup": [1, 0.9, 2] }
```

## The plugin

- **Engine part** (`index.js`): its fields and checks, and the `walking` service the engine asks: `resolve` (the
  scene's spots, places and network), `walkGraph` (routes and the nearest point), `walkRoute` (from spot to spot),
  `stayGaps`, `splitStays`. Nothing drawn: the editor draws them over the view. It imports nothing: the engine hands
  it what it uses (`placer`, the others' `paths`).
- **Off**: no spots, places or routes; people stand where they are; plugins that need it (Roads) are off too.
- **Tests** (`npm test` here): the plugin on its own, no engine. The contract it follows is the Cat engine's
  `docs/plugins.md`.

## Its part in the editor (`editor/`)

The Paths workspace and its tools (• walking points click by click, :compass: a walk checked, :link: links, a new spot or
place), the network drawn over the 3D view with the handles of its points, spots and places, their inspectors, the
paths' map open big, its outliner section and its words in Shift A and the search (the engine's docs/plugins.md: the
slots it fills). It imports only vue, catuix, `@cat-engine/editor-api` and its own files.
