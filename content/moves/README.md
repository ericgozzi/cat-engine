# 🕺 Animations

How the characters move: walk, run, cheer, dance, read, eat… **Every** move is a file here, and nothing else: there
are no moves written as code. Then anyone can do it: we on the islands (the "Doing" list of each step), the locals
("Doing" in the island builder), the house, the party. An act with no file plays `idle`.

```sh
npm run editor   # then 🕺 Moves at the top
```

They move the joints of the **skeleton** ([engine/content/skeletons/body.json](../skeletons/body.json), guide: its
[README](../skeletons/README.md)): body, waist, neck, head, shoulders, elbows, hands, legs, knees, feet.

## Key poses, in a loop, plus waves

An animation is a few **key poses** at moments of a loop. In between, each joint moves from one key to the next, and
after the last key it goes back to the first. A cheer is two keys: arms down and knees bent (0 s), arms up in a
little jump (0.45 s), in a loop of 0.9 s.

On top of the keys, **waves**: a joint swaying back and forth on its own (a sine), like the arms swinging when they
walk, the head looking round, the elbows jiggling while typing. A wave doesn't need keys at all: `idle` is only two
waves.

## Make one with the mouse

1. **＋ New** (top bar, Moves): a name and a badge (an emoji or an icon; or none). It gets its own file here (`<name>.json`) and a line in [index.js](index.js).
2. **Pause** (`Space`) and click a joint on the character: any bone (shoulder, elbow, hand, leg, knee, foot, head,
   neck, waist, the body). A key is made where the playhead is (◆ on the timeline).
3. **Drag a ring** to turn the joint: it shows only the ways that joint turns (a shoulder: forward, out, twist; a
   knee: just bend). The body moves up and down. Or use the **sliders** of the key, bone by bone: R / L = their right / left.
   Every joint's number is always shown, live (🦴 Joints in the panel, and next to each track under the timeline,
   yellow where a key sets it): they run as it plays and follow a ring while you drag it. Type an exact number: it
   goes into the picked key, or (none picked) a key of that joint where the playhead is.
4. Click the **timeline** somewhere else, bend again: a second key. **▶** plays it.
5. **Keys**: click a ◆ to pick it, drag it to move it in time, `←` `→` go from key to key. ⧉ **Copy to the playhead**,
   ⇋ **Mirror** (`M`: right ↔ left, a wave with the other hand), 🗑 (`Del`). **Then**: how it goes on to the next key
   (smoothly, steadily, or holds and then jumps). **Ctrl Z** undoes.
6. **〰️ Waves**: ＋ Wave, pick the joint, how far (degrees, R / L for a pair), every how many seconds, and where it starts (0 … 1).
7. **One round**: how long the loop lasts (the keys stretch with it). **¼ ×, ½ ×** play it slowly.
8. **From**: what it starts from (standing, a chair, a sofa, a bed). A key only sets the joints that are ticked, so an
   animation that only moves the arms works sitting at a table just as well as standing.
9. **Holds**: what's in their hands while they do it (a book…).
10. **🗑 Delete animation** (top of its panel): its file and its lines in [index.js](index.js) go; anyone who did it
    stands about instead. Ctrl Z can't bring it back (git can). `idle` and `walk` stay: everyone uses them.

## What a file looks like

Each animation is a `.json` file (`cheer.json`), saved by the editor as you go. You can edit it by hand too (JSON is
strict: names in `"quotes"`, no comma after the last item, no comments; a mistake shows in the editor):

```json
{
  "id": "walk",
  "badge": { "emoji": "🚶" },
  "label": "Walk",
  "pose": "stand",
  "loop": 0.898,
  "keys": [
    { "at": 0, "body.up": 0.025, "spine.lean": 2.9, "elbow.bend": [14.3, 14.3], "knee.bend": [2.9, 43] },
    { "at": 0.449, "body.up": 0.025, "knee.bend": [43, 2.9], "ease": "linear" }
  ],
  "waves": [
    { "joint": "shoulder.forward", "amp": [-25.8, 25.8], "period": 0.898 },
    { "joint": "head.turn", "amp": 10, "period": 6, "phase": 0.25 }
  ],
  "holds": ["book"]
}
```

- `pose`: what it starts from (`stand`, `chair`, `sofa`, `bed`: the skeleton's rest poses). `loop`: seconds for one round.
- `keys`: `at` = when, in seconds from the start of the loop; then any joints, `"bone.way": value`, in **degrees**
  (+ = raise or bend); pairs are `[their right, their left]`. `body.up` (and `body.forward`, `body.side`) are
  **metres**, from where the pose puts them (− = crouching), so a move works standing or sitting.
  `ease`: how this key goes on to the next: `smooth` (the default: slows to a stop at each key), `auto` (passes
  through the keys without stopping: a curve through the keys around), `linear` (steady), `hold` (stays, then jumps),
  `bezier` (as auto, shaped by handles).
  `curve`: one joint of the key, each side its own: `{ "shoulder.forward": { "left": "smooth", "right": "linear" } }`
  (arrives easing, leaves straight). `right`: how it leaves (else the key's `ease`); `left`: how it arrives (else as
  the key before leaves: so a key's `ease` alone works as it always did); `hold` is for leaving only. Each side is the
  curve's slope at the key: linear straight, smooth flat (a stop), auto through the keys around, bezier its handle:
  `"out": [seconds, value]` (leaving) and `"in"` (arriving), a pair's value `[their right, their left]`. (An older
  `"ease"` there is its `right`.) The editor's 〰 **Curves** view (under the Moves timeline) draws a joint's curve: drag
  its keys and handles, pick how it goes on from a key, or from all of them.
- `waves`: `joint`, `amp` (how far either way; a pair for an arm or a leg), `period` (seconds for one back-and-forth),
  `phase` (0 … 1: where it starts). Added on top of whatever the keys say.
- `holds`: things in their hands (`book`, `spoon`, `knife`).
- The joints (all listed, with their limits, in the skeleton):

| Joint | Ways (+ = …) |
|---|---|
| `body` | `up`, `forward`, `side` (metres), `lie` (90 = on the back, −90 = face down), `turn`, `tilt` (to their left) |
| `spine` (waist) | `lean` (forward), `twist`, `side` (to their left) |
| `neck` | `lean` (chin out), `side` |
| `head` | `nod` (looking down, − = up), `turn`, `tilt` (to their left) |
| `shoulder` | `forward` (90 = pointing ahead, 180 = straight up), `out` (to the side), `twist` (a bent forearm swings in) |
| `elbow` | `bend`, `twist` |
| `wrist` (hand) | `bend` (forward), `side` (out) |
| `hip` (leg) | `forward` (90 = like sitting), `out`, `twist` (toes in) |
| `knee` | `bend` |
| `ankle` (foot) | `bend` (toes up), `side` |

- A joint a key doesn't name follows the keys around it. One no key names stays as the pose has it: standing still,
  or sitting if they sit. Breathing, blinking, ears, tails, the propeller hat and the wings are added on top, as always.
- **The name is what they do**: `cheer` here = `act: "cheer"` in an island step, a local, a `stay(…)`. `walk` is also
  how everyone walks (played in step with their feet), `idle` how they stand about.
- **New one by hand**: copy a file, change `id`, `badge`, `label`, the keys, and add it to [index.js](index.js) (an
  import, named like `cheerMove`: `import cheerMove from "./cheer.json" with { type: "json" };`, and a line in
  `MOVE_LIST`).

## How it works

`poseFor(act, pose, t, seed)` in [engine/characters/character.js](../../characters/character.js) is what every
character calls each frame: `playMove` blends the act's keys and adds its waves on top of `basePose(pose)` (the
skeleton's rest pose). `applyPose` then turns each bone the ways the skeleton says. `seed` puts each character
somewhere else in the loop, so a crowd isn't in step. The editor saves through its dev server; the app just reads the
files.
