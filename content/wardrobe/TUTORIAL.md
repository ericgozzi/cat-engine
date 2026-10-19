# Tutorial: how an item is built (build and kit, step by step)

This explains, slowly, what happens in a file like `hats/beanie.js`, then walks you through changing an
item and making a new one. Have the workshop open while you read: run `npm run dev`. Everything you
change shows up there as soon as you save.

When you just need to look something up, [README.md](README.md) has the reference tables.

---

## 1. The big picture

When the app needs a character (on the home screen, in the editor, in a round avatar, at a party), it calls
`buildCharacter()` in [`engine/characters/character.js`](../../characters/character.js). That function:

1. builds the body everyone shares: torso, neck, round head, arms, legs, shoes;
2. then **asks each item to add its own pieces**, in this order:

```
the top's     build()   → collars, buttons, a cape… on the torso
the animal's  head()    → ears, nose, muzzle… on the head
the top's     sleeve()  → (only the striped top: stripes round the arms)
the trousers' leg()     → the lower legs (called once per leg)
the trousers' hips()    → a skirt, a kilt, a bib… on the hips
the animal's  tail()    → the tail
the hat's     build()   → the hat, on top of the head
the extra's   build()   → glasses, wings, a balloon…
```

So **`build` is a function you write and the app calls.** You never call it yourself. It runs every time a
character wearing that item is drawn. Its only job is to **add 3D shapes** to the place it's given.

To do that it gets two things:

- **the place to build on** (plus the person's look), as its first argument;
- **`kit`**, a box of tools for making shapes and colours, as its second argument.

---

## 2. Reading `hats/beanie.js`, line by line

```js
// 🧶 Beanie: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "beanie", emoji: "🧶", label: "Beanie",
  build({ g, L, y }, kit) {
    const { THREE, PI, mat, ball, shade, dome } = kit;
    const c = L.topColor === "#F4F1E8" ? "#D2453A" : L.topColor;
    dome(0.178, c, -0.13);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.028, 8, 28), mat(shade(c, 0.85)));
    rim.rotation.x = PI / 2; rim.position.y = -0.11; rim.scale.y = 0.95;
    g.add(rim);
    ball(g, 0.04, "#F4F1E8", 0, 0.055, 0);
  },
};
```

### `export default { … }`

The file hands **one object** to the app. Everything between `{` and the final `}` is that object: some
information (`id`, `emoji`, `label`) and one function (`build`).

### `id: "beanie", emoji: "🧶", label: "Beanie",`

- `id` is the beanie's name in the data: a person's saved look says `hat: "beanie"`. Don't rename it once
  people wear it.
- `emoji` and `label` are what the editor shows on the button.

### `build({ g, L, y }, kit) {`

This is the function. It has two inputs.

**The first input is an object with three things in it.** Writing `{ g, L, y }` takes them out by name, so
you can use them directly:

- **`g`**: the **group** where the hat goes. A group is an invisible "holder": anything you put in it moves
  with it. The app has already placed `g` on top of this animal's skull, so **0, 0, 0 inside `g` is the top of
  the head**. Every hat is built around that point, and it fits a cat, a frog or an elephant.
- **`L`**: the person's whole **look**: `L.topColor`, `L.pantsColor`, `L.fur`, `L.animal`, `L.acc`…
  Use it to match or avoid colours.
- **`y`**: how high the hat group sits on this animal's head. You rarely need it (the bow hat uses it to move to the side).

**The second input, `kit`, is the toolbox.** Section 4 explains what's in it.

### `const { THREE, PI, mat, ball, shade, dome } = kit;`

This takes the tools this file uses **out of the box**, so you can write `ball(…)` instead of `kit.ball(…)`.

> If you use a tool that isn't on this line, the workshop shows **"ball is not defined"**. Add its name to
> the list and save again.

### `const c = L.topColor === "#F4F1E8" ? "#D2453A" : L.topColor;`

This picks the beanie's colour: "if the top is cream (`#F4F1E8`), use red (`#D2453A`), otherwise use the top's
colour". The `? :` means *if … then … otherwise*. So the beanie matches the top, unless the top is cream.

### `dome(0.178, c, -0.13);`

`dome` makes **half a ball**, rounded side up, like the crown of a beanie or a cap.

- `0.178`: its radius, 17.8 cm. The head's skull has a radius of 17 cm, so the dome is just a little bigger and covers it.
- `c`: its colour.
- `-0.13`: how high its centre is: 13 cm **below** the top of the head, so it comes down over the skull.

### The rim: three lines

```js
const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.028, 8, 28), mat(shade(c, 0.85)));
rim.rotation.x = PI / 2; rim.position.y = -0.11; rim.scale.y = 0.95;
g.add(rim);
```

This is the "long way" to make a shape, straight with three.js, for shapes the kit doesn't have (a ring here):

1. `new THREE.TorusGeometry(0.165, 0.028, 8, 28)`: a ring (a doughnut), 16.5 cm round with a 2.8 cm thick tube.
   The last two numbers are smoothness.
2. `mat(shade(c, 0.85))`: its material, the beanie's colour at 85 %, so a bit darker.
3. `new THREE.Mesh(shape, material)` puts the two together into a visible thing, called a **mesh**.
4. `rim.rotation.x = PI / 2`: a new ring stands upright, facing you like a wheel. This lays it flat round the head.
   (Rotations are in radians: `PI` is half a turn, so `PI / 2` is a quarter turn. See section 5.)
5. `rim.position.y = -0.11`: 11 cm below the top of the head.
6. `g.add(rim)`: **put it in the hat's group.** Shapes made with the kit's tools are added for you. With
   `new THREE.Mesh` you must add it yourself, or it won't appear.

### `ball(g, 0.04, "#F4F1E8", 0, 0.055, 0);`

The pompom: a ball in `g`, 4 cm round, cream, at x 0, y 0.055 (5.5 cm above the top of the head, sitting on the
dome), z 0.

**Try it now:** change `0.04` to `0.08` and save. The workshop shows a giant pompom straight away. Change it back
when you're done.

---

## 3. Where things go: coordinates

All numbers are **metres**: `0.01` is 1 cm, `0.1` is 10 cm.

```
        +y (up)
         │
         │
         │
         └──────── +x (the character's LEFT = your right when you face them)
        ╱
       ╱
     +z (forward, where the face looks)
```

Each kind of item has its own 0, 0, 0 (its *origin*):

```
 A hat (g):                         An animal's head (head):

      ·  ← 0,0,0 = top of the head        ·  ← y ≈ 0.32 (top of the skull)
    (   )                               (   )
   (  ●  ) ← skull centre: y = −0.15   (  ●  ) ← skull centre: (0, 0.15, 0), radius 0.17
    (   )                               (   )
      │                                   │  ← 0,0,0 = the neck joint
```

```
 A top (torso):                     The trousers' leg (knee):

   ┌───────┐ ← y 0.42 (shoulders 0.34)     ●  ← 0,0,0 = the knee
   │       │   0.36 wide, 0.22 deep        │
   │       │   front at z = 0.11           │
   └───────┘ ← y −0.04                    ▄█  ← the foot at y = −0.48 (−SHIN)
       ↑ 0,0,0 = the hips
```

**The easiest way to find a number:** click on the character in the workshop. The box that pops up tells you
*"You clicked at (x, y, z) = …"*, in the same numbers as that item's code. Click where you want something
to go, then type those numbers into a shape.

---

## 4. What's in the kit

The kit is just a set of ready-made functions. They all follow the same pattern:

```
shape( where-it-goes,  how-big…,  colour,  x, y, z,  extra options )
```

| You want… | Write | Notes |
|---|---|---|
| a ball | `ball(g, 0.05, "#FF0000", x, y, z)` | x, y, z = its **centre**. Add `, 1, 0.5, 1` to squash it (here half as tall). |
| a box | `box(g, w, h, d, "#…", x, y, z, { r: 0.01 })` | y = its **bottom**; `r` = how rounded the corners are |
| a cylinder | `cyl(g, rTop, rBottom, h, "#…", x, y, z)` | y = its **bottom**. `rTop = 0` makes a cone. `{ seg: 4 }` = a pyramid. |
| a stick between two points | `rod(g, [x1,y1,z1], [x2,y2,z2], thickness, "#…")` | whiskers, straps, strings |
| a tube along a path | `chain(g, [[x,y,z,r], [x,y,z,r], …], "#…")` | tails, horns, trunks |
| a pill | `capsule(g, r, length, "#…", x, y, z)` | arms, bunny ears |
| an invisible holder | `const h = group(g, x, y, z)` | to move or turn several shapes together |

**Bottom or centre?** `ball` and `capsule` are placed by their **centre**. `box`, `cyl` and `sphere` are placed
by their **bottom**. That's why a `cyl(…, 0, -0.08, 0)` 10 cm tall goes from y −0.08 up to +0.02.

Every tool **returns** the shape, so you can adjust it afterwards:

```js
const ear = cyl(g, 0, 0.05, 0.12, "#8A5A3C", 0.1, 0, 0);
ear.rotation.z = -0.3;     // tilt it outwards
ear.scale.z = 0.5;         // make it flat
```

Colours: write them as `"#RRGGBB"`, the same codes as in the colour pickers. Helpers:

- `shade(c, 0.8)` = the same colour, darker (80 %)
- `mix(c, "#FFFFFF", 0.3)` = `c` with 30 % white mixed in
- `lum(c)` = how light it is, 0 = black … 1 = white. Useful for "dark tops get a light stripe".

Small tools for one kind of item (they already know where they go):

- **hats:** `dome(radius, colour, y)`
- **tops:** `onFront(x, y, r, colour)`, `buttons(count, colour, firstY, step)`, `collarPoints(colour)`
- **animal heads:** `nose(y, z, r)`, `muzzle()`, `roundEars(x, y, r, colour, inner)`, `whiskers(y, z, colour)`…

The full list, with every argument, is in [README.md](README.md#the-toolkit-kit).

---

## 5. Turning things: rotations

`.rotation.x`, `.rotation.y` and `.rotation.z` turn a shape (or a whole group) around that axis, in **radians**:
`PI` is half a turn (180°), `PI / 2` a quarter (90°), and `0.3` is about 17°.

| Write | It turns… | Positive means |
|---|---|---|
| `thing.rotation.x = 0.3` | like nodding | the top tips **forward** |
| `thing.rotation.y = 0.3` | like shaking your head "no" | the front turns towards the character's **left** |
| `thing.rotation.z = 0.3` | like tilting your head to the shoulder | the top tips towards the character's **right** |

A whole hat can be tilted at once, because everything is in `g`:

```js
g.rotation.z = 0.15;   // the hat sits at a jaunty angle
```

---

## 6. The other kinds of item, in one example each

They all work the same way. Only the "place to build on" changes:

```js
// a top: build({ torso, body, L, trim }, kit). torso = the chest, trim = the cuffs' colour
build({ torso, body, L, trim }, kit) {
  const { onFront } = kit;
  onFront(0, 0.25, 0.03, "#FFE07A");      // a yellow badge on the chest
},

// trousers: leg({ knee, L, paw, bare }, kit), called for each leg. knee = 0,0,0 at the knee
leg({ knee, L, paw, bare }, kit) {
  const { cyl, SHIN } = kit;
  cyl(knee, 0.088, 0.095, SHIN - 0.08, L.pantsColor, 0, -SHIN + 0.08, 0);   // a straight trouser leg
},

// an extra: build({ c, L, eye }, kit). c = the whole character: c.head, c.torso, c.arms[0].hand…
build({ c, L, eye }, kit) {
  const { ball } = kit;
  const [ex, ey, ez] = eye;               // where the eyes are, on the head
  ball(c.head, 0.03, "#E5322B", 0, ey - 0.07, ez + 0.05);   // a red nose
},

// an animal: head({ head, fur, out }, kit). out = settings you can change (ears, eyes, hat height)
head({ head, fur, out }, kit) {
  const { nose, roundEars } = kit;
  nose(0.1, 0.17);                        // a black nose
  roundEars(0.12, 0.25, 0.06, fur);       // round ears in the fur colour
},
```

---

## 7. Your turn: make a sun hat

1. **Create the file** `engine/content/wardrobe/hats/sunhat.js` and paste:

   ```js
   // 👒 Sun hat: a hat. How to edit: engine/content/wardrobe/README.md
   export default {
     id: "sunhat", emoji: "👒", label: "Sun hat",
     build({ g, L, y }, kit) {
       const { cyl, ball } = kit;
       const straw = "#E8C77A";      // a straw yellow
       const ribbon = L.topColor;    // the ribbon matches the top

       // the brim: a wide, flat disc (radius 0.27, 1.2 cm thick), just above the eyebrows
       cyl(g, 0.27, 0.27, 0.012, straw, 0, -0.08, 0, { seg: 32 });
       // the crown: a short cylinder, a bit narrower at the top
       cyl(g, 0.12, 0.14, 0.1, straw, 0, -0.08, 0, { seg: 24 });
       // the ribbon: a thin band just outside the crown
       cyl(g, 0.142, 0.142, 0.03, ribbon, 0, -0.07, 0, { seg: 24 });
       // a flower on the side (the character's left)
       ball(g, 0.03, "#F08DB0", 0.13, -0.04, 0.06);
     },
   };
   ```

2. **Add it to [index.js](index.js).** Next to the other hats, add the import line:

   ```js
   import hat_sunhat from "./hats/sunhat.js";
   ```

   Then add `hat_sunhat` to the `HATS` list, where you want it to show in the editor (for example, after `hat_duck`).

3. **Look at it in the workshop.** Pick *Sun hat* in the Hat menu, or use **Lineup → Hats**.
   - Turn it around with the camera buttons.
   - Try **All poses** to see it while sitting, walking and asleep.
   - Switch the animal a few times: does it sit right on a bunny between the ears? On the elephant?

4. **Play with it:**
   - **A floppier hat:** make the brim's bottom radius bigger than its top (`cyl(g, 0.25, 0.3, …)`). The edge then droops.
   - **A tilted hat:** add `g.rotation.z = 0.12;` as the first line inside `build`.
   - **A different ribbon:** replace `L.topColor` with any colour, for example `"#D2453A"`.

5. **Publish it.** Bump `VERSION` in `sw.js` (for example `"v53"` → `"v54"`), then commit and push.

---

## 8. When something goes wrong

| You see | It means | Fix |
|---|---|---|
| red box: **"X is not defined"** | you used a tool, or a name, that this file doesn't have | add `X` to the `const { … } = kit;` line (or check the spelling) |
| red box: **"Unexpected token"** + a line number | a typo: a missing `,` `)` `}` or an extra one | look at that line and the one before |
| **"Identifier 'X' has already been declared"** | two things share a name (often a tool and your own `const`) | rename your own one |
| nothing appears | it's inside the head or body, or too small, or a `new THREE.Mesh` that wasn't `add`ed | click near where it should be; try a bright colour and a bigger size; check `g.add(…)` |
| it's in the wrong place | wrong origin or sign | click where you want it and copy the numbers the workshop shows |
| the editor doesn't show my new item | it isn't in `index.js` | add the import **and** the name in the list |

The characters on screen always stay at the **last version that worked**, so a mistake never breaks the workshop.
Fix it, save, and it updates.
