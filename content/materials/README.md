# 🎨 Materials

What things are made of: oak, walnut, linen, wool, gingham, brass, chrome, bathroom tiles, brick, terrazzo, glass,
grass… one file each. **Change oak, and everything made of oak changes**: every asset, every scene.

```sh
npm run editor      # then 🎨 Materials at the top
```

## Make one, change one

**＋ New material** (at the top): a name and a badge (an emoji or an icon; or none). It gets its own file here and a line in [index.js](index.js).
It's shown on a ball, a cube, a pot, a board and a wall, so you see how it lies on round, flat and upright things.

- **Colour**, and **Finish**: matte, shiny, metal, glass (see-through) or glow (lights up in the evening); velvet (a soft
  sheen: wool, fur), glazed (a clear coat: ceramic, car paint), clear glass (real: what's behind it bent), bubble (a
  soap film's colours), brushed (steel's long highlights) or toon (cartoon: a few flat bands). Each of those has a
  number of its own (Sheen, Coat, Bends and Thick, Shimmer, Brush, Bands). Then exactly:
  **Rough** (0 is a mirror, 1 is chalk), **Metal**, **Solid** (less: see-through), and for a glow, the colour it glows.
  *↺ Just the finish* takes your own numbers out again.
- **Pattern**: wood grain, planks, tiles, bricks, stripes, checks, dots, woven, speckled. **Size** is how many metres
  one repeat covers (a tile 15 cm, planks 80 cm for four boards). **Lines** is its second colour (the grout, the other
  squares, the dots); left alone it's a bit darker than the colour. **Way**: along x, or turned 90°.
- **Made of it** lists the assets and scenes that use it: click one to open it.

## Use one

- **In an asset** (🧩 Assets): pick a material in the library under the view (🎨 Materials), then click parts. Each
  part you click is made of it (Esc stops). Or click a part: **Material** on the right.
- **A tint**: a part made of a material takes the material's colour, unless you give it one of its own (*Tint*). One
  linen does every sofa: the sofa's colour setting *Fabric* tints its linen.
- **A setting**: the ⚙ next to a part's material makes it something each placed copy chooses (a sofa in linen, velvet
  or leather). In a scene, the placed thing's settings then have a material to pick.
- **In a scene**: a room's **Floor** (🧱 Walls mode, click the room; its colour tints it), **All walls** (click a
  wall), an island's **Ground**.

The pattern is laid on in metres, not stretched to the part: a big table and a little stool get the same grain, and
bricks line up from one piece of wall to the next.

## Nodes

The **Nodes** workspace (at the top, next to Material) puts the material's graph under its preview: boxes read left
to right into its **Output** (colour, roughness, metal, glow, solid, puff). **Use nodes** starts with *Its own* (the
material's colour, pattern and all) into the output's colour; then add boxes from the left (In: its own, a colour, a
number, time, where, facing, rim; Patterns: noise, stripes, checks, gradient; Maths: maths, mix, range) and drag a
box's right dot onto another's left dot. A way in that nothing is joined to has its value right on the box. **No nodes**
takes the graph out. Graphs are drawn with WebGPU; on a phone (WebGL) the material is drawn without its graph.

In the file: `"nodes": { "boxes": [{ "id", "kind", "at": [x, y], …values }], "links": [{ "from", "out", "to", "in" }] }`.

## In the files

A material, `oak.json`:

```json
{
  "id": "oak",
  "badge": { "emoji": "🪵" },
  "label": "Oak",
  "group": "wood",
  "color": "#C99A66",
  "pattern": { "kind": "grain", "size": 0.3 }
}
```

- `color`; `finish` (`"shiny"`, `"metal"`, `"glass"`, `"glow"`, `"velvet"`, `"glazed"`, `"clear"`, `"bubble"`,
  `"brushed"`, `"toon"`; none: matte); `rough`, `metal`, `opacity` (0 … 1), `emissive` (a glow's colour),
  `bright: [by day, at night]`; a finish's own: `sheen`, `coat` (0 … 1), `ior` (1 … 2.4), `thickness` (m), `shimmer`,
  `brush` (0 … 1), `steps` (2 … 6): the same names as a part's.
- `relief` (0 … 1): how deep its pattern is (its lines, grout, flecks lower and rougher).
- `image`: `{ "color": "content/textures/oak.jpg", "normal": "…", "rough": "…", "size": 1 }`: pictures of its own
  (the project's `content/textures/`; `size`: metres one covers). The colour tints the colour picture: white leaves it.
- `pattern`: `{ "kind", "size", "color2", "turn": 90 }`; `kind` is `grain`, `planks`, `tiles`, `bricks`, `stripes`,
  `checks`, `dots`, `weave` or `speckle`.
- `group`: its shelf (`wood`, `fabric`, `metal`, `stone`, `glass`, `nature`, `paint`).

Made of it:

- a part: `"material": "@oak"` (and maybe `"color": "#3D6FC4"`, a tint, or a colour setting's name). Its `finish`,
  `rough`… are the material's then.
- a setting: `"params": { "cover": { "label": "Cover", "type": "material", "default": "@linen" } }` and the parts
  `"material": "cover"`; placed: `"p": { "cover": "@leather" }`.
- a scene: a room `"material": "@woodFloor"` (its `floor` colour tints it), `"wallStyle": { "material": "@brick" }`, the
  ground `"material": "@grass"`.
- a scene's own: `"materials": { "moss": { … } }`, found before these (a scene file that carries its own, like its
  `assets`).

By hand: copy a file, change `id` (the same as the file's name), and add it to [index.js](index.js) (an import and a
line in `MATERIAL_LIST`). The engine: [engine/core/materials.js](../../core/materials.js) (the patterns are drawn there,
on a canvas); [engine/core/parts.js](../../core/parts.js) builds the parts with them.
