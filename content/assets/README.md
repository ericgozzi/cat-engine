# 🧩 The asset library

Every thing that's placed in the 3D world, one file each: trees, rocks, benches, the sofa, the bed, the kitchen, the
fridge, chairs, rugs, lamps, a flower crown… You make and change them with the mouse in the **asset workshop**. Then
you place them in the **house** (the house workshop's build mode, scenes/house.json) or on any island (the island
builder), or the characters **wear** them (they're in the wardrobe, with the hats or the extras,
everywhere a look is chosen, the app's own character editor too).

```sh
npm run dev      # then 🧩 Assets at the top (or http://localhost:5173/engine/workshops/assets.html)
```

## Make one with the mouse

1. **＋ New asset**: give it a name and a badge (an emoji or an icon; or none). It gets its own file here (`engine/content/assets/<name>.json`) and a line in
   [index.js](index.js).
2. **Add a shape**: pick one (box, plank, cylinder, stick, cone, hexagon, ball, dome, ring, wedge) and click the floor,
   or click a part that's already there: the new one sits on the face you clicked. Hold **Shift** to put down several.
3. **Click a part** to change it:
   - **↔ Move** (`W`): drag the arrows (green = up);
   - **⟳ Turn** (`R`): drag a ring; it can lean any way (the back of a chair, a lamp's arm);
   - **⤢ Size** (`S`): drag the handles to stretch it;
   - or type exact numbers in the panel: its size, where its middle is, and how much it's turned (in degrees);
   - **Round edges** (boxes), **Top** (cylinders: 0 makes a cone), **Sides** (6 = a hexagon), **Thickness** (rings);
   - **Material**: what it's made of (oak, linen, brass, tiles…: [🎨 the materials](../materials/README.md), shared by
     every asset and scene); or pick one in the library under the view and click parts. Its colour can be *the
     material's* or a **Tint** of its own;
   - or no material: **Colour** and **Finish**: matte, shiny, metal, glass (see-through) or glow (lights up in the evening).
4. **⧉ Copy** (`Ctrl D`), **⇋ Mirror copy** (`M`: the same part on the other side, for legs and arms),
   **⤓ On the floor** (drops it so it stands on the floor), **🗑 Delete** (`Del`). **Ctrl Z** undoes.
5. **Colours you can change where it's placed**: click a part, then *Colour setting → ＋ Make this a setting* and give
   it a name ("Fabric"). Every part of that colour joins it. Or **＋** next to *Colour settings* (click on nothing:
   the asset's own settings), then pick it in a part's *Colour*. *Material settings* work the same way (each placed
   copy picks what it's made of). In the island builder, each placed copy can then have
   its own fabric. Every asset also gets a **Size** setting there.

The 🐱 next to it shows how big it is (one grid square = 10 cm). The **blue** axis points to its **front**.

## Meshes: shapes of your own (the mesh editor)

The second row of the palette are **meshes**: a part whose shape you make yourself. Put one down, click it, press
**Tab** (or *✏️ Edit shape*): the mesh editor. **Tab** again (or *✓ Done*) goes back. **F** looks at it close up.

- 🏺 **Turned**: an outline spun round (a vase, a pot, a lampshade, a bottle). The outline is in a panel over the view:
  drag a point; click the line to add one; right-click a point to delete it; with *Smooth curve*, double-click a
  point to make it a corner. *Sides*: 24 is round, 6 a hexagonal pot.
- 💗 **Cut-out**: an outline seen from the front, made thick (a heart, a leaf, a star, a sign, a chair's back).
  *Thickness* and *Round edge*.
- 🧊 **Model**: a cube to model, made of points and faces:
  - **1** points, **2** edges, **3** faces. Click to select (**Shift**: more, **Ctrl**-drag: a box), then the arrows
    move, turn (**R**) and stretch (**S**) what's selected.
  - **E** extrude (pull the selected faces out, with new sides), **I** inset (a smaller face inside each one),
    **M** merge (points become one), **X** delete, *Subdivide* (cut faces in four), *Smooth all* (round it all off:
    a cube becomes a pebble), *Flip* (faces you only see from behind), **A** all / nothing.
  - **⇋ Symmetry** (on by default): what you do on one side happens on the other, mirrored (x = 0 is the middle).
  - **👁 X-ray**: see and select through it.
- 🫧 **Clay**: a round lump to **sculpt** (**4**): ⬆ pull, ⬇ push, 〰 smooth, ✋ grab, with a brush size and strength.
  Drag on it to sculpt; off it, the view turns. The brush moves points: *Subdivide* first if it has few.
- **🔨 Bake into points and faces** turns a turned or cut-out mesh into a model one, to sculpt or model further (its
  outline is gone afterwards; Ctrl Z brings it back). **🔨 Turn into a mesh** does that to a box, a ball… too.
- **📥 Import a model…**: a `.glb` (or a one-file `.gltf`) or `.obj` from Blender or anywhere: a part per colour,
  as tall as you say. Keep it under a few thousand faces (Blender's *Decimate* makes fewer); over 20000 it's refused.

Everything else works on a mesh part like on a box: move it, stretch it, colour settings, finish. **Copies are the same
mesh**: ⧉ Copy and ⇋ Mirror copy (mirrored: a left hand from a right one) change together when you edit one, like four
legs. *⧉ Its own mesh* makes a part's mesh its own. *Faceted* gives a low-poly look; *Both sides show* is for open
shapes (inside a vase, a leaf).

**📤 Share** puts a mesh in [meshes/](meshes/) (one file each): then it's in the palette for every asset, and editing
it changes it everywhere (each part keeps its size: the shape fills it).

In the file, a part `{ shape: "mesh", mesh: "vase1", … }` is the asset's `meshes.vase1`; `mesh: "@leaf"` is
`meshes/leaf.json`; `flip: true` is mirrored. A mesh is plain data in metres, stretched to fill its part's `size`:

```json
"meshes": {
  "vase1": { "kind": "lathe", "points": [[0, 0], [0.09, 0], [0.12, 0.08], [0.06, 0.26], [0.08, 0.3]], "sides": 24, "curve": true, "double": true },
  "heart1": { "kind": "extrude", "points": [[0, -0.12, 1], [0.12, 0.02], [0.03, 0.11], [0, 0.07, 1], …], "depth": 0.04, "bevel": 0.006, "curve": true },
  "model1": { "kind": "poly", "verts": [x, y, z,   x, y, z, …], "faces": [[0, 3, 2, 1], …] }
}
```

`points`: `[radius, height]` (lathe, from the bottom up) or `[x, y]` (extrude, all round); a third number `1` = a
corner. `faces`: the point numbers of each face, counter-clockwise seen from outside. `flat: true`: faceted.
[engine/core/mesh.js](../../core/mesh.js) makes them 3D; the editor's tools are [engine/workshops/meshedit.js](../../workshops/meshedit.js)
and [engine/workshops/outline.js](../../workshops/outline.js).

## Words and people: text and someone parts

- 🔤 **Text**: a board with words painted on it (the sign). *Text*, the board's *Colour*, the *Letters'* colour. It
  glows a little in the evening. Stretch it as you like: the letters keep their shape.
- 🙂 **Someone**: a local, standing (or sitting) where you put them: their *Look* (a number: try a few), what they're
  *Doing* (idle, dance, read… and the animations of [engine/content/moves/](../moves/README.md)), their *Pose* and maybe a *Shirt*
  colour. *Middle at* is where their feet are. They breathe and act on the islands and in the house (the workshop shows
  them still).

**⚙ next to the text, the look, what they do or the pose** makes it a setting: it can then be different for each one
you place (in the island builder, in the house), like a colour setting. The sign's text and the local's look are that.
The settings panel shows every kind: a colour, a text, a number, a choice, an on/off.

In the file: `{ "shape": "text", "size": [0.8, 0.28, 0.01], "at": [0, 1.04, 0], "text": "Café", "color": "#3D7DCA", "fg": "#FFFFFF" }`
and `{ "shape": "character", "at": [0, 0, 0], "look": 3, "act": "read", "pose": "chair" }`; a setting instead of a
value is `{ "param": "text" }` (a colour: just the setting's name, as always).

## Written as code

Every asset of the library is data now. One written as code (a `.js` file with a `build()` function, like the
wardrobe's items) still works, and shows in the workshop as it is.

An asset written as code shows in the workshop as it is, with **✏️ Make it editable here**: the workshop runs its code
once and writes what it made as parts (every box, cylinder and ball, with its size, place, turn, colour and finish;
any other shape as a mesh; its lights as light parts). It looks the same afterwards. What changes: its *number* settings (a bench's length, a
block's width…) become **Size** and **Wider / Taller / Deeper** where it's placed; its colours stay settings. If it
has things that aren't shapes (a picture, a character, a setting that's a choice), it says so and stays code. It
becomes `<name>.json` (and its `.js` goes); to get the code back: `git checkout engine/content/assets/<name>.js engine/content/assets/index.js`
and delete the `.json`.

## Animations: what moves

Every asset can be **still** (nothing moves), and it can have **animations**, as many as you like, each with a name:
the fan's blades turning (`moving`, over and over), a lid that flies off (`open`, once). In the editor: the asset's
settings (click on nothing) → **Animations**. 🧊 Still is always first; **＋ New animation**, then click one to show and
edit it:

- **Plays**: 🔁 over and over, or ▶ once. Once: **Then** it stays like that, or goes back to still.
- **The timeline** under the view (🎬 Animation): **＋ Track** picks a named part or group (give a part a **Name**
  first) and what changes: where it is (x, y, z), how it's turned, its size (× its own), shown or not. Double-click
  its lane: a key there, how the part is now (move it first); click a key to type its value; drag it in time. Between
  keys it goes smoothly. ▶ plays it.
- **Moves on its own**: round and round, with no keys: spins, sways, bobs, pulses, glows, fades (how fast; how far).
- **⭐**: what it plays where it's placed. A placed copy can play another (or be still): the placed thing's
  **Animation**. App code: `playAnimation(scene.find("fridge"), "open")`, or a prop's `play("open")`.

In the file:

```json
"default": "moving",
"animations": {
  "moving": { "motions": [{ "what": "blades", "spin": "y", "speed": 14 }, { "what": "swivel", "wave": "rotation.y", "base": -0.6, "by": 0.7, "speed": 0.5 }] },
  "open": { "length": 1.2, "loop": false, "end": "still", "tracks": [{ "target": "lid", "prop": "turnX", "keys": [[0, 0], [1.2, -110]] }] }
}
```

`loop` (default true), `end` (`"hold"`, the default, or `"still"`), `tracks` (the keys of a scene's timeline:
`x`, `y`, `z`, `turnX`, `turnY`, `turnZ`, `scale`, `show`; [seconds, value]), `motions` (a scene's motions,
[docs/scene-format.md](../../docs/scene-format.md): every part called that name moves, each a `step` later). The
engine: [engine/scene/animations.js](../../scene/animations.js). An older asset with just `motions` plays them as one
animation, `moving`.

The groups `decor`, `moments`, `reminders` and `party` are things the app shows now and then (the Christmas tree, the plates at
breakfast, the rent's golden key): it puts them at places of the house with `createProps()` (engine/scene/props.js),
which pops them in and out. Change how they look here; where they go is the house's places.

A picture part with `"billboard": true` always faces the camera, see-through where its .png is (the stop shelter's
round sign).

## Worn by the characters

Under the asset's name, choose where it's **worn**: on the head (then it's a hat), on the face, the chest, the back, in
the hand or at the waist (then it's an extra). The cat then wears it in the workshop while you make it, close up:

- **0, 0, 0 is where it's worn**: on top of the head, between the eyes, the middle of the chest, the back, the hand
  (their left), or the waist. +z is their front. A click on the cat puts a new shape on them, where you clicked.
- On the head, everything is 1.35 × bigger (the heads are big, like the drawings): what you see is what you get.
- **Colours from the look**: *Colour setting → 👕 Their top's colour* (or trousers, or fur): the part takes that
  colour from whoever wears it, like the wardrobe's own caps and scarves.
- In the hand, it moves with the arm: what they're doing can make it point anywhere.

In the file that's one line, `wear: "head"` (or `"face"`, `"chest"`, `"back"`, `"hand"`, `"waist"`). A worn asset
isn't in the island builder.

## What a file looks like

Everything you do is saved as you go, in the asset's `.json` file: plain data you can also edit by hand (save, and
the workshop updates; a mistake, like a missing comma, shows in the workshop with its line). The workshop writes it
the same way every time: a setting per line, a part per line.

```json
{
  "id": "armchair",
  "badge": { "emoji": "🛋️" },
  "label": "Armchair",
  "params": { "fabric": { "label": "Fabric", "type": "color", "default": "#C95C93" } },
  "parts": [
    { "shape": "box", "size": [0.8, 0.3, 0.7], "at": [0, 0.2, 0], "color": "fabric", "round": 0.04 },
    { "shape": "box", "size": [0.8, 0.45, 0.14], "at": [0, 0.55, -0.29], "rot": [-8, 0, 0], "color": "fabric", "round": 0.05 },
    { "shape": "cylinder", "size": [0.05, 0.05, 0.05], "at": [-0.34, 0.025, -0.28], "color": "#5A3E2B", "sides": 10 }
  ]
}
```

JSON is strict: names in `"quotes"`, no comma after the last item, no comments (this guide explains the file instead).

- **`0, 0, 0`** is where it stands (the middle of its footprint, on the floor). **+z is its front**, +y is up. Metres.
- Each **part**:
  - `shape`: `"box"`, `"cylinder"`, `"ball"`, `"dome"` (half a ball, flat side down), `"ring"` (lying flat),
    `"wedge"` (high at the back, sloping down to the front), `"light"` (a lamp's light: `color`, `power`, `reach`
    in metres; on the islands it comes on in the evening), `"mesh"`, `"text"` or `"character"` (above);
  - `size: [width, height, depth]`: the box it fills;
  - `at: [x, y, z]`: where its **middle** is (so a 0.3 high box standing on the floor is at y 0.15);
  - `rot: [x, y, z]`: turned, in degrees (optional; y turns it round, x tips it forwards or back, z sideways);
  - `color`: a colour (`"#5A3E2B"`) or the name of one of its `params`;
  - optional: `round` (box: how round the edges are, in metres), `top` (cylinder: its top as a part of its bottom,
    1 = straight, 0 = a cone), `sides` (cylinder: 24 = round, 6 = hexagon; ball: fewer = more blocky), `thick` (ring:
    0.1 thin … 1 a full disc), `finish` (`"shiny"`, `"metal"`, `"glass"`, `"glow"`);
  - `material`: what it's made of, `"@oak"` ([materials/](../materials/README.md): its finish and pattern; `color`, if
    the part has one, tints it), or the name of a setting of type `"material"`;
  - exactly, when the finish isn't enough (what *Make it editable* writes): `rough` and `metal` (0 … 1), `opacity`,
    `emissive` (the glow's colour), `bright: [by day, at night]` (how much it glows), `shadow: false`;
  - `name`: a name code can find it by (`g.getObjectByName("bulb")`).
- **`meshes`**: the asset's own meshes, by name (above, "Meshes").
- **`params`**: what you can change where it's placed: `{ "label", "type", "default" }`; type `"color"`, `"text"`,
  `"number"` (with `min`, `max`, `step`), `"select"` (with `options`) or `"bool"`. Parts use them by name (a colour) or
  as `{ "param": "name" }`. Type `"material"` (default `"@linen"`): each placed copy picks what it's made of; parts
  use it as `"material": "cover"`.
- **`stretch: true`**: where it's placed it can also be made wider, taller or deeper on its own (a block, a wall).
- **`group`**: where the palettes put it (`home`, `nature`, `furniture`, `build`…).
- In the house, a few things are found **by name** to light them at night or animate them (the TV `screen`, the
  lamps' `shade` and `light`, the fridge's notes): keep those part names. A part's **`tap`** (`"fridge"`, `"tv"`,
  `"lamp"`) is what tapping it opens in the app. See [scenes/README.md](../../../scenes/README.md), "Hooks".
- **`wear`** (optional): where a character wears it (above). `color: "topColor"`, `"pantsColor"` or `"fur"` then
  take the wearer's colours.
- A **new asset by hand**: copy a file, change `id` (letters and numbers, the same as the file's name), `badge`,
  `label`, and add it to [index.js](index.js): one line `import stool from "./stool.json" with { type: "json" };` and
  one in `LIBRARY`.

## A first one: a stool, step by step

1. **＋ New asset** → "Stool", 🪑.
2. Pick **Cylinder**, click the floor in the middle. In the panel, set its size to `0.36`, `0.05`, `0.36` and its
   middle's height (y) to `0.45`: the seat.
3. Pick **Stick**, click the floor under the seat's edge (front right). It's a leg. Press **R** and tilt it a little
   with the red ring so its foot points outwards.
4. **M** makes the left leg. Click the right one again, **Ctrl D** and drag the copy to the back; **M** again. Four legs.
5. Click the seat, *Colour setting → ＋ Make this a setting* → "Seat". Set a nice colour.
6. Go to the 🏝️ island workshop, tick **Build mode**: **Stool** is at the end of the palette. Put two down and give one
   another seat colour.

## How it works

[engine/core/parts.js](../../core/parts.js) turns `parts` into 3D (`buildParts(g, asset, settings)`; each shape is
made 1 × 1 × 1 and stretched to its `size`); the islands' `buildAsset` (engine/scene/kit.js) builds either kind, and
gives the shape ones Size (and Wider / Taller / Deeper); the wardrobe's ([engine/content/wardrobe/index.js](../wardrobe/index.js)) adds the worn ones to the hats and the extras
(`wearGroup` in parts.js puts them in the right place). *Make it editable* is
[engine/workshops/convert.js](../../workshops/convert.js). The workshop saves through the dev server (`POST /__set`, like the island builder and the house editor;
[engine/workshops/jsonfile.mjs](../../workshops/jsonfile.mjs) writes the `.json` files), so it only works with `npm run dev`; the app just
reads the files (`import … with { type: "json" }`: iPhones need iOS 17.2 or later).
