# Stairs

A plugin of the Cat engine: a scene's `stairs`, from one floor up to the next. It needs the **Walking network**.

- **Shapes**: `straight` (`length` long), `L` (a run, a landing, a run turning to its `side`, `length2` long), `U` (a
  run, a landing, a run coming back beside it, `gap` apart), `spiral` (round a pole, `angle` degrees).
- **How high**: their own `rise`, else up to the floor they say (`to`), else to the floor above. `steps`: their own,
  else about 18 cm each.
- **At the top**: a landing on to the floor up there when they end short of it (`landing: false`: none).
- **The floors over them** stay open (the `wells` hook): a stairwell through each floor they go up through.
- **Walking**: a line up their middle in the walking network, its foot and its top joined to the floors' paths
  (`walk: false`: none).
- **Railings**: `both`, `outside` or `none`; `railingColor`. Their `color`, or a `material` (`"@oak"`).

```json
"levels": [{ "id": "ground", "y": 0 }, { "id": "up", "y": 2.8 }],
"stairs": [{ "at": [4, 0], "to": "up", "shape": "L", "length": 2, "length2": 1.5, "side": "left" }]
```

## The plugin

- **Engine part** (`index.js`): its field (its items: placed, turned, snapped onto the floor's edge up there) and
  checks, its build, its `paths` (the walking line) and `wells` (the stairwells) hooks. It imports nothing: the
  engine's floors come from its api (`floors`, a global the engine sets), what it builds with from `build`'s api.
- **Frontend** (`editor/`): the stairs tool (one click: their foot), Shift A, their rows in the outliner, their part
  of the inspector (`StairsProps.vue`, with their screen: the plan and the side step by step, how comfortable they
  are, the top and the end to drag). Moving, turning, mirroring, deleting them: the editor, by their items.
- **Off** (or the Walking network off): stairs in a file stay there, not built; the floors are whole; no tool.
- **Tests** (`npm test` here): the plugin on its own, with a stand-in for the engine's floors. The contract it follows
  is the Cat engine's `docs/plugins.md`.
