# 🏛 Architecture: building with the editor

The editor's **🏛 Architecture** mode is where a scene's buildings are drawn: walls, rooms, doors and windows, floors,
stairs, roofs, and what's around them (roads, fences, terraces, pools, garden beds). This guide says what there is and
how it fits together. Every field is in [scene-format.md](scene-format.md); the code is in `scene/` (the engine) and
`editor/src/` (the editor).

## Working in it

- **The 🏢 floor picker** (the view's header) says which floor you work on. What you draw goes on it; the floors above
  are hidden and the ones below are faint. Add a floor above or below, rename it, set its height, ⧉ copy it.
- **⬆ ⤵ ✂** (the header): the walls in the view, all up, each as it says, or all cut. Only the view: the file keeps each
  wall's own way of being shown.
- **🧲 Snapping** (the header's menu): in Architecture, the grid you draw on and the angle walls turn by. Corners snap to
  the ends of walls and the edges of rooms on the same floor.
- **📏 The tape measure**: two clicks; the measurement stays on the plan.
- **⇋ ⇅ Mirror** (the command list): the whole scene, left–right or front–back.
- **Click** anything to pick it; its settings are on the right; **Del** deletes it; the arrows move it; a picked line or
  outline has a dot on each point to move.

## Walls

- **🧱 Walls**, click by click. Each wall is one solid; where walls meet, their ends are worked out from each other:
  mitred at a corner, cut to the other's face where one ends against another's side, overlapping where three meet.
- **Inside or outside** (`kind`): how thick it is (12 or 20 cm, or its own `t`) and what Auto means below.
- **Height**: Auto (up to the floor above), up to a floor of your choice, or its own.
- **Show**: Auto (an outside wall lowers to its rim when it's in the way, an inside one is cut at 1.15 m), ⬆ Full,
  ⤵ Cutaway (lowers when it stands between the camera and what you look at), ✂ Cut. A lowered wall is cut by a plane
  sliding down it, a dark cap on the cut: nothing is squashed.
- **Each side** takes the room it looks into: its colour or material (the room's *Its walls*), its skirting.

## Doors, windows, arches

- **🚪 Doors**: single, double, sliding, garage (none: just a gap, for a door of your own); hinged at either end (⇄),
  opening to either side (⇅), how far open, **by itself** (it opens when someone's by it and shuts behind them).
  From code: `world.door("front").open()`, `.close()`, `.toggle()`; `world.doors()` lists them.
- **🪟 Windows**: plain, French (to the floor), round; a frame colour; shutters outside (they open like doors).
- **🌉 Arches**: open to the floor, a round top.

## Rooms

- **⬜ Two corners**, **⬠ corner by corner** (any shape), or **🪣 from the walls** (click inside walls that close an area
  off). A rectangle room has a handle on each edge to stretch it; a shaped one a dot on each corner. Edges snap to the
  other rooms'.
- **Its floor**: a colour or material, a pattern (planks, herringbone, small or big tiles, carpet).
- **Its walls**: a colour or material for the sides that look into it; **skirting**; a **ceiling** (seen with walls up).
- **🧱 Walls round it**: inside walls along its sides, where there are none.
- **⬛ A floor with no room**: a landing, a terrace on the level.

## Floors and stairs

- **Floors** (`levels`): each with its height; walls, rooms, stairs, roofs… say which floor they're on (none: the
  ground floor). A floor's walls reach the floor above unless it says otherwise.
- **🪜 Stairs**: straight, L or U (with a landing at the turn), or 🌀 spiral round a pole. They go up to the floor above
  (or one you pick, or their own height), every step the same. Railings come with them (both sides, the outside, none),
  and a walking line up their middle, joined to the floors at the foot and the top.

## Roofs

- **🏠 Two corners**, **⛺ corner by corner**, or **🏡 over the top floor** (it follows the outside walls).
- **Style**: hip, gable, shed (one slope, up the way it says), flat. Hip and gable go over right-angled outlines (an L,
  a T, a U…: made of the rectangles that cover it, at one pitch); any other shape is flat. **Pitch**, **overhang**.
- **On it**: roof windows, dormers, chimneys, each at the roof's height where it stands.

## Around the building

- **🛣 Roads**, point by point: a walkway, a path, a small road, a street; as wide as you say at each point (a walkway
  can widen into a road); up and down (a point's height). **Lanes**: who uses each (🚶 🏃 🚲 🚗) and which way; a street
  has sidewalks and **zebra crossings** at its ends (take them away, or place your own). Which side cars keep to: the
  scene's or the world's. Characters go by their way: `walkTo(target, { by: "cycle" })`.
- **🚧 Railings, fences, hedges, garden walls**, point by point; **gates** in them open like doors.
- **🏛 Columns**, **➖ beams**, **🪵 terraces** (raised, steps, a railing), **🏊 pools**, **🌷 garden beds**.
- **🌄 Hills**: on hilly ground the ground is made flat under what's built, easing back into the hills round it.

## The walking network

Walking points are 3D (`[x, z, y]`): they're drawn at their height and go on the floor you work on. A link between two
can go **one way** (→ ←). Stairs and roads make their own walking lines and join them to what's near.
