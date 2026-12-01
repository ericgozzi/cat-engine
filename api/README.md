# The easy API

Make a scene in the editor, then bring it to life with a few lines of code:

```js
import { open } from "./engine/api/index.js";

const world = await open("#stage", "scenes/house.json");

const cat = world.character("cat");
await cat.walkTo("sofa0");            // walks along the paths, sits down
cat.do("read");

world.lamp("floorLamp").set({ color: "#FF6FAE", power: 3 });
world.time("21:30");                  // the sun goes down
```

Try it live: `npm run editor`, open a scene and press **▶ Play** at the top: the scene alive, with buttons for what's in
it, examples made from its names and a script of your own to run (and keep, next to the scene). See
[the editor's README](../editor/README.md#-play).

New to it? **[The guide](../docs/api-guide.md)** goes through it all step by step, with recipes. This page is the short
reference.

## Four ideas

1. **Everything has a name, the one you gave it in the editor.** `world.thing("sofa")`, `world.lamp("pendant")`,
   spots (`"sofa0"`), places (`"frontStep"`), rooms (`"kitchen"`). Mistype one and the error says what you probably
   meant: `No lamp called "floorlamp". Did you mean "floorLamp"?`. `world.names()` lists them all.
2. **Every action is a promise.** `await` it to wait until it's done; leave out `await` to let it run while you go
   on. A story is just a list of lines:
   ```js
   await cat.walkTo("door");
   await cat.say("Bye!");
   await cat.hide();
   ```
3. **Changes take a moment, smoothly.** Lamps dim, things slide, the sun sets. `over: 2` makes it take 2 seconds,
   and `over: 0` makes it happen at once.
4. **A newer command wins.** Tell the cat to walk to the door while it's walking to the sofa, and it turns round. The
   older action's promise fails with an `Interrupted` error, so the story that was waiting for it stops at that line
   instead of carrying on with the wrong plan. An action nobody waits for stops quietly.

## Places to go

Wherever an action takes a place to go to (`walkTo`, `moveTo`, `face`, `focus`, `at`), it can be:

| | |
|---|---|
| a **spot** | `"sofa0"`: they sit, lie or stand as the spot says, facing its way, and do its move if it has one (`"dance0"`: they dance) |
| a **place** | `"frontStep"`: a named point of the scene |
| a **room** | `"kitchen"`: its middle |
| a **thing** | `"fridge"`: someone walking there stops on the path beside it |
| **someone** | `cat`, or `"cat"` |
| a **point** | `[x, z]` or `[x, z, y]`, in the scene file's metres |

## The world

| | |
|---|---|
| `await open(el, scene, { time, latitude, around, lighting })` | `el`: an element or `"#selector"`; `scene`: a scene file's URL, its JSON, or a starter scene's name (`"park"`). It's seen as the editor's view says (else all of it); `around: 40`: people can turn it 40° each way (a diorama made to be seen from the front) |
| `world.character(name, { at, label, animal, hat, … })` | someone: the first call brings them in (by the door unless `at` says where), later calls give the same one. A cast member (`"cat"`) has their own look, an animal's name (`"fox"`) gives that animal, any other name gets the look you pass |
| `world.lamp(name)` | a lamp of the scene |
| `world.addLamp(name, { at, high, color, power, reach })` | a light of your own where the scene has none: `world.addLamp("hallCeiling", { at: "hall" })` (`high`: how high, 2.3 m unless the place says) |
| `world.windows.set({ glow, over })` | the windows glow warm (0 … 1), as if the lights were on inside |
| `world.thing(name)` | a thing of the scene, or one of its parts: `"tv/screen"` |
| `world.add(asset, { at, name, turn, size, offset, phase, show, …settings })` | something from the asset library, popped in: `world.add("presents", { at: "coffeeTableTop" })`. `turn`: degrees more than the place faces; `size`: 1 as made; `offset`: `[x, y, z]` from the place, turned with it; `phase`: seconds ahead in its animations (so several aren't in step); `show: false`: not yet |
| `world.attach(object, { at, name, turn, show })` | your own three.js object in the world, as a thing: tapped, moved, shown and hidden like the others |
| `world.time("21:30" \| date \| "now", { over })` | the time of day: sun, moon and sky. `"now"` follows the clock |
| `world.night` | 0 by day … 1 at night |
| `world.clouds(amount, { over })` | 0 clear … 1 overcast: the sun dims (and the sky a little) |
| `world.wait(seconds)` | `await world.wait(2)` |
| `world.every((dt, t) => …)` | something every frame; returns `stop()` |
| `world.timeline` | the scene's timeline, played: it starts at 0 and plays as the file says. `play({ from, to, loop, bounce })` (seconds or a marker's name; once by default when `from` or `to` is given; `from` after `to`: backwards; `bounce`: there and back) → a promise, done when it gets to the end; `pause()`, `resume()`, `seek(at)`; `reached("door opens")` → a promise, when it gets there playing; `time`, `playing`, `markers`, `at(name)`. The timeline's things, the look's keys and the camera's filters follow it; people's clips walk on the world's clock from the start |
| `world.on("tap", ({ thing, character, room, point, handled }) => …)` | a tap anywhere; returns `off()`. A thing's or someone's own `on("tap")` hears it first; then `handled` is true |
| `world.names()` | `{ things, lamps, spots, places, rooms, characters, moves, assets, cameras }` |
| `world.pause(on)` / `world.dispose()` | stop and go on / take it all away |
| `world.three` | the three.js insides (`scene`, `camera`, `renderer`, `controls`…), for what the API doesn't do |

## Scenes in a scene

One world can hold several scenes, joined by their paths. The first one is the base: its names stay as they are, and
its metres are the world's. Every other scene is loaded at a point, and its names get its own name in front.

```js
world.load("gym", GYM, { at: [14, 2] });      // or [x, z, y], and { turn: 90 } in degrees
world.link("door", "gym:gate");               // an edge between two scenes
await cat.walkTo("gym:bench");                // the shortest way through the edges, across both
await world.unload("gym");                    // waits until nobody's there, or on the way there
```

| | |
|---|---|
| `load(name, scene, { at, turn })` | bring a scene in (its JSON). Loaded already: that one. Its spots, places, paths and things are `"name:spot"` |
| `link(a, b)` | join two points: a spot, a place or a point of the paths, in any scene. Each side can be a list (each one to each of the others). A spot needs a `node`. `{ road: true }` lays a road along it (or a colour; `{ width }`). → a function that takes the link away, with its road |
| `.enact([{ kind, look }])` | on what `load` gives back: these people play the scene's own routine (its `steps`), there, with what they carry. `[]`: nobody |
| `unload(name)` | take it away, with its paths and links, once nobody's on it. → `true` when it's gone. `load` it again meanwhile: it stays, and this gives `false` |

`world.paths()` gives the whole network, and `world.way(a, b)` the way between two points, or `null` if they don't join.

A **world file** says all this as data, so a workshop can edit it and an app can read it: see `scene/worldfile.js`, and
**🌍 World** in the editor, which shows it all together. Drag a scene or a slot by its arrows, link spots, try an
island in a slot, and send someone on a walk to check the paths really join. In your app:

```js
const problems = applyWorld(world, WORLD, { "scenes/stops.json": STOPS });   // { only: ["stops"] }: just those, for now
```

### Scripts and a world's story

A **script** is a piece of story, a file of its own: `scripts/greet.json` (boxes and arrows, made in the editor's
**🧩 Scripts**) or `scripts/greet.js` (code: `export default async function (world) { … }`, written by hand or by the
editor's ⤓ As code). A world file's **story** says which scripts play, one after the other (the editor's
**🌍 World → 🎬 Story**); a script that can end more than one way (its 🏁 end boxes) goes on by each.

```js
import { open, applyWorld, playStory, runScript, loadScript } from "cat-engine";
const story = playStory(world, WORLD);          // its 📜 boxes load the scripts from the site (loadScript)
const how = await story.done;                   // how it ended; story.stop() stops it (and the script playing)
await runScript(world, await loadScript("scripts/greet.json")).done;   // one script on its own
```

Stairs are paths: give the points a height, `[x, z, y]`, and draw the edges (see `paths` in docs/scene-format.md).
Which way someone goes only ever comes from the edges. A character remembers the point they're on, so floors over each
other don't get mixed up.

A loaded scene shows and moves as it does on its own. Its `steps` play when someone `enact`s them.

## Characters

| | |
|---|---|
| `walkTo(place, { do, run, speed })` | walk (or run) there along the scene's paths; `do: "read"`: that move once they're there (instead of the spot's) |
| `do(move, { for, times })` | any move: `"dance"`, `"wave"`, `"read"`, `"sleep"`, `"toast"` (with a glass)… Without `for`/`times` they keep at it and the promise is done at once; with them, they go back to idle afterwards and the promise waits |
| `say(text, { for })` | a speech bubble; the promise waits until it's gone |
| `label = "Anna"` | a name tag over their head (`null`: none) |
| `face(place)`, `turnTo(degrees)` | turn (the whole body) that way |
| `lookAt(target, { weight })` | keep looking at someone, a thing, `"camera"`, a spot or place, `[x, z, y]`: the head and the eyes follow it, as far as a head turns (not round to what's behind); `null`: ahead again. `weight` 0 … 1 |
| `reach(target, { hand, over })` | a hand goes to it and stays there (`hand: "left" \| "right"`; none: the nearer); they don't walk: `walkTo` first. Done when it's there |
| `hold(thing, { hand, over })` | reach for a thing, take it in the hand, and the arm goes back to what it was doing, carrying it. Done when it's in the hand |
| `letGo({ over })` | the hands go back to their move; what they held falls to the floor under it, upright |
| `holding`, `looking` | what they hold (its object), are they looking at something |
| `bone(which)` | one of their bones, to attach things to: `"hand"` (their right), `"left hand"`, `"head"`, `"back"`, `"hips"`, `"left foot"`, or a skeleton bone (`"elbow.left"`) |
| `ready` | a promise: at once for ours, a model once its file has loaded |
| `teleport(place, { do })` | be there at once |
| `wear({ hat: "cowboy" })` | new clothes, or a new animal; what you leave out stays |
| `stop()`, `show({ over })`, `hide({ over })`, `remove()` | `over: 0`: at once; `visible = true / false` too |
| `on("tap", fn)` | |
| `position`, `doing`, `look`, `visible` | where they are, what they're doing (`"walk"`, `"dance"`…), what they wear |

Without being told, their feet stand on what's under them (one on a step, the other on the floor: the hips go down for
the lower one), and their tails, ears, ties, scarves and balloons swing as they move (springs: the skeleton's, the
animal's and the wardrobe item's, `engine/content/skeletons/README.md`).

**A glTF character** (a model from Blender, Mixamo…): `world.character("robot", { model: "content/models/robot.glb",
height: 1.6 })`, or `register({ cast: { robot: { model, height } } })`. It walks, does moves, says things, looks at
things like anyone: a move plays its own animation of that name (`"walk"` → *Walk*, *Walking*…; `"dance"` → *Dance_Happy*),
and one of its animations by its own name too (`robot.do("Backflip")`). It wears what it came in (`wear` does nothing),
and doesn't reach or hold yet (no arm IK on models). The project's models are in `content/models/` (Export takes them).

## Lamps

| | |
|---|---|
| `on({ power, over })`, `off({ over })`, `toggle()` | `on()` brings it back as bright as it was |
| `set({ color, power, glow, over })` | the light and the shade (or bulb) together; `glow`: how brightly the shade shines when it's on (0.9; a bare bulb: 2) |
| `power`, `color`, `isOn` | |

`power` is the light's power, as the editor shows it. The parts of a lamp named `shade`, `bulb`, `glow` or `flame` glow
with it, in its colour.

## Things

| | |
|---|---|
| `moveTo(place, { over })` | slide there |
| `turnTo(degrees, { over })`, `scaleTo(size, { over })` | |
| `color(c, { part, over })` | paint it, or its parts of that name; other things made of the same material don't change |
| `show({ over })`, `hide({ over })` | pop in and out |
| `visible = true / false` | the same, when you just want it there or not (no change: nothing happens) |
| `play(animation)` | one of its animations (a door opening…), or `"still"` |
| `on("tap", fn)`, `remove()` | |
| `position`, `turn`, `visible` | |
| `attachTo(target, { bone, at })` | it goes where they go: someone's bone (`bone: "left hand"`, `"head"`…, see `bone()` above) or another thing; where it is now, or `at: [x, y, z]` from the bone. `detach()`: off again, where it is |
| `aimAt(target, { tilt, speed })` | keep turning to face someone, a thing, `"camera"`, a spot (`tilt: true`: up and down too); `null`: stop |
| `keepNear(target, { min, max, speed, face })` | follow someone or something over the floor: no farther than `max` (1.5 m), no nearer than `min` (0.8 m), at `speed` m/s, facing the way it goes; `null`: stop |

`world.targetOf(target)` is what these follow (someone's face, a thing's middle, the camera, a metre over a spot), and
`world.ground.at(x, y, z)` the floor's height under a point.

## The camera

| | |
|---|---|
| `world.camera.focus(place, { zoom, from, raise, over })` | look at a room, a thing, someone…; `from: 180`: from the other side (degrees round from the usual one); `raise: 0.2`: a fifth higher in the view (a card covers the bottom) |
| `world.camera.home()` | everything in view again |
| `world.camera.turn(degrees)`, `world.camera.zoom(z)` | |
| `world.camera.controls = false` | people can't turn or zoom it themselves |
| `world.camera.cut(name)`, `world.camera.moveTo(name \| { at, look, fov }, { over })` | seen through one of the scene's cameras (made in the editor), at once or gliding there. `home()` (or `focus` without a shot) goes back to the flat view |
| `world.camera.focus(someone, { shot, from, zoom, raise, over })` | a shot of them, in perspective: `shot`: `"closeup"`, `"portrait"`, `"full"`, `"wide"`; `from`: `"front"`, `"left"`, `"right"`, `"back"`, `"view"` or degrees round from their front |
| `world.camera.follow(someone, { shot, from, zoom, raise })` | goes along with them while they walk (the flat view, or a shot), until the camera's told something else; the promise: once they're in the view |
| `world.camera.stop()` | stays where it is |
| `world.camera.goTo(name, { over })` | to a camera view of the world file (`cameraSpots`, edited in the editor's 🌍 World): each says its `projection` (`"iso"`, or `"perspective"`: fixed), where it looks, `zoom`, and `turn` and `tilt`, or `at` and `fov`; a loaded scene's own cameras go with it, as `"gym:front"`; `world.camera.spots`: their names; `setSpots(list)`: your own; `here()`: where the flat view is now, as one |
| | Every move eases in and out, and a move that takes over from another goes on at the speed that one had, so telling the camera something new mid-move doesn't jerk it |
| `world.camera.view`, `world.camera.inShot` | the camera to draw through now (the flat one, or a shot's). In a shot, what stands between the camera and who it looks at (a cooker hood, wall cabinets) is out of the picture while it lasts, as the walls fold down; never anyone |
| `world.snapshot(someone, { shot, from, size, alone, background, as })` | a picture of them from a camera of its own (the view doesn't move): a promise of a PNG data URL. `alone`: nothing else in it; `as: "blob"`, `"canvas"` |

## Without a screen

`createWorld(sceneJson)` is the same world with nothing drawn. Call `world.tick(dt)` yourself to move it on. The tests
(`engine/test/api.test.mjs`) run it in Node this way.

`createWorld(json, { lighting: { sun: { power: 2.6 }, sky: { power: 1.5 } } })`: a sun and sky of your own instead of
the scene's (what the editor shows).

An app with its own camera: `createWorld(json, { camera, controls })` (an OrbitControls), and `world.camera` moves it.
It draws through `world.camera.view` (the shots have a camera of their own), and gives `{ renderer }` for
`world.snapshot`.

An app that already builds and draws the scene itself can bring it to life all the same:
`createWorld(json, { loaded })`, with what `loadScene(json, { lights: "on" })` gave it. The world then lives in that
scene as it is (where it stands, on the app's stage); the app calls `world.tick(dt)` every frame and goes on ticking
and disposing the scene. The flat in this app does that (`js/apartment/scene.js`: its lamps, the time of day and taps; `residents.js`: the Cat and the
Bunny; `moments.js`, `reminders.js`, `decor.js`, `people.js`, `party3d.js`: what pops in and out, and the guests; `plant.js`, `fish.js`: attached).
