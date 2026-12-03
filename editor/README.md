# 🎬 The scene editor

One place to build scenes (the house, the islands, any scene file): see it in 3D, pick things, move and turn them,
change their settings, place new ones from the asset library. Everything in a scene can be picked: what's placed from
the library, the scene's own parts (its scenery, made of shapes), its locals, the spots where people go and the
app's named places. And the assets of the library (**🧩 Assets** at the top): the things scenes place, made of shapes.
Everything is saved into the file as you go, with undo. Vite + Vue, only on your computer; the engine itself stays
plain modules.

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
| 📷 Cameras | a mode of 🎬 Scenes, next to 💡 Lights: only the scene's cameras, each with its arrow showing where it points (the shape in front narrows in perspective, a straight box in iso). Click one, drag it or the dot it looks at; on the right its type, zoom and lens; ＋ a new one from the view |
| 🌍 World | at the top: a world file (several scenes as one world, `scene/worldfile.js`). Scenes, island slots and 📷 camera views are picked like a spot: click one in the view or the list, drag its arrows, **R** turns it, **W** moves it, or type its numbers. Add, rename and remove slots and views (＋ Add this view takes what you're seeing, 👁 looks through one); link spots, lay roads; try a scene in a slot; 🚶 send someone on a walk to see the paths join. A scene's own cameras (made in 🎬 Scenes) go with it, listed there too. In code: `world.camera.goTo("street")`, `world.camera.goTo("gym:front")`. Saved as you go. What's inside a scene is still 🎬 Scenes |
| pick a scene | **📂** at the top (or **Ctrl O**): the browser, every scene, asset, material, character and animation as a card with its picture; by kind and group on the left (🕘 Recent first), find by typing, sort (A → Z, by group, most used), S / M / L cards, **Unused only**. Click a card: what it is and where it's used; double-click or **Enter**: open it. An asset: **＋ Place** in the open scene; a material: **🎨 Paint parts with it**. ＋ New makes one. (The pictures are drawn once and kept in the browser) |
| ⚙ Settings | at the top right: light or dark theme, the key hints in the status bar, snapping, the panels' sizes |
| look around | drag to turn, right-drag (or Shift-drag) to move, wheel to zoom, **F** frames it (or what's picked) |
| pick something | click it in the view, or in the list on the left (placed things, its own parts, locals, spots, places) |
| move / turn it | drag the arrows (the green one lifts it), **R** for the turning ring, **W** back, **S** to size a part; it snaps (🧲, below), **Shift** for free; or type its numbers on the right |
| change it | its settings on the right: a thing's colours, size, text (or swap it for another thing); a part's colour, finish, size; what a local does, their pose, their look (a number: another made-up look) |
| 🧲 snapping | the magnet at the top of the view (**Shift Tab**: on / off), and onto what: **by steps** (5 cm, 15°, ×0.1 from where it was), **the grid** (every 5 cm), **a surface** (what's under the mouse: a lamp set down on a table, its bottom on it), **a corner** (the nearest corner of what's under the mouse). While moving: **Ctrl** the other way, **Shift** free |
| a spot or a place | the red dot: drag it, **R** turns it. On a placed thing, its numbers are kept in that thing's own (so it still moves with it) |
| on a thing (parenting) | pick spots, places or walking points, **Shift**-click the placed thing last, **Ctrl P**: they're on it (they move and turn with it, staying where they are). Parts and groups, then a group last: in it. **Alt P**: off again (the scene's own; out of their group). Or their **On** on the right, or drag their row in the list onto the thing (onto the scene's row: off) |
| the list | what's on what as a tree: a placed thing's ▸ opens its spots, places, walking points; a group's parts under it. Each row: 👁 hide / show in the view (**H**, **Alt H**), 🔒 lock (a click in the view goes through it, a box leaves it out; still picked in the list). Neither is saved in the file |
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
| 💡 Lights | the mode at the top of the view: only the lights are picked (the sun, the sky, its own lights, the lamps of placed things), each drawn with three.js's helper (a spot's cone, where the sun shines, a picked bulb's reach); the paths and spots are hidden. **💡** / **🔦** in the tool column add one at the 3D cursor |
| ☀️ ━ 🌙 night | the slider next to the modes (lights mode, or while it's not day): the sun a moon, the sky dark, the lamps on (one the app switches itself, with no power in the file, as a lamp would be). Only in the view: the file keeps its own light; **✕** day again |
| a light on / off | the **💡** on its row (the outliner's 💡 Lights, or 🎬 Stage): off in the view, grey helper; **Ctrl**-click: only it on (again: all on); **💡 All on** at the top. Never saved |
| ▶ Play | **Space**: the locals walk and act, what moves on its own moves; stopped, back to the first pose (the scene stands still while you edit) |
| undo / redo | **Ctrl Z** / **Ctrl Y** (also in the top bar) |
| the scene's settings | click nothing (or the scene's name at the top of the list) |

### 🎬 A scene's timeline

**🎬 Timeline** under the view (instead of the library): an authored sequence on top of the living scene (the format:
`engine/docs/scene-format.md`, "The timeline"). **＋ A timeline for this scene**, then **＋ Track…**: someone (the cast,
a local), a named thing and what of it changes (where, how it's turned, its size, shown or not), the camera.

| | |
|---|---|
| the playhead | click the ruler or an empty lane: the view shows the scene at that moment (still); **▶** plays from there, **⏸** (or **Space**) stops it where it got to, **⏮** back to the start; its length, **Loop** |
| someone | double-click their lane: a clip there. A clip is going somewhere (a point: drag the red dot in the view; a spot, a place, a walking point; walking, running…) or doing something there (what, how long, the pose, the way they face, what they hold). Its block shows how long it takes, as it will play; drag it in time. With a track, they follow it instead of their own steps; the cast starts at **Starts at** |
| a thing | double-click its lane: a key there, with what it is in the view now (move it there first, or type the value; **⤓ What it is now**). Between keys it goes as the key before leaves (**Leaves**: ease, linear, in, out, hold, a bezier); a key wins over what moves on its own |
| several numbers | a thing (a camera, the look) with several tracks has one row, folded: a ◆ for each moment one of them is keyed (bigger: several at once). Drag it: all its keys at that moment go together; **Del** on it: they go; double-click its lane: a key of each number there. **›** unfolds it, a row per number |
| picking keys | click a key: it; **Shift**-click: in or out; drag a box on the lanes: the keys in it (**Shift**: added, **Ctrl**: taken out; a click without a drag: the playhead goes there; the ruler always moves the playhead). Drag a picked key: all of them; **Alt**-drag one at an end: they stretch from the other end. **Ctrl C**, then **Ctrl V**: at the playhead, on the same tracks. **Del**: they go. **Leaves** sets the ease of all of them |
| markers | double-click the ruler: a named moment there (a flag); drag it; click it: its name, its moment, and how a page uses it (`await world.timeline.reached("…")`). Keys, clips, the focus range and the playhead snap to markers |
| focus | the **Focus** key (⇥⇤): ▶ loops a part of the timeline while you work on it (on: the picked keys' span, else from the playhead). On the ruler: drag its band or its ends; **Shift**-drag the ruler: a new one. Kept for the file in this browser, not in the scene |
| Keys / Graph | **Graph**: the number tracks as curves, each in its colour (click one in the list: hidden or shown; **Each fitted**: each on its own scale); drag a key (Shift: only its value), the picked key's handles (that stretch becomes a bezier); click: the playhead; double-click: a key |
| the camera | double-click its lane: a key from the view's camera (or **📷 From the view** on a key); **🎥 Its camera**: ▶ through it |
| take out | **Del**: the picked clip, key or track; the track's panel: **🗑 The whole timeline** |

### ▶ Play

**▶ Play** (top, a scene): the scene alive, as an app has it (the easy API, `engine/api/`), to rehearse in. It's the
working copy that plays, what isn't saved yet too.

| | |
|---|---|
| 🎛 Try | someone (the cast, and whoever's come in), then: **🕺 Do** a move (they keep at it; **🧍** stops them), **🚶 Go** / **🏃** to a spot, **💬 Say**; the camera: **🎥 Shot** of them (close-up, portrait, full, wide; from the front, left, right, back), **🎯** follow them, **🏠** all of it, **📷** one of the scene's cameras; the time **🌅 ☀️ 🌇 🌙**. Each plays at once |
| ✍ Write it down | on: each button's line goes at the end of the script (**⏱** a second's pause too), so a rehearsal can be clicked together and then run again |
| 💡 Examples | made from this scene's names (its people, spots, moves, lamps, cameras): click one, it's in the script and runs |
| the script | `world` is the scene, `log(…)` prints below, `await` waits; the last line's value is shown, as in a console (`world.names()`: every name there is). **▶ Run** (**Ctrl Enter**) plays it from the start (**from the start** off: on from where the scene is now), **⏹** stops it, **↺** the scene from the start. A mistake says what's wrong (`No lamp called "lamp1". Did you mean "lamp"?`). `world` is in the browser's console too |
| 💾 rehearsals | **Keep…** (**Ctrl S**): the script as a file next to the scene, `<scene>.play/<name>.js` (`scenes/house.play/coming-home.js`; a starter pack's island: in your islands folder). Its button under **This scene's rehearsals** loads and runs it; **Save** after a change, **as…** under another name, **🗑** deletes it. They're plain code for `world`: what an app does with the same scene |
| 🎞 Timeline | a scene with a timeline: it plays as an exported page plays it (the cast following their tracks, its camera) |

### ⤓ Export

**⤓ Export** (top, a scene): a preview of it as it will be, played by the engine (`engine/scene/player.js`: no grid or
handles, the cast in it, its timeline playing), from the view's camera (or the timeline's: **🎥**), at a size
(1280×720, 1920×1080, square, portrait), from a moment (the playhead's).

| | |
|---|---|
| 📸 a picture | the scene at that moment, as a `.png` (drag the preview to look round first) |
| 🎬 a video | it plays from that moment for so long (the timeline's length), recorded as it goes: a `.webm` |
| 🌐 a web page | a folder that plays it, `exports/<its id>/` (not in git): the engine (not the editor, the workshops, the docs), the project's setup and content, the pictures it shows, the scene (`scene.json`), a page (`index.html`, `play.js`). Open it with any static server (`npx serve exports/pottery`), or put the folder online |

**Paths, Spots, Places** (top of the view) draw the walking network (navy), where people sit and stand (green
arrows) and the app's named places (yellow).

## 🧩 Assets

**🎬 Scenes / 🧩 Assets** at the top switches between them; the menu next to it picks one, **＋ New asset** makes one
(a name and a badge: its own `.json` file in the library, listed in its `index.js`). An asset is shown on its own,
with the 🐱 beside it to see how big it is (0, 0, 0 is where it stands; +z, the blue arrow, its front).

| | |
|---|---|
| its settings | click nothing: its name, badge, shelf (where the library shows it), **Worn** (a hat, an extra: 0, 0, 0 is where it's worn), **Stretch**, and its colour settings |
| a shape | the library below: pick one, click the floor or a part (it sits on what you click; with a group picked, it goes in it) |
| a part | like a scene's own: move, turn (**R**), size (**S**), its numbers, colour, finish, group; **⇋ Mirror** (**M**: the same on the other side, a left leg from a right one), **⤓ Floor** (stands on the floor), **⧉ Copy**, **Del** |
| ⚙ a colour setting | a part's **⚙ Setting** next to its colour: a name ("Fabric"); every part of that colour joins it, and each copy placed in a scene can have its own. A part's colour menu: its own, or a setting. In the asset's settings: the setting's name and colour, **✕** (its parts keep the colour) |
| groups | as in a scene (a wheel, a flame: what a motion turns) |
| 🎬 animations | its settings (click nothing): **Animations**: 🧊 Still, then its own (**＋ New animation**); click one to show and edit it: its name, 🔁 over and over or ▶ once (then: it stays like that, or back to still), its length, what **moves on its own** (spins, sways, bobs, pulses, glows…: what, how fast, how far), **⭐** what it plays where it's placed, ⧉ Copy, 🗑. Under the view, **🎬 Animation**: its timeline, like a scene's: **＋ Track** (a named part or group, and what changes), double-click a lane for a key (how it is now), drag keys in time, ▶. A placed thing's **Animation** (in a scene) picks another one, or still |
| 🔷 a mesh | a shape of its own, from the library's **Meshes**: 🏺 **Turned** (an outline spun round: a vase), 💗 **Cut-out** (an outline made thick: a heart, a leaf), 🧊 **Model** (a cube to model), 🫧 **Clay**. Or a box, a ball… → **🔨 Mesh** (the same shape, as points and faces). Copies (⧉, ⇋) are the same mesh: edit one, they all change; **⧉ Its own mesh** parts them |
| ✏️ its shape | **Tab** (or *✏️ Edit shape*) on a mesh part; **Tab** again (or *✓ Done*) stops. A turned or cut-out one: draw its outline in the panel over the view (drag a point, click the line for a new one, double-click: corner ↔ round, right-click: delete), its sides, thickness, round edge, smooth curve; **🔨 Bake** makes it points and faces. A model: **1** points, **2** edges or **3** faces, click to pick (**Shift**: more, **Ctrl**-drag: all in a box), drag the arrows (**W** move, **R** turn, **S** stretch); **E** extrude, **I** inset, **M** merge, **X** delete, **A** all, *Subdivide*, *Smooth all*, *Flip*; **⇋ Symmetry** (left = right), **👁 X-ray**. **4** sculpts: drag on it with a brush (⬆ pull, ⬇ push, 〰 smooth, ✋ grab), its size and strength (off it, the view turns; *Subdivide* first if it has few points). *Faceted*, *Both sides show*. Each step undoes; the parts that are it keep their stretch |
| 📤 share a mesh | a mesh part's **📤 Share**: a name, and it's a file of its own in `engine/content/assets/meshes/`: every asset's library has it (**Meshes**), and the parts here use it from there. A shared mesh changes everywhere: to change it here, **⧉ Its own mesh** |
| 📥 import a model | the asset's settings (click nothing): **📥 Import a model…**, a `.glb`, `.gltf` (one file) or `.obj` from Blender or anywhere: a part per colour, as tall as you say (under 20000 faces: Blender's *Decimate* makes fewer) |

What you change is the library's at once: a scene opened next shows the asset as it is now. Still the asset
workshop's (`npm run dev`, 🧩 Assets): seeing a worn asset on the cat, changing a shared mesh itself.

## 🙂 Characters

Someone with a name and a look, one `.json` file each in the project's characters folder (`engine.config.json`
content.characters: here `characters/`). **🙂 Characters** at the top; **＋ New character** makes one.

| | |
|---|---|
| their look | on the right: the animal, its fur (its colours, or any), the top and its colour, the trousers and theirs, a hat, an extra; **🎲** another outfit. Or click something in the **Wardrobe** below (a hat or an extra again: off) |
| shown | on the left: standing, waving, walking, dancing, reading, at a laptop, on the sofa, asleep… (only to look at them: nothing's saved) |
| the cast | The Cat and The Bunny (`engine.config.json` cast) are characters too: their files are the app's default looks (`js/engine-setup.js` loads them), and their book's colour |
| in a scene | a local's **Look**: a made-up one (a number), a character (`look: "@grandma"`: change the character, every scene they're in follows; **🙂 Edit** opens them), or their very own. Not the cast: they're us |

The wardrobe's things themselves (a hat, a top) are code (`engine/content/wardrobe/`, the character workshop shows
them); something to wear can also be an asset (🧩 Assets: **Worn**).

## 🕺 Moves

The animations: how they move when they do something (cheer, dance…), as key poses in a loop, one `.json` file each
in `engine/content/moves/` (its README.md has the format). **🕺 Moves** at the top; **＋ New animation** makes one.
Anyone can then do it: its id in a step's or a local's *Does*.

| | |
|---|---|
| the timeline | under the view: its keys (◆) and the playhead. Click it to go there (paused), click a ◆ to pick that key, drag a ◆ to move it in time; **Space** plays / pauses, **¼ × ½ ×** slower, **←** **→** from key to key |
| a joint | click it on them (an arm, a forearm, a leg, a shin, the head, the body, the hips): a key is made at the playhead if none is picked; drag a ring to bend it (only the ways it bends) |
| the picked key | on the right: when (s), **⧉ Copy** (to the playhead), **⇋ Mirror** (**M**: right ↔ left), **🗑** (**Del**); every joint with sliders (R / L = their right / left): ticked, this key sets it; not, it follows the keys around it. **K**: a key at the playhead |
| the animation | its name, badge, one round's length (the keys stretch with it), what it starts from (standing, a chair, a sofa, a bed: a key only sets the ticked joints, so arms-only works sitting too), who shows it |
| from code | the ones still written in code (`engine/characters/character.js`) are at the bottom: click one, give one round's length: it becomes a file of keys (as many as it takes to stay within a few degrees), which then wins over the code for everyone |

## What's next

The workshops are all in the editor now (they're still there: `npm run dev`); scenes have timelines, and export as
pictures, videos and web pages. Ideas from here: the old workshops retired, a worn asset shown on the cat, shared
meshes edited in place, an export's video rendered frame by frame (smooth whatever the computer), an MP4.

## Icons and badges

The editor's own buttons, menus and panels use [Lucide](https://lucide.dev)'s icons, never emoji: emoji are what
people put in their scenes (a badge, words in a speech bubble). In code:

- `<Icon name="trash" />`: one icon, by Lucide's name (any of them; catUIX's `icons.js` also has a few short names
  of its own, like `stairs` or `warning`).
- A label with an icon is written `":trash: Delete"`; `<Label :text="…" />` draws it, and `plainLabel()` leaves
  the icon out where only text can go (a `<select>`'s options, a tooltip). A status message can say
  `"then :hammer: Bake"` the same way.
- `<Badge :of="thing" kind="asset" />`: a scene's, an asset's… badge (`engine/core/badge.js`): its emoji, its icon,
  or its kind's icon. `BadgeField` changes one; the picker (`BadgePicker.vue`) has every emoji and every Lucide
  icon.

The workshops (`../workshops/`) write labels the same way: `common.js` draws any `:name:` in their pages as the
icon, from `../workshops/icons.js` (made by `node workshops/make-icons.mjs` when they name a new one).

## Inside

| File | What |
|---|---|
| `vite.config.js` | the dev server: aliases (`@engine`, `@setup`, three.js) and the workshops' API |
| `src/store.js` | the scene being edited, the selection, undo / redo, saving (only the settings that changed) |
| `src/actions.js` | what you can do to a scene (place, move, copy, delete, settings, groups, routes, places' points, the walking network, walls, rooms) |
| `src/viewport.js` | the 3D view (the engine's `loadScene`, the camera, picking, the gizmo, overlays). After an edit, `edit()` changes what's there when it can (the sun, the sky, the look, a camera, a light's numbers, a thing moved along the floor or turned: no new objects, a frame); anything else is built again with `show()`, taking the old scene's lights and walls' cuts (`reusePool`, the engine's `scene/reuse.js`): the GPU keys its shaders by those objects, so new ones cost a second or more for a house |
| `src/components/MovesView.vue`, `src/moves.js` | 🕺 an animation: someone playing it, the timeline, the joints' rings (the panel: `MoveProps.vue`) |
| `src/components/TimelinePanel.vue`, `src/viewapi.js` | 🎬 a scene's timeline: its tracks, clips and keys, the playhead (the panel: `TimelineProps.vue`; the engine: `../scene/timeline.js`) |
| `src/meshview.js` | ✏️ a mesh's shape in the view: its points and faces, picking them, the gizmo moving them (the tools themselves: `../workshops/meshedit.js`, the outline: `../workshops/outline.js`) |
| `src/components/` | the panels: `TopBar`, `Outliner` (the list), `Viewport`, `Properties` (with `PlanProps`: a wall, a room; `RouteProps`: a route; `NodeProps`: a walking point), `AssetBrowser` |
| `../packages/catuix/` | **catUIX**, the controls as a design system of their own: keys, faders, knobs, encoders, the rotary selector, switches, swatches, Nudge, the colour picker, Help, the command menu (`Palette`), icons and labels, the tokens and both themes (Graphite, Storybook). `main.js` installs it (`app.use(CatUIX, …)`) with the editor's hooks: a drag is one undo step (`scrub`), a "?" opens a help page, the colour picker suggests the scene's colours. Its stories: `npm run story:dev` in that folder (Histoire); its own README |
