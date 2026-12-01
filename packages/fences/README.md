# Fences

A plugin of the Cat engine: a scene's `fences`. Lines of railing, picket fence, hedge or garden wall, point by point,
on the ground (an island's hills too), on their floor, or at the heights their points say. A gate is a gap in one with
a leaf that opens like a door (`world.door(name)`; `auto`: by itself when someone comes by).

```json
"fences": [
  { "kind": "fence", "points": [[-4, 2], [4, 2], [4, -3]], "gates": [{ "at": 3, "name": "garden", "auto": true }] }
]
```

| | |
|---|---|
| `kind` | `railing` (the default), `fence`, `hedge`, `wall` |
| `points` | two or more: `[x, z]`, or `[x, z, y]` (that height) |
| `height`, `color`, `level` | how high (m), its colour, its floor |
| `gates` | `[{ at (m along it), width (1), name, open (0 … 1), auto, swing: "right", color }]` |

It imports nothing of the engine: the core hands it what it uses (see [docs/plugins.md](../../docs/plugins.md)).
