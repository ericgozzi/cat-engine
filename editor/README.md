# 🎬 The scene editor

One place to build scenes (the house, the islands, any scene file): see it in 3D, pick things, move and turn them,
change their settings, place new ones from the asset library. Everything in a scene can be picked: what's placed from
the library, the scene's own parts (its scenery, made of shapes), its locals, the spots where people go and the
app's named places. Everything is saved into the scene's file as you go,
with undo. Vite + Vue, only on your computer; the engine itself stays plain modules.

```sh
npm run editor:install   # the first time (Vite, Vue, three.js, in engine/editor/node_modules)
npm run editor           # opens it in your browser (EDITOR_NO_OPEN=1 not to; npm run editor -- --port 5190)
```

It reads `engine.config.json` like the workshops: where the scenes are (`scenes`), the project's setup module (its
own content, its cast), and saves through the same API (`../workshops/api.mjs`). A file saved elsewhere (by hand, or
in an old workshop) shows at once; a mistake in it shows at the bottom of the view.

## Using it

| | |
|---|---|
| pick a scene | the menu at the top |
| look around | drag to turn, right-drag (or Shift-drag) to move, wheel to zoom, **F** frames it (or what's picked) |
| pick something | click it in the view, or in the list on the left (placed things, its own parts, locals, spots, places) |
| move / turn it | drag the arrows (the green one lifts it), **R** for the turning ring, **W** back, **S** to size a part; snaps to 5 cm and 15°, **Shift** for free; or type its numbers on the right |
| change it | its settings on the right: a thing's colours, size, text (or swap it for another thing); a part's colour, finish, size; what a local does, their pose, their look (a number: another made-up look) |
| a spot or a place | the red dot: drag it, **R** turns it. On a placed thing, its numbers are kept in that thing's own (so it still moves with it) |
| place a new one | pick it in the library at the bottom (or **A local**), click where it goes (**Esc** stops) |
| 🧩 Shapes | the library's first shelf: a box, a plank, a cylinder, a ball, a light, a text board… becomes one of the scene's own parts, standing where you click |
| ▣ a group | parts in a group move together (a wheel, a flame; what a motion turns). In the list under **Its own parts**: click a group to move, turn (**R**) or size (**S**) all of it; its name (renaming tells its parts and its motions), the group it's in, **Ungroup** (its parts stay where they are), **Del** (it and what's in it) |
| into a group | a part's **Group**: pick one (it stays where it is), **⊞ New** (a group where it is, with it in it), **⤴** picks its group. With a group picked, a shape from the library (or **＋ A shape in it**) goes in it. **＋ Group**: an empty one |
| copy / delete | **Ctrl D** / **Del** (a thing that carries spots or places can't go: people and the app use them; nor something a motion moves) |
| 🧱 Walls | the plan, at the top of the view: every wall stands; click a wall or a room's floor (through the furniture) |
| a wall | its kind (outside: full height, folds down facing you; inside: cut low), its ends (drag the green a / red b dot: the walls meeting it there move too), its length, **⇄ flip** (which side is outside), its doors and windows (**＋ Door**, **＋ Window**, then their numbers: metres along the wall from a; the picked one glows yellow) |
| a room | its id (the app finds it by it: renaming tells the things in it too), name, floor colour, tiles; move it with the arrows, size it with its numbers |
| ＋ Wall / ＋ Room | draw: a wall click by click (it goes on from where the last one ended; **Esc** ends it), a room corner to corner; snaps to 5 cm and to the walls' ends |
| 🚶 Routes | in the list: what the cast do in a scene they're shown in (**steps**: the first one; **steps2**: the second, else the first's from halfway; **solo**: one there alone), and each local's. Pick one: its steps show in the view, joined in order (a walk: a dot, a stay: a ring, an arrow the way they face) and as a list on the right |
| a step | click it (in the view or the list), drag it with the arrows, **R** turns the way they face; on the right: going there (walk, run, swim, bike, climb) or staying (seconds, what they do, pose, what they hold only then), ↑ ↓ to reorder, **＋ Go** / **＋ Stay** after it, **Del** takes it out. A local: **＋ A route** gives them one. ▶ Play walks them all, the cast included |
| 📍 a place of several points | candles, lights along a rail, balloons: its points are listed on the right by who has them (the same name on several things adds up); click one (or a yellow one in the view, **Places** on), drag it; **＋** another like it after it, **✕** / **Del** takes it out. On a thing, its numbers stay the thing's own |
| • walking points | the walking network (**Paths** on): people walk along the links, and a spot says which point they come from. Click a point (navy, in the view or the list), drag it; on the right its name (renaming tells its links and spots), its links (**✕** unlinks, **🔗 Link: click one** then click another point, or pick it), **＋ • From here** (click where a new one goes, linked to it). **＋ Walking point** in the list: a new one on its own. A point spots come from can't go |
| ⚠ Problems | the scene's settings (click nothing) list what doesn't add up (a door past its wall's end, a spot whose walking point is gone…) as you edit |
| ▶ Play | **Space**: the locals walk and act, what moves on its own moves; stopped, back to the first pose (the scene stands still while you edit) |
| undo / redo | **Ctrl Z** / **Ctrl Y** (also in the top bar) |
| the scene's settings | click nothing (or the scene's name at the top of the list) |

**Paths, Spots, Places** (top of the view) draw the walking network (navy), where people sit and stand (green
arrows) and the app's named places (yellow).

## What's next

The editor grows into all the workshops (until then they're still there: `npm run dev`): the assets' shapes,
characters and animation as modes, then a timeline.

## Inside

| File | What |
|---|---|
| `vite.config.js` | the dev server: aliases (`@engine`, `@setup`, three.js) and the workshops' API |
| `src/store.js` | the scene being edited, the selection, undo / redo, saving (only the settings that changed) |
| `src/actions.js` | what you can do to a scene (place, move, copy, delete, settings, groups, routes, places' points, the walking network, walls, rooms) |
| `src/viewport.js` | the 3D view (the engine's `loadScene`, the camera, picking, the gizmo, overlays) |
| `src/components/` | the panels: `TopBar`, `Outliner` (the list), `Viewport`, `Properties` (with `PlanProps`: a wall, a room; `RouteProps`: a route; `NodeProps`: a walking point), `AssetBrowser` |
