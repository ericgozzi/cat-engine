# 🦴 Skeletons

The bones a character is built on, and the ways each one can turn, as data. [body.json](body.json) is everyone's:
the Cat, the Bunny, every guest and local. The animations ([../moves/](../moves/README.md)) move its joints.

```
body (the hips: up / forward / side, lie, turn, tilt)
├── spine (waist: lean, twist, side)
│   ├── neck (lean, side)
│   │   └── head (nod, turn, tilt)
│   └── shoulder ×2 (forward, out, twist)
│       └── elbow (bend, twist)
│           └── wrist (hand: bend, side)
└── hip ×2 (leg: forward, out, twist)
    └── knee (bend)
        └── ankle (foot: bend, side)
```

## What a file looks like

```json
{
  "id": "body",
  "bones": [
    { "id": "shoulder", "label": "Shoulder", "pair": true, "ball": true, "parent": "spine", "at": [0.2, 0.34, 0], "order": "XZY", "axes": {
      "forward": { "turn": "x", "k": -1, "label": "Arm forward / up", "min": -180, "max": 180, "loop": true },
      "out": { "turn": "z", "mirror": true, "label": "Arm out to the side", "min": -40, "max": 170 }
    } }
  ],
  "rest": {
    "stand": { "label": "🧍 Standing", "pose": { "body.up": 0.82, "elbow.bend": [6.9, 6.9] } },
    "chair": { "label": "🪑 On a chair", "pose": { "body.up": 0.57, "hip.forward": [90, 90], "knee.bend": [84.3, 84.3] } }
  }
}
```

- A **bone**: `id`, `label`, `parent` (none = on the character itself), `at` = where it sits on its parent (metres;
  a `pair` is two bones, their right and their left, `at` given for the left one and mirrored), `order` = the order
  its turns are put together (three.js Euler order; the first letter is the outermost).
- Its **axes**, the ways it turns (or moves), each one a channel an animation can set as `"bone.axis"`:
  `turn` (or `move`): the x / y / z it sets; `k`: −1 if + should turn it the other way; `mirror`: their right turns
  the other way round (out, twist: so the same numbers look the same on both sides); `min`, `max`, `step`, `label`:
  the editor's slider; `add` (a move): an animation's value is from where the rest pose puts it; `loop: true` (a turn
  that goes all the way round, −180…180, like the arm forward): from one key to the next it takes the short way
  (179 → −179 is 2°, not 358° back round), and the editor shows a dial instead of a slider.
- A bone with **`ball: true`** (the shoulder) is a ball joint, blended as a rig does: where it points goes along the
  shortest arc from one key to the next, and its twist (round itself) on its own, the short way; each number on its
  own would bend the path (20–50° off for a cheer). The numbers in the files stay the same (at a key: exactly those).
  In the editor, picking it shows a yellow ball at the bone it carries: drag it, it points there.
- **springs** (phase 10): how the soft parts swing as the character moves, on top of the pose: `tail` and `ears`, each
  `{ stiffness, drag, weight }` (0 … 1: floppy … stiff; swings long … settles at once; − … + : floats up … hangs).
  An animal can change them (its `springs`), a wardrobe item can make its own (`kit.spring`: a tie, a scarf, a balloon).
- **rest**: the poses an animation starts from. `stand` is the start for everyone; the others only say what's different.
- In degrees, + = the friendly way (raise, bend, forward, to their left); a move in metres.

## Adding to it

- **A new way for a joint** (say a shoulder shrug): add an axis to the bone. The editor shows a ring and a slider for
  it straight away, every animation can use it, and the ones that don't stay as they were.
- **A new bone**: add it with its parent. What hangs on it (a mesh) still has to be put there in
  [engine/characters/character.js](../../characters/character.js) (`buildCharacter`: `bones.<id>`).
- **Another skeleton** (four legs, a robot arm…): a file of its own in this folder, in [index.js](index.js). The
  engine's pose code (`channelsOf`, `restPose` in [engine/characters/skeleton.js](../../characters/skeleton.js), and
  `playMove`) works on any skeleton; the body that `buildCharacter` makes is the one built on `body`.
