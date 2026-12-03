# Roads

A plugin of the Cat engine: a scene's `roads`, and which side cars keep to (`driveOn`). Walkways, paths, small roads
and streets along a line of points, its corners rounded, as wide as it says at each point; on the ground (an island's
hills too), on its floor, or at the heights its points say (a road climbs). Its lanes are walking lines in the scene's
walking network: who uses each (walk, run, cycle, drive), which way a car's lane goes, where people cross.

```json
"roads": [
  { "kind": "street", "points": [[0, 0], [0, 20]], "crossings": [10] },
  { "kind": "walkway", "points": [[0, 0.3], [5, 0], [10, 0]], "widths": [1, 1, 3.2] }
],
"driveOn": "left"
```

| | |
|---|---|
| `kind` | `walkway` (the default), `path`, `road` (a small road), `street` |
| `points` | two or more: `[x, z]`, or `[x, z, y]` (that height) |
| `width`, `widths`, `color`, `level` | how wide (m), or one width a point; its colour; its floor |
| `lanes` | `[{ at (-1 … 1 across it), use: ["walk", "run", "cycle", "drive"], way: "on" \| "back", kerb }]`; none: its kind's |
| `crossings` | where people cross it (m along it); none: one at each end of a street |

In a world file, `roads` (each with a `name`) and `driveOn` are roads between the scenes: a scene of their own,
`roads`, its lanes' loose ends joined to the walking points near them.

## The plugin

- **Engine part** (`index.js`): its fields and checks, its build, its part of the walking network (`paths`), its
  items (picked, moved, points dragged up and down, mirrored, copied to a floor, in world files). It imports nothing:
  the engine hands it what it uses (`THREE`, `kit.floorTexture`, `floorY`, `groundAt`, `own`).
- **Frontend** (`editor/`): the road tool and its hint, Shift A, its outliner rows, its inspector part (its plan, its
  lanes across, kind, width, height, lanes, crossings), its section of the World page. It imports `vue` and
  `@cat-engine/editor-api` only.
- **Tests** (`npm test` here): the plugin on its own, no engine. The contract it follows is the Cat engine's
  `docs/plugins.md`.
