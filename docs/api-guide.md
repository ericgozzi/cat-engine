# Bringing a scene to life: a friendly guide to the easy API

You've made a scene in the editor: rooms, a sofa, some lamps, a spot or two. This guide shows how to make things
*happen* in it with a few lines of JavaScript: the cat walks over and sits down, the lights dim, the sun sets, a present
pops onto the table when someone taps it.

No three.js knowledge needed. If you know `await`, you know enough.

> **In a hurry?** Run `npm run editor`, open a scene and press **▶ Play** at the top. It's the scene alive, with
> buttons for what's in it and a row of examples. Change the code, press **Run** (or Ctrl+Enter), and watch.
> Everything in this guide works there: paste any snippet in and run it.
>
> **Looking something up?** [`engine/api/README.md`](../api/README.md) is the short reference, with every method in a
> table. This guide is the long, gentle version.

---

## 1. Your first page

In a new, empty folder:

```sh
npm init -y
npm install github:ericgozzi/cat-engine
npx cat-engine new
npm run dev
```

Your browser opens a little park, and a fox walks over and says hello. `new` made three things for you:

- **`index.html`**: your page. This is where you write.
- **`scenes/first.json`**: your scene, a copy of the starter park. Change it with `npm run editor`.
- **scripts** in `package.json`: `dev`, `editor` and `build`.

Here's the page. This is all of it:

```html
<div id="stage"></div>
<script type="module">
  import { open } from "cat-engine";

  const world = await open("#stage", "scenes/first.json");

  const fox = world.character("fox");
  await fox.walkTo("stand");
  await fox.say("Hello!");
</script>
```

There's no three.js and no setup: `npm run dev` lets the page find the engine by its name. When you're ready to put it
online, `npm run build` makes a `dist/` folder that any static host can serve as it is.

`open()` takes:

- **where**: an element, or a selector like `"#stage"`. The scene fills it, so give it a height.
- **what**: a scene file's URL (`"scenes/first.json"`), the scene's JSON if you already have it, or the name of a
  starter scene (`"park"`).
- **options** (optional): `{ time: "21:30" }` to start at that time of day, `{ latitude: 47.4 }` for where the sun
  should be (a scene whose Sun key says where it is, `lighting.place`, keeps its own).

Everything else in this guide is something you do with `world`.

> **The examples below use the house** (`scenes/house.json` in this repo): the cat, the sofa, the floor lamp. In your
> own scene, use your own names: `world.names()` lists them.

---

## 2. Everything has a name

You never need coordinates or object IDs. Everything is called by **the name you gave it in the editor**:

```js
world.thing("sofa")          // a thing
world.thing("tv/screen")     // a part of a thing
world.lamp("floorLamp")      // a lamp
world.character("cat")       // someone
cat.walkTo("sofa0")          // a spot
cat.walkTo("frontStep")      // a place
cat.walkTo("kitchen")        // a room (its middle)
```

**Forgot a name?** Ask:

```js
world.names()
// → { things: [...], lamps: [...], spots: [...], places: [...], rooms: [...],
//     characters: [...], moves: [...], assets: [...] }
```

**Got one wrong?** The error tells you what you probably meant:

```
No lamp called "floorlamp". Did you mean "floorLamp"? Lamps here: pendant, floorLamp, bedsideL, …
```

### Spots, places, rooms: what's the difference?

| | What it is | What happens when someone walks there |
|---|---|---|
| **spot** (`"sofa0"`) | somewhere to *be*, set up in the editor | they sit, lie or stand the way the spot says, face its way, and do its move if it has one. The `dance0` spot makes them dance. |
| **place** (`"frontStep"`) | a named point | they walk there and stand |
| **room** (`"kitchen"`) | a room | they walk to its middle |
| **thing** (`"fridge"`) | a thing | they stop on the path next to it |
| **someone** (`cat` or `"cat"`) | another character | they walk up to them |
| **a point** (`[x, z]`) | metres, as in the scene file | they walk there |

Anything that takes "somewhere" (`walkTo`, `moveTo`, `face`, `camera.focus`, `at: …`) accepts any of these.

---

## 3. Waiting, or not: the one idea that matters most

**Every action returns a promise.** That gives you a choice each time:

- **`await` it** to wait until it's done before the next line runs.
- **Leave out `await`** to start it and carry on straight away.

So a story is just lines, one after another:

```js
const cat = world.character("cat");

await cat.walkTo("door");
await cat.say("See you later!");
await cat.hide();
```

And things that should happen *together* simply don't wait for each other:

```js
const cat = world.character("cat");
const bunny = world.character("bunny");

bunny.walkTo("sofa1");        // no await: off the bunny goes…
await cat.walkTo("sofa0");    // …while the cat walks too. We wait for the cat.
await world.wait(1);
bunny.say("Movie night?");
```

To wait until *everyone* has arrived, use `Promise.all`:

```js
await Promise.all([cat.walkTo("dance0"), bunny.walkTo("dance1")]);
cat.say("🎉");
```

`world.wait(seconds)` is a pause. It counts the world's time, so it stops while the world is paused.

---

## 4. When plans change

Tell the cat to walk to the door, and then, halfway there, tell it to go to the sofa. It just turns round.
**A newer command always wins.**

Code that was `await`ing the old command should stop. If it didn't, your "go to the door, then leave" story would run
"then leave" at the wrong moment. So the old promise **fails with an `Interrupted` error**, and the story stops at
that line.

Usually that's exactly what you want, and you don't need to do anything. If you'd rather catch it:

```js
import { open, Interrupted } from "./engine/api/index.js";

try {
  await cat.walkTo("door");
  await cat.say("Bye!");
} catch (e) {
  if (e instanceof Interrupted) console.log("Change of plan!");
  else throw e;
}
```

An action nobody is waiting for stops quietly. You won't see "unhandled rejection" warnings.

The same goes for lamps, things and the camera. A new `lamp.set(…)` takes over from one that's still fading, and a
new `thing.moveTo(…)` from one still sliding.

---

## 5. Characters

### Bringing someone in

```js
const cat = world.character("cat");                    // a cast member: they have their own look
const fox = world.character("fox");                    // an animal's name: that animal
const mimi = world.character("Mimi", {                 // anyone else: you choose
  animal: "fox", hat: "cowboy", top: "hawaiian", at: "frontStep",
});
```

The first time you ask for someone, they appear (at the `door` spot unless `at` says otherwise). After that,
`world.character("cat")` gives you the same cat, so you can call it from anywhere.

### Walking

```js
await cat.walkTo("sofa0");                       // walk, sit (the spot says so)
await cat.walkTo("kitchen", { run: true });      // run
await cat.walkTo("bed0", { do: "read" });        // get there, then read (instead of the spot's own move)
cat.teleport("bed0", { do: "sleep" });           // just be there, no walking
```

They follow the scene's paths, so they go round the furniture and through doors.

### Doing things

```js
cat.do("dance");                     // dance until told otherwise (the promise is done at once)
await cat.do("wave", { times: 2 });  // wave twice, then idle. We wait.
await cat.do("read", { for: 5 });    // read for 5 seconds, then idle. We wait.
cat.stop();                          // stop, stay where they are
```

`world.names().moves` lists every move there is.

### Talking and looking

```js
await cat.say("Hello!");             // a speech bubble; waits until it's gone
await cat.say("Hmm…", { for: 4 });   // keep it up 4 seconds
await cat.face("fridge");            // turn towards something
await cat.turnTo(90);                // or a direction, in degrees
cat.lookAt("bunny");                 // keep their eyes on someone (or a thing, "camera", a spot)
cat.lookAt(null);                    // look ahead again
```

`face` turns the whole cat; `lookAt` only moves the head and the eyes, and keeps doing it while the bunny walks about,
whatever the cat is doing (dancing, reading, walking). Something right behind them, they don't turn round for.

### Picking things up

```js
await cat.walkTo("kitchen");
await cat.hold("mug");               // reach for it, take it; the arm goes back to what it was doing
await cat.walkTo("sofa0");           // the mug comes along, in the paw
await cat.letGo();                   // it falls to the floor under it (or the table)
await cat.reach("lamp");             // just a hand out to it, kept there until letGo()
```

They don't walk over to reach something: walk there first. `{ hand: "left" }` picks the paw (none: the nearer one).

### Things that stick to someone

```js
world.thing("lantern").attachTo("cat", { bone: "left hand" });   // it goes where the paw goes
world.thing("crown").attachTo("cat", { bone: "head", at: [0, 0.35, 0] });
world.thing("sunflower").aimAt("cat");                          // keeps turning to face them
world.thing("puppy").keepNear("cat", { max: 1.2 });              // follows them about
world.thing("lantern").detach();                                // off again
```

Tails, ears, ties, scarves and balloons swing by themselves as everyone moves, and feet stand on the steps under them:
nothing to write for that.

### Clothes, appearing and disappearing

```js
cat.wear({ hat: "party" });          // only the hat changes
cat.wear({ animal: "fox" });         // a whole new animal, same clothes (what they hold stays in the paw)

await cat.hide();                    // pop out
await cat.show();                    // pop back in
cat.visible = false;                 // the same, when you don't need to wait
cat.remove();                        // gone for good
```

### Someone from another program

A character made in Blender (or found on Mixamo) comes in as a glTF file, with its skin and animations:

```js
const robot = world.character("robot", { model: "content/models/robot.glb", height: 1.6 });
await robot.ready;                   // (its file has loaded)
await robot.walkTo("door");          // plays its Walk animation on the way
robot.do("dance");                   // its Dance (any animation with "dance" in its name)
robot.do("Backflip");                // or one of its own, by name
robot.lookAt("cat");                 // its head bone follows
```

It wears what it came in, and doesn't pick things up yet.

### Asking what they're up to

```js
cat.position    // { x, y, z }
cat.doing       // "walk", "run", "read", "idle"…
cat.look        // what they're wearing
cat.visible     // shown or not
cat.holding     // what's in their paw, or null
```

---

## 6. Lamps and light

### The scene's lamps

Any thing with a light in it is a lamp, under the same name:

```js
const lamp = world.lamp("floorLamp");

lamp.on();
lamp.off();
lamp.toggle();
await lamp.set({ color: "#FF6FAE", power: 3, over: 2 });   // pink and brighter, over 2 seconds
```

`power` is the same number the editor shows. `on()` brings a lamp back as bright as it was before you turned it off.
The lamp's shade or bulb (any part named `shade`, `bulb`, `glow` or `flame`) glows along with it, in the same colour.

### A lamp of your own

No light in the hall? Add one:

```js
const hall = world.addLamp("hallCeiling", { at: "hall", power: 2 });
```

### Time of day

```js
await world.time("21:30", { over: 3 });   // the sun sets over 3 seconds
world.time("7");                          // morning
world.time("now");                        // the real time, and it keeps following the clock
```

The sun moves across the sky, turns orange, sets, and the moon comes up. `world.night` tells you how dark it is, from 0
(day) to 1 (night). A scene with a look (its sky, fog, HDRI: [scene-format.md](scene-format.md#the-look)) follows it:
the sky darkens, stars, the moon and fireflies come out. `open()` waits for its HDRI and sky before it returns.

### Weather and windows

```js
world.clouds(0.8);                         // overcast: the sun dims
world.windows.set({ glow: 1, over: 2 });   // windows glow warm, as if lights were on inside
```

### All together: an evening

```js
await world.time("21:30", { over: 3 });
world.windows.set({ glow: 1 });
world.lamp("pendant").on();
world.lamp("floorLamp").on();
world.lamp("bedsideL").on({ power: 1 });
```

---

## 7. Things

### Moving and changing them

```js
const sofa = world.thing("sofa");

await sofa.moveTo([2, 3]);                     // slide there
await sofa.turnTo(15);                         // turn (degrees)
await sofa.scaleTo(1.2);                       // a bit bigger
await sofa.color("#E07A5F", { over: 1 });      // paint it
await world.thing("floorLamp").color("#fff", { part: "shade" });   // paint one part
```

Repainting a thing changes only that thing, even when other things share its material.

### Popping in and out

```js
await sofa.hide();     // shrinks away
await sofa.show();     // pops back, a little bouncy
sofa.visible = false;  // the same, without waiting
```

### Animations

Some things come with animations: balloons bobbing, a fan spinning. Play one by name:

```js
const balloons = world.add("balloons", { at: "frontStep" });
balloons.play("moving");
balloons.play("still");   // back to rest
```

A typo here also lists the animations the thing has.

### Adding something new

Anything from the asset library can be dropped in:

```js
const gift = world.add("presents", { at: "coffeeTableTop", name: "gift" });
```

Useful options:

| | |
|---|---|
| `at` | where (any spot, place, room, thing or point) |
| `name` | so you can find it again later with `world.thing("gift")` |
| `turn` | extra rotation in degrees |
| `size` | 1 is as made, 2 is twice as big |
| `offset` | `[x, y, z]` nudge from the place |
| `show: false` | add it hidden, and `show()` it later |
| `phase` | seconds ahead in its animations, so several copies don't move in step |

Any other options are the asset's own settings, the ones the editor shows for it.

`world.names().assets` lists everything in the library.

### Your own three.js objects

Built something with three.js yourself? Put it in the world and it behaves like any other thing:

```js
const fish = world.attach(myFishMesh, { at: "tvStand", name: "fish" });
fish.on("tap", () => fish.scaleTo(1.3));
```

---

## 8. Making it interactive: taps

Listen on a thing, a character, or the whole world:

```js
world.thing("floorLamp").on("tap", () => world.lamp("floorLamp").toggle());

world.character("cat").on("tap", () => world.character("cat").say("Meow!"));

world.on("tap", ({ thing, character, room, point, handled }) => {
  if (handled) return;                     // a thing's or someone's own listener already took it
  if (room) world.character("cat").walkTo(room);
});
```

A thing's or character's own listener hears the tap first. The world's listener hears every tap too, with
`handled: true` when someone already dealt with it.

Every `on(…)` returns an `off()` function, so you can stop listening:

```js
const off = world.on("tap", sayHi);
// later…
off();
```

---

## 9. The camera

```js
await world.camera.focus("kitchen");            // fly over to the kitchen
await world.camera.focus("cat", { zoom: 2.5 }); // close up on the cat
await world.camera.turn(90);                    // go round a quarter turn
await world.camera.zoom(1.5);
await world.camera.home();                      // back to seeing everything

world.camera.controls = false;                  // visitors can't spin or zoom it
```

### Shots

The view people turn and zoom is flat, like a diorama. A **shot** is seen through a camera in perspective, closer and
lower, like a film. It glides in from the flat view and back to it, without a jump.

**The scene's own cameras.** Put a camera where you want it in the editor (📷 *A camera, from the view*) and name
it. Then:

```js
world.camera.cut("stoveShot");                   // seen through it, at once
await world.camera.moveTo("stoveShot");          // glide there (over: 1.8 s)
await world.camera.moveTo({ at: [1, 1.6, 3], look: [1, 0.8, 0], fov: 40 });   // or somewhere of your own
await world.camera.home();                       // back to the flat view
```

Such a camera shows all it sees, as in the editor. (A shot of someone takes out what stands in front of them.) Its lens
is set from top to bottom, so a tall phone sees much less to the sides than a wide screen: make a camera for the phone
too, and choose by the shape of your view. In the editor, *Screen* (under the camera's lens) shows what each one sees.

**A shot of someone**, worked out from their size and the way they face, so it works wherever they are:

```js
await world.camera.focus(cat, { shot: "closeup" });               // the face
await world.camera.focus(cat, { shot: "portrait" });              // head and shoulders
await world.camera.focus(cat, { shot: "full", from: "left" });    // all of them, from their left
await world.camera.focus(cat, { shot: "wide", from: "view" });    // them and around them, from the view's side
```

`from`: `"front"` (the default), `"left"`, `"right"`, `"back"`, `"view"` (from where the view is now: handy when
they face a wall, cooking), or degrees round from their front. `zoom: 1.5` is closer still; `raise: 0.2` puts
them a fifth higher in the view. In a shot, `turn(90)` goes round what it looks at, and `zoom(2)` goes twice as close.
Whatever stands between the camera and them (the cooker hood over someone cooking, the wall cabinets) is out of the
picture while the shot lasts, as the walls fold down in the flat view; people never are.

**Going along with someone.** The camera keeps them in the middle while they walk, until it's told something else
(or `world.camera.stop()`):

```js
await world.camera.follow(cat);                         // the flat view, sliding along (zoom, raise as focus)
world.camera.follow(cat, { shot: "full", from: "view" });   // a shot that goes with them
await cat.walkTo("stove", { do: "stir" });
world.camera.stop();
```

**Filters.** A scene's camera can have filters (set in the editor, on the camera: glow, focus, lines, colour…; see
[scene-format.md](scene-format.md), *Camera filters*). A shot from that camera (`cut`, `moveTo`) is drawn through them,
keys and all. A page can set its own for any view, and take them off again:

```js
world.camera.filters = [{ kind: "focus", focus: "cat", range: 1.5 }, { kind: "vignette", power: 0.6 }];
world.camera.filters = null;                     // the scene's again
```

They need WebGPU (a phone draws the scene without them).

### A picture of someone

`world.snapshot` takes a picture from a camera of its own, so the view doesn't move. It's good for profile pictures:

```js
const url = await world.snapshot(cat, { shot: "portrait", size: 256, alone: true });
img.src = url;   // a PNG, see-through around them
```

`alone: true`: no one and nothing else in it; `background: "#FDF3E7"`: a colour behind them; `from`, `zoom`,
`raise`: as for a shot; `as: "blob"` (or `"canvas"`) instead of a data URL. Name tags and bubbles stay out of it.

An app that draws the scene itself gives `createWorld` its renderer (`{ renderer }`) for snapshots, and draws through
`world.camera.view` (the flat camera, or a shot's): `renderer.render(scene, world.camera.view)`.

The engine draws with three's `WebGPURenderer` (WebGPU, or WebGL 2 where there's none) when the page's import map
has `"three/webgpu"`, else with the `WebGLRenderer`. An app's own renderer can be the engine's, with its colours,
shadows and quality: `createRenderer({ canvas, quality: "auto" })` from `cat-engine/core/renderer.js`; wait for
`renderer.ready` before the first picture. A picture of a view is drawn and taken at once (WebGPU keeps no frame to
read later): `await picture(renderer, scene, camera)` → a PNG Blob. `?renderer=webgl` in the page's address draws
with the WebGLRenderer, to compare.

---

## 10. Every frame

For something continuous, like following someone around or a light that flickers, use `world.every`:

```js
const stop = world.every((dt, t) => {
  world.lamp("bedsideL").set({ power: 1 + Math.sin(t * 8) * 0.2, over: 0 });   // a flickering candle
});
// later…
stop();
```

`dt` is the seconds since the last frame and `t` is the world's time. Pass `over: 0` inside `every`, so each change
happens at once instead of starting a new fade every frame.

Other controls:

```js
world.pause();          // freeze everything
world.pause(false);     // carry on
world.dispose();        // take the whole world off the page
```

---

## 11. Recipes

### A day in fast-forward

```js
for (let h = 6; h <= 23; h++) {
  await world.time(`${h}:00`, { over: 0.8 });
  if (h === 19) world.lamp("pendant").on();
}
```

### Lights follow the sun

```js
world.time("now");
let dark = null;
world.every(() => {
  const now = world.night > 0.5;
  if (now === dark) return;              // only when day turns to night, or back
  dark = now;
  world.lamp("floorLamp")[dark ? "on" : "off"]({ over: 2 });
});
```

(Checking `lamp.isOn` every frame instead would call `off()` again on every frame of the fade and start it over each
time. React to the *change*, not the state.)

### A surprise on the table

```js
const gift = world.add("presents", { at: "coffeeTableTop", name: "gift", show: false });

world.thing("coffeeTable").on("tap", async () => {
  const cat = world.character("cat");
  await gift.show();
  await cat.walkTo("coffeeTable");
  await cat.do("wave", { times: 2 });
  await cat.say("For me?!");
});
```

### Tap a room, go there

```js
world.on("tap", ({ room, handled }) => {
  if (!handled && room) world.character("cat").walkTo(room, { run: true });
});
```

Tap fast, and the cat changes its mind each time (section 4).

---

## 12. When something's not right

**"No spot called …" / "No lamp called …"**
Check the spelling and the capital letters; the message suggests the closest name. `world.names()` lists everything.

**My story stops halfway, with "something newer took over".**
Something else gave the same character, lamp or thing a new command while you were waiting. See
[section 4](#4-when-plans-change). Often it's a tap handler, or two stories controlling the same cat.

**`cat.do("dance")` didn't wait.**
Without `for` or `times`, a move goes on until something else happens, so there's nothing to wait for and the
promise is done straight away. Use `{ for: 5 }` or `{ times: 2 }` to wait.

**Nothing happens in Node / in my tests.**
Nothing moves until time passes. See below.

**I need something the API doesn't do.**
`world.three` has everything the engine built (`scene`, `camera`, `renderer`, `controls`, the loaded scene) for
plain three.js. `lamp.three`, `thing.three` and `character.three` give the pieces behind each one.

---

## 13. Going further

### Without a screen

`createWorld(json)` is the same world with nothing drawn. You move time on yourself, which makes it good for tests:

```js
import { createWorld } from "./engine/api/index.js";

const world = createWorld(sceneJson);
const cat = world.character("cat");
const arrived = cat.walkTo("sofa0");
for (let i = 0; i < 600; i++) world.tick(1 / 60);   // ten seconds go by
await arrived;
```

`engine/test/api.test.mjs` does exactly this.

### Inside an app that draws its own scene

If your app already built the scene with `loadScene(json, { lights: "on" })`, hand it over and the world lives in it
as it is:

```js
const world = createWorld(json, { loaded });
// every frame:
world.tick(dt);
```

Your app keeps rendering and disposing the scene. The flat in this repo works this way: see `js/apartment/scene.js`.

### The full list

[`engine/api/README.md`](../api/README.md) has every method and option in short tables.
