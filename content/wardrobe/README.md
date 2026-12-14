# The wardrobe: everything a character can be and wear

> **Hats and extras without code**: the 🧩 asset workshop (`npm run dev`) makes them out of shapes with the mouse and
> adds them here by itself. See [engine/content/assets/README.md](../assets/README.md), "Worn by the characters".

> **New to this?** Start with the [TUTORIAL](TUTORIAL.md): what `build` and `kit` are, a file explained line by line,
> and a new hat made step by step. This page is the reference.

One file per item, one folder per tab of the character editor:

| Folder | Tab | What the file builds |
|---|---|---|
| `animals/` | 🐾 Animal | the head (ears, nose, muzzle, horns…) and the tail, plus the fur colours on offer |
| `tops/` | 👕 Top | what makes the top special (collars, buttons, a cape…) on the shared torso |
| `trousers/` | 👖 Trousers | the lower legs, and anything on the hips (a skirt, a bib) |
| `hats/` | 🎩 Hat | the hat, sitting on top of the skull |
| `extras/` | ✨ Extras | glasses, ties, wings, a balloon… anywhere on the character |

Also here:
- `index.js` lists every item per tab, in the order the editor shows them.
- `kit.js` is the toolkit every item gets: shapes and colour helpers.

The body every character shares (torso, neck, arms, legs, shoes, the skeleton and its poses) is in
[`engine/characters/character.js`](../../characters/character.js). It calls each item's code at the right moment.

## Work on them live

```sh
npm run dev
```

This opens the **character workshop** in your browser. Edit a file here and save: the characters rebuild at
once. **Lineup** shows a whole tab side by side, and **All poses** shows your outfit in every pose at once. Try your change in different poses (sitting, walking, asleep) and on a
few animals: a hat has to fit a bunny's ears and an elephant's head. **Click any piece** to see which file made it,
with a link to that line in VS Code and the coordinates of the spot you clicked (in the numbers the code uses).

## What an item file looks like

```js
// 🧙 Wizard: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "wizard", emoji: "🧙", label: "Wizard", tall: true, fun: true,
  build({ g, L, y }, kit) {
    const { cyl, group, ball } = kit;              // the tools this item uses
    const c = "#4B3F9E", star = "#FFE07A";
    cyl(g, 0.24, 0.24, 0.012, c, 0, -0.07, 0, { seg: 32 });   // the brim
    cyl(g, 0.03, 0.15, 0.34, c, 0, -0.06, 0, { seg: 24 });    // the cone
    …
  },
};
```

- **`id`**: what's saved in each person's look. **Don't rename the id of an item people may be wearing.** If
  the id isn't found, they quietly get the default back. Change the `label` instead.
- **`emoji`, `label`**: what the editor shows.
- **`build(…, kit)`**: makes the shapes. The first argument is what it's attached to (see below). `kit` is the
  toolkit: take the tools you use with `const { … } = kit`.
- `L` is always the whole look: `L.fur`, `L.topColor`, `L.pantsColor`, `L.hat`, `L.acc`, `L.top`…
  That's how a bow tie avoids being the same red as a red top.
- Item files **don't import anything**. (`engine/looks.js` lists them, and it has to load before the 3D library does.)
  The one exception is borrowing from a sibling: `extras/sunnies.js` imports the frames from `extras/glasses.js`.

## Units and directions

Everything is in **metres**. **y is up**, **+z is the front** (where the face looks), **+x is the character's left**
(your right when you face them). The character is about 1.6 m tall with its big head.

Each kind of item gets its own group, so its 0, 0, 0 is somewhere handy:

| Kind | Arguments | 0, 0, 0 is… | Useful numbers |
|---|---|---|---|
| animal `head` | `{ head, fur, out }` | the neck joint | the skull is a ball of radius **0.17** centred at **(0, 0.15, 0)**, a bit flatter front to back (z × 0.9). Its front is at z ≈ 0.15, its top at y ≈ 0.32. The head group is scaled × 1.35 (big heads, like the drawings): work in these unscaled numbers. |
| animal `tail` | `{ t, fur, W }` | the back of the hips | the tail points back, towards −z |
| top `build` | `{ torso, body, L, trim }`, plus `sleeve({ shoulder, elbow, L })` | the hips (the torso's bottom) | the torso is a rounded box **0.36** wide, **0.22** deep, from y **−0.04** to **0.42**; its front is at z = 0.11 (use `torsoFront(x)` off-centre, since the sides are rounded). Shoulders at y 0.34. |
| trousers `leg` | `{ knee, L, paw, bare }` (called for each leg) | the knee | the foot is at y = **−SHIN** (−0.48) |
| trousers `hips` | `{ torso, body, L }` | the hips | the thighs hang from y 0 down to −0.34 |
| hat `build` | `{ g, L, y }` | the top of the skull | the skull's centre is 0.15 below (y = −0.15) |
| extra `build` | `{ c, L, eye }` | (you pick a part of `c`) | `c.head`, `c.torso`, `c.arms[0 or 1].hand`, `c.eyes`… `eye` = [x, y, z] of one eye on the head (the other is at −x) |

## The toolkit (`kit`)

Shapes (all return the mesh, so you can then `.rotation.x = …` or `.scale.set(…)`):

| Tool | What |
|---|---|
| `ball(parent, r, color, x, y, z, sx, sy, sz, o)` | a sphere **by its centre**, squashed by sx, sy, sz |
| `box(parent, w, h, d, color, x, y, z, { r })` | a rounded box; **y is its bottom** |
| `cyl(parent, rTop, rBottom, h, color, x, y, z, { seg })` | a cylinder or cone; **y is its bottom**; seg 4 = a pyramid, 3 = a triangle |
| `sphere(parent, r, color, x, y, z)` | a sphere by its **bottom** |
| `capsule(parent, r, len, color, x, y, z)` | a pill shape, by its centre (arms, bunny ears) |
| `rod(parent, [x,y,z], [x,y,z], r, color)` | a thin cylinder from one point to another (whiskers, straps, strings) |
| `chain(parent, [[x,y,z,r,color?], …], color)` | balls along a path, filled in so it reads as a tube (tails, trunks, horns) |
| `group(parent, x, y, z)` | an empty group to move or turn several shapes together |
| `onSkull(head, around, up, r, color, w, h, tilt)` | a flat patch lying on the skull (stripes, spots) |
| `torsoRing(torso, h, color, y)` | a band hugging the torso (stripes, waistbands) |
| `torsoFront(x)` | how far forward the torso's surface is at x |
| `strap(torso, x, yFront, yBack, color)` | a strap over the shoulder, from the front to the back |
| `necklace(torso, n, r, colors, { droop })` | beads round the neck |
| `snoutTip(head, eyeY)` | the tip of this animal's snout (for things on the nose) |
| `spring(group, { stiffness, drag, weight, tip })` | what's in the group **swings** and settles as they move (a tie, a scarf's end, a balloon): its 0, 0, 0 is where it hangs from, `tip` [x, y, z] its far end (none: the middle of what's in it). `stiffness` 0 floppy … 1 stiff, `drag` 0 swings long … 1 settles at once, `weight` −1 … 1 (− floats up: a balloon). Returns the group |
| `THREE` | three.js itself, for anything else (`new THREE.TorusGeometry(…)`…) |

Options: `{ shadow: false }` for small things that don't need a shadow. `{ m: someMaterial }` uses that material
instead of a colour.

Colours and materials:

| Tool | What |
|---|---|
| `mat(color, { roughness, metalness, emissive })` | a material. **Shared** between everything of that colour, so never change one after you get it. |
| `gold` | the gold material (medals, monocle…) |
| `shade(c, 0.8)` | a darker colour (0.8 = 80 %) |
| `mix(a, b, 0.3)` | colour a with 30 % of b |
| `lum(c)` | how light a colour is, 0 (black) … 1 (white) |
| `stripeColor(c)` | stripes that show on c |
| `INK`, `CREAM` | the drawings' black, and the cream of muzzles |
| `PI`, `SHIN`, `THIGH`, `TORSO` | numbers |

Only for some kinds:

| Kind | Tools |
|---|---|
| animal heads | `nose(y, z, r, color)`, `muzzle(y, z, r, color, [sx,sy,sz])`, `muzzleC` (the muzzle colour for this fur), `roundEars(x, y, r, color, inner)`, `sideEars(y, color, inner)`, `whiskers(y, z, color)` |
| tops | `onFront(x, y, r, color)` (something stuck on the chest), `buttons(n, color, y0, step)`, `collarPoints(color)` |
| hats | `dome(r, color, y)` (half a sphere: a beanie or cap crown) |

## Settings an item can have

| Kind | Setting | Meaning |
|---|---|---|
| all | `fun: true` | a costume: we and party guests can wear it, the strangers on the islands never do |
| hat, extra | `colors: ["#…", …]` | the colours an editor offers for it (the first: as it's made). `build` then gets the chosen one as `color` (in its first argument) and uses it where it likes: the Santa hat's red, the mittens, the sack. `"multi"` as the first: every colour at once (the fairy lights, the bauble necklace). A hat without `colors` in `look.hatColor` is tinted all over instead (a game night costume) |
| extra | `slot` | where it goes: `"eyes"`, `"nose"`, `"mouth"`, `"back"`, `"hand"` (held in their right paw), `"hands"`, `"scarf"` or `"tie"`. A look wears up to 4 extras at once (`look.acc`, then `look.accs`), but only one per slot: put on a second pair of glasses and the first comes off. Without a slot (a necklace, tinsel, fairy lights) it layers with anything |
| all | `set: "xmas"` | belongs to a collection that an editor can show as a tab of its own (🎄 Christmas: the Santa hat, the elf's things, fairy lights…). Still in its own tab too |
| animal | `furs: [...]` | the fur colours on offer (the first one is used when you switch to this animal) |
| animal | `skull: [x, y, z]` | stretch the round skull (the frog's is wide and flat) |
| animal | `shinyEyes: true` | glossy black eyes, for faces where plain ones would disappear |
| animal | `paws: "#…"` | paw and hand colour if it isn't the fur (the panda's are black) |
| animal head | `out.ears = [...]` | the ear groups, so they can twitch, flop or flap |
| animal head | `out.earMotion` | `"twitch"` (default), `"flop"`, `"flap"` or `"none"` |
| animal head | `out.eyes = [x, y, z]` | where the eyes go: [x, y, z] of one eye (the other is mirrored at −x) |
| animal head | `out.hatY` | how high hats sit (taller heads → higher) |
| animal tail | `W.speed`, `W.amp` | how fast and how far it wags |
| animal | `springs: { tail, ears }` | how its tail and ears swing (`{ stiffness, drag, weight }`, see `spring` above; `false`: they don't); what it leaves out is the skeleton's (`springs` in [../skeletons/body.json](../skeletons/body.json)) |
| top | `sleeves` | `"long"`, `"short"` or `"none"` |
| top | `collar: [r, thickness]` | the collar ring (the hoodie's is thicker) |
| top | `hem: false` | no band at the bottom |
| top | `hidesTrousers: true` | bare legs whatever the trousers (the dress) |
| trousers | `thin: true` | slimmer thighs |
| trousers | `bareThighs: true` | fur thighs (they're under a skirt) |
| hat | `tall: true` | sticks up: the round avatars zoom out a little |

Return values:
- A top's `build` and a trousers' `hips` can return a **skirt group**. It then folds over the lap when sitting.
- A hat can return something to **spin** (the propeller).
- An extra can return a list of groups that **flap** (the wings).

## Add a new item

1. **Copy** the file of a similar item in the same folder, for example `hats/beret.js` → `hats/sombrero.js`.
2. Change **`id`** (new and unique, lowercase, no spaces; usually the file name), `emoji` and `label`, and the
   shapes in `build`.
3. Add it to **`index.js`**: one `import` line, plus the name in that tab's list, where you want it to show in
   the editor.
4. Run `npm run dev` and look at it from all sides, in **Lineup**, sitting and walking, and on a few animals.
5. Before pushing, **bump `VERSION` in `sw.js`** so phones pick up the new files. The deploy check on GitHub fails
   if you forget.

New files are cached for offline use without any extra step: `sw.js` reads the list from `index.js`.

## Change an item

Open its file (or click it in the workshop), change the numbers, save, and look. For a piece you can't find,
click it in the workshop.

Removing an item: delete its file and its two lines in `index.js`. Anyone wearing it gets the default back.
