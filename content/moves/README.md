# 🕺 Animations

How the characters move when they do something: cheer, dance, read, eat… Each animation made in the **animation
workshop** is a file here, and then **anyone** can do it: we on the islands (the "Doing" list of each step), the
locals ("Doing" in the island builder), and the character workshop's poses.

```sh
npm run dev      # then 🕺 Moves at the top (or http://localhost:5173/engine/workshops/moves.html)
```

## Key poses, in a loop

An animation is a few **key poses** at moments of a loop. In between, each joint moves smoothly from one key to the
next, and after the last key it goes back to the first. A cheer is two keys: arms down and knees bent (0 s), arms up
in a little jump (0.45 s), in a loop of 0.9 s.

## Make one with the mouse

1. **＋ New animation**: a name and an emoji. It gets its own file here (`<name>.json`) and a line in [index.js](index.js).
2. **Pause** (`Space`) and click a joint on the character: an arm (shoulder or forearm), a leg (thigh or shin), the
   head, the body (lean) or the hips (up and down). A key is made where the playhead is (◆ on the timeline).
3. **Drag a ring** to bend the joint. It only turns the ways that joint can. Or use the **sliders** of the key:
   R / L = their right / left.
4. Click the **timeline** somewhere else, bend again: a second key. **▶** plays it.
5. **Keys**: click a ◆ to pick it, drag it to move it in time, `←` `→` go from key to key. ⧉ **Copy to the playhead**,
   ⇋ **Mirror** (`M`: right ↔ left, a wave with the other hand), 🗑 (`Del`). **Ctrl Z** undoes.
6. **Loop length**: how long one round lasts (the keys stretch with it). **¼ ×, ½ ×** play it slowly.
7. **Stand / Chair / Sofa / Bed**: what it starts from. A key only sets the joints that are ticked, so an animation
   that only moves the arms works sitting at a table just as well as standing.

**Make a code one editable**: most animations (dance, yoga, eat…) are still code in
[engine/characters/character.js](../../characters/character.js). Pick one and press **Make it editable here**: it's turned into
keys (as many as it takes to stay within a few degrees of the code) in a file with the same name, which then wins
over the code. Delete the file to go back to the code.

## What a file looks like

Each animation is a `.json` file (`cheer.json`), saved by the workshop as you go. You can edit it by hand too (JSON
is strict: names in `"quotes"`, no comma after the last item, no comments; a mistake shows in the workshop):

```json
{
  "id": "cheer",
  "emoji": "🙌",
  "label": "Cheer",
  "pose": "stand",
  "loop": 0.9,
  "keys": [
    { "at": 0, "arm": [25, 25], "elbow": [110, 110], "knee": [25, 25], "up": -0.05 },
    { "at": 0.45, "arm": [165, 165], "elbow": [10, 10], "knee": [0, 0], "up": 0.08, "nod": -20 }
  ]
}
```

- `pose`: what the workshop shows it on (in the app: wherever they are). `loop`: seconds for one round.

- `at`: when, in seconds from the start of the loop.
- The joints, in **degrees** (+ = raise or bend); pairs are `[their right, their left]`:

| Joint | What + does |
|---|---|
| `arm` | arm forward and up (90 = pointing ahead, 180 = straight up) |
| `armOut` | arm out to the side |
| `elbow` | elbow bent |
| `leg` | leg forward (90 = like sitting) |
| `legOut` | leg out to the side |
| `knee` | knee bent |
| `waist` | leaning forward |
| `nod` | looking down (− = up) |
| `turn` | head turned to their left (− = right) |
| `up` | the body higher (metres; − = crouching) |
| `lie` | lying down: 1 on the back, −1 face down |

- A joint a key doesn't name follows the keys around it. One no key names stays as it is: standing still, or sitting
  if they sit. Breathing, blinking, ears and tails are added on top, as always.
- **The name is what they do**: `cheer` here = `act: "cheer"` in an island step, a local, a `stay(…)`.
  A file called `dance` replaces the code dance for everyone.
- **New one by hand**: copy a file, change `id`, `emoji`, `label`, the keys, and add it to [index.js](index.js) (an
  import, named like `cheerMove`: `import cheerMove from "./cheer.json" with { type: "json" };`, and a line in
  `MOVE_LIST`).

## How it works

`poseFor(act, pose, t)` in [engine/characters/character.js](../../characters/character.js) is what every character calls each
frame. If engine/content/moves/ has that act, `playMove` blends its keys on top of `basePose(pose)` (standing, sitting, lying);
otherwise `codePose` runs the code. `CHANNELS` there lists the joints and how they map onto the skeleton. The
workshop saves through the dev server (`POST /__set`), so editing only works with `npm run dev`; the app just reads
the files.
