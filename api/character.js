// Someone in the world: walks along the scene's paths to a spot (and sits, lies, stands as the spot says), does a
// move (any of engine/content/moves/), says things in a bubble, changes clothes. Every action is a promise: await
// it to wait for it; a newer action takes over, and the older one's promise fails (Interrupted).
// Phase 10: they look at things (lookAt), reach for them, hold them and let go; their feet stand on the steps under
// them; their tails, ears, ties swing. Or they're a glTF model ({ model }) with its own animations.
import * as THREE from "three";
import { targetPoint } from "../core/probe.js";
import { service, providerOf, isPluginOn } from "../core/plugins.js";
// (someone: the Character plugin's people service: the world's part of it; asked when someone is made)
const P = () => service("people");
const buildCharacter = (...a) => P().buildCharacter(...a), disposeCharacter = (...a) => P().disposeCharacter(...a), poseFor = (...a) => P().poseFor(...a);
const walkPose = (...a) => P().walkPose(...a), blendPose = (...a) => P().blendPose(...a), applyPose = (...a) => P().applyPose(...a), showHolds = (...a) => P().showHolds(...a);
const makeRig = (...a) => P().makeRig(...a), buildModelCharacter = (...a) => P().buildModelCharacter(...a), makeModelRig = (...a) => P().makeModelRig(...a);
/** Can the world have people here? (the Character plugin: in use) → throws what's missing otherwise. */
export function needPeople(what = "world.character") {
  if (P()) return;
  const p = providerOf("people");
  if (p?.later && isPluginOn(p.id)) throw new Error(`${what}: the ${p.label} plugin isn't loaded: this scene has nobody of its own (open(…, { characters: true }), or await readyFor(scene, { people: true }) first)`);
  throw new Error(`${what}: needs the ${p?.label || "Character"} plugin${p ? ", off in this project (engine.config.json \"plugins\")" : ""}`);
}
import { canvasSprite, UI_FONT } from "../core/stage.js";
import { emojiReady } from "../core/emoji.js";
import { MOVES, MOVE_LIST, ANIMALS, CAST } from "../registry.js";
import { normalizeLook, lookKey } from "../looks.js";
import { notFound } from "./names.js";
import { Interrupted, quietly } from "./clock.js";

const PI = Math.PI, D2R = PI / 180;
const LYING = new Set(["sleep", "swim", "lounge"]);   // (feet not on the floor: they don't plant them)
// a bone in everyday words → the skeleton's (engine/content/skeletons/body.json)
const BONE_WORDS = { hand: "wrist", paw: "wrist", forearm: "elbow", arm: "shoulder", foot: "ankle", shin: "knee", leg: "hip", thigh: "hip",
  back: "spine", waist: "spine", chest: "spine", hips: "body", body: "body", neck: "neck", head: "head" };
const WALK = 1.1, RUN = 2.6;   // m/s
// how they go (walkTo's by): its speed (m/s) and, while they go, the move (none: walking's, in step)
const GOING = { walk: { speed: WALK }, run: { speed: RUN, move: "run" }, cycle: { speed: 4.5, move: "bike" }, drive: { speed: 8, move: "idle" } };
const turn = (from, to, k) => from + ((((to - from) % (2 * PI)) + 3 * PI) % (2 * PI) - PI) * k;
const seedOf = (name) => { let h = 7; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return (h % 1000) / 1000; };

export function makeCharacter(world, name, { at, look, label, model = CAST[name]?.model, height = CAST[name]?.height, ...lookBits } = {}) {
  const parent = world.root;
  // (a glTF model: its own body and animations; else one of ours)
  const build = (lk) => (model ? buildModelCharacter(parent, name, model, { height }) : buildCharacter(parent, name, lk));
  const rigFor = (ch) => (ch.model ? makeModelRig(ch) : makeRig(ch, { feet: world.ground }));
  let c = build(lookOf(name, look, lookBits));
  let rig = rigFor(c);
  // what they look at and hold (kept when they change clothes): looking: { target, weight }; held: { o, j, parent, turn }
  let looking = null, held = null;
  const reachKey = (j) => `${name}: reach ${j ? "left" : "right"}`;
  // a move they can do: ours, or (a model) one of its clips (any, while it's loading)
  const knows = (move) => !!MOVES[move] || !!(c.model && (!c.clips.length || c.has(move)));
  const unknown = (move) => notFound("move", move, c.model ? c.clips.map((k) => k.name) : MOVE_LIST.map((m) => m.id));
  const s = { seed: seedOf(name), blink: 2, twitch: 3, phase: 0 };
  const start = world.pointOf(at ?? world.entrance());
  const st = {
    x: start.x, z: start.z, y: start.y ?? 0, rot: start.rot ?? 0,
    act: MOVES[start.act] ? start.act : "idle", pose: start.pose || "stand", path: [], speed: WALK, arrive: start,
    node: start.node ?? null,   // the point of the paths they're on: where their next walk starts, when floors overlap
    scale: 1, shown: true, cur: poseFor("idle", start.pose || "stand", 0, s.seed),
  };
  let pending = null, token = 0, bubble = null, tag = null, labelText = null;
  // a new action: the one before it fails (Interrupted), and whoever was waiting for it stops there
  const begin = () => { pending?.reject(new Interrupted(`${name}: ${pending.what}`)); pending = null; st.by = "walk"; return ++token; };   // (told something new: on foot again)
  const until = (t, what) => { const [p, resolve, reject] = quietly(); if (t === token) pending = { resolve, reject, what }; else reject(new Interrupted(`${name}: ${what}`)); return p; };
  const finish = (t) => { if (t === token && pending) { const p = pending; pending = null; p.resolve(true); } };

  const person = {
    name,
    get position() { return { x: st.x, y: st.y, z: st.z }; },
    get doing() { return st.path.length ? (st.speed > WALK ? "run" : "walk") : st.act; },
    /** Is the point of the paths they're on, one they're walking to or where they're heading what's asked? (test: a node's name → true) */
    passes(test) { return test(st.node) || test(st.arrive?.node) || st.path.some((leg) => test(leg.node)); },
    /** Shown? person.visible = false pops them out (true: in). */
    get visible() { return st.shown; },
    set visible(on) { if (!!on !== st.shown) (on ? person.show() : person.hide()); },

    /** Walk (along the paths) to a spot, place, thing, room or [x, z]; at a spot they sit / lie / stand and do what it says.
     *  { do: "read" }: that move once they're there, instead. { run: true } runs, { speed } in m/s. { by: "walk" | "run"
     *  | "cycle" | "drive" }: how they go: only along the paths and lanes that's for (a road's lanes say: a car keeps to
     *  its lane, one way; people cross where there's a crossing), at its speed (cycling: the bike move; a car: none yet).
     *  → done when they're there (Interrupted if they're told something else first) */
    walkTo(target, { run = false, by = run ? "run" : "walk", speed = GOING[by]?.speed ?? WALK, do: move } = {}) {
      if (!GOING[by]) throw new Error(`walkTo: by is ${Object.keys(GOING).join(", ")}, not "${by}"`);
      if (move != null && !knows(move)) throw unknown(move);
      const t = begin(), p = world.pointOf(target);
      const there = Math.hypot(p.x - st.x, p.z - st.z) < 0.01 && Math.abs((p.y ?? st.y) - st.y) < 0.5;   // (right under them is another floor)
      st.path = there ? [] : world.route(st.x, st.z, p, st.node, by);   // (there already: no step)
      st.speed = speed;
      st.by = by;
      st.arrive = move != null ? { ...p, act: move } : p;
      st.act = "idle";
      st.pose = "stand";
      const p2 = until(t, `walkTo(${JSON.stringify(target?.name ?? target)})`);
      if (!st.path.length) arrive();
      return p2;
    },
    /** Do a move: cat.do("dance"). { for: seconds } or { times: n }: then back to idle, and the promise is done.
     *  Without them they keep at it (and the promise is done at once). */
    do(move, { for: secs, times } = {}) {
      if (!knows(move)) throw unknown(move);
      const t = begin();
      st.path = [];
      st.act = move;
      const length = secs ?? (times ? times * (MOVES[move]?.loop || c.clipFor?.(move)?.duration || 1) : null);
      if (length == null) return Promise.resolve(true);
      world.clock.wait(length).then(() => { if (t === token) { st.act = "idle"; finish(t); } });
      return until(t, `do("${move}")`);
    },
    /** Stop where they are, standing (or sitting) there doing nothing. */
    stop() { begin(); st.path = []; st.act = "idle"; return person; },
    /** Say something, in a bubble over their head: { for: seconds } (default: long enough to read it). */
    say(text, { for: secs = 1.5 + String(text).length * 0.06 } = {}) {
      bubble?.remove();
      bubble?.stop(new Interrupted(`${name}: say`));
      const [p, resolve, reject] = quietly(), b = (bubble = { ...speech(c, String(text), tag ? 0.3 : 0), stop: reject });
      world.clock.wait(secs).then(() => { if (bubble === b) { b.remove(); bubble = null; resolve(true); } });
      return p;
    },
    /** Turn to look at a spot, place, thing, someone, or [x, z]. */
    face(target, { over = 0.5 } = {}) {
      const p = world.pointOf(target);
      return person.turnTo(Math.atan2(p.x - st.x, p.z - st.z) / D2R, { over });
    },
    /** Turn to face this way, in degrees (0: towards +z, the camera's side). */
    turnTo(degrees, { over = 0.5 } = {}) {
      if (st.arrive) st.arrive = { ...st.arrive, rot: null };   // (they face their own way now, not the spot's)
      const from = st.rot, to = degrees * D2R;
      return world.clock.change(`${name}: turnTo`, over, (k) => { st.rot = turn(from, to, k); });
    },
    /** Be there at once (no walking; at a spot: as if they'd walked there). { do: "sleep" }: doing that. */
    teleport(target, { do: move } = {}) {
      if (move != null && !knows(move)) throw unknown(move);
      begin();
      const p = world.pointOf(target), act = move ?? p.act;
      Object.assign(st, { x: p.x, z: p.z, y: p.y ?? 0, path: [], act: act != null && knows(act) ? act : "idle", pose: p.pose || "stand", arrive: p, node: p.node ?? null });
      if (p.rot != null) st.rot = p.rot;
      return person;
    },
    /** New clothes (or a new animal): { hat: "cowboy" }, { animal: "fox", top: "hawaiian" }… (what's not said stays). */
    wear(bits) {
      if (c.model) return person;   // (a model wears what it came in)
      const old = c, oldRig = rig, look = normalizeLook({ ...old.look, ...bits }, name);
      if (lookKey(look) === old.key) return person;   // (the same clothes: nothing to change)
      c = buildCharacter(parent, name, look);
      rig = rigFor(c);
      if (looking) rig.look(looking.target, looking);
      for (const j of [0, 1]) rig.reach(j, oldRig.reaching(j), { weight: oldRig.reached(j) });
      // (what they hold, and things attached to them: on the same bone of the new body)
      const kept = [];
      old.root.traverse((o) => { if (o.userData.held || o.userData.attached) kept.push(o); });
      for (const o of kept) { const b = o.parent.userData.bone; ((b && [].concat(c.bones[b.id])[b.j ?? 0]) || c.root).attach(o); }
      mark(c);
      c.root.visible = old.root.visible;
      if (bubble) { c.root.add(bubble.sprite); }
      if (tag) { c.root.add(tag.sprite); }
      disposeCharacter(old);
      return person;
    },
    get look() { return { ...c.look }; },
    /** A name tag over their head: person.label = "Anna" (null: none). Also world.character(name, { label }). */
    get label() { return labelText; },
    set label(text) {
      tag?.remove();
      labelText = text == null || text === "" ? null : String(text);
      tag = labelText ? nameTag(c, labelText) : null;
    },
    /** Pop in / out: { over: 0 } at once. */
    show({ over = 0.4 } = {}) { st.shown = true; if (!(over > 0)) st.scale = 1; return world.clock.wait(over); },
    hide({ over = 0.4 } = {}) { st.shown = false; if (!(over > 0)) st.scale = 0; return world.clock.wait(over); },
    /** person.on("tap", fn) → off() */
    on(event, fn) { return world.listen(event, fn, (e) => e.character === person); },
    remove() {
      begin();
      if (held) drop(held, 0);
      held = null;
      const kept = [];   // (things attached to them stay in the world)
      c.root.traverse((o) => { if (o.userData.attached) kept.push(o); });
      for (const o of kept) { delete o.userData.attached; parent.attach(o); }
      world.forget(person); bubble?.remove(); tag?.remove(); disposeCharacter(c);
    },
    /** One of their bones, to attach things to: "hand" (their right), "left hand", "head", "back", "hips", "left foot"…
     *  or a skeleton bone's id ("wrist", "elbow.left"). A model: its bone of that name, else its head or itself. */
    bone(which = "hips") {
      const words = String(which).toLowerCase(), j = /left/.test(words) ? 1 : 0;
      if (c.model) {
        let found = null;
        const key = words.replace(/left|right|\./g, "").trim();
        c.root.traverse((o) => { if (!found && o.name.toLowerCase().includes(key)) found = o; });
        return found || c.head || c.root;
      }
      const id = words.replace(/(^|[\s.])(left|right)([\s.]|$)/g, " ").trim();
      const bone = c.bones[BONE_WORDS[id] ?? id];
      if (!bone) throw notFound("bone", which, [...Object.keys(BONE_WORDS), ...Object.keys(c.bones)]);
      return Array.isArray(bone) ? bone[j] : bone;
    },
    get three() { return c; },
    /** Ready to be seen: at once for ours; a model once its file has loaded. → a promise */
    get ready() { return c.ready ? c.ready.then(() => person) : Promise.resolve(person); },

    // ── phase 10: looking, reaching, holding ──
    /** Keep looking at someone, a thing, "camera", a spot or place, or [x, z, y] (head and eyes; their body stays as it
     *  is: face() turns it). null: back to looking ahead. { weight: 0 … 1 }: how much. → them */
    lookAt(target, { weight = 1 } = {}) {
      const tg = target == null || target === "" ? null : world.targetOf(target);
      looking = tg ? { target: tg, weight } : null;
      rig.look(tg, { weight });
      return person;
    },
    /** Are they looking at something (lookAt)? */
    get looking() { return !!looking; },
    /** Reach for a thing, someone or a point with a hand ({ hand: "left" | "right"; none: the nearer}), over `over`
     *  seconds; the hand stays there until letGo(). (They don't walk there: walkTo first.) → done when it's there */
    reach(target, { hand, over = 0.6 } = {}) {
      const tg = world.targetOf(target);
      const j = handFor(hand, tg), from = rig.reaching(j) === tg ? rig.reached(j) : 0;
      return world.clock.change(reachKey(j), over, (k) => rig.reach(j, tg, { weight: from + (1 - from) * k }));
    },
    /** Pick a thing up: reach for it, take it in the hand, and the arm goes back to what it was doing, carrying it.
     *  (Holding something else: that's dropped first.) → done when it's in the hand */
    hold(target, { hand, over = 0.6 } = {}) {
      const thing = typeof target === "string" ? world.thing(target) : target;
      const o = thing?.three?.isObject3D ? thing.three : thing?.isObject3D ? thing : null;
      if (!o) throw new Error(`${name}.hold: a thing (its name, or world.thing(…)), not ${JSON.stringify(target)}`);
      if (held?.o === o || c.model) return Promise.resolve(true);   // (a model: no hands to hold with yet)
      if (held) { drop(held); held = null; }
      const j = handFor(hand, o);
      return person.reach(o, { hand: j, over }).then(() => {
        const at = rig.handAt(j).clone();
        held = { o, j, parent: o.parent, turn: o.quaternion.clone() };
        o.userData.held = true;
        c.bones.wrist[j].attach(o);
        // (the arm goes back to its move from where the hand was: not chasing what it now carries)
        return world.clock.change(reachKey(j), 0.5, (k) => rig.reach(j, at, { weight: 1 - k }));
      }).then(() => { rig.reach(j, null); return true; });
    },
    /** What they hold (its object), or null */
    get holding() { return held?.o ?? null; },
    /** Let go: the hands go back to what they were doing, and what they hold falls to the floor. → done when it's down */
    letGo({ over = 0.4 } = {}) {
      const out = [];
      for (const j of [0, 1]) {
        const w = rig.reached(j), tg = rig.reaching(j);
        if (tg && w > 0) out.push(world.clock.change(reachKey(j), over, (k) => rig.reach(j, tg, { weight: w * (1 - k) })).then(() => rig.reach(j, null)));
      }
      if (held) { out.push(drop(held)); held = null; }
      return Promise.all(out).then(() => true);
    },

    // (the world calls this every frame)
    update(t, dt) {
      st.scale += ((st.shown ? 1 : 0) - st.scale) * Math.min(1, dt * 8);
      c.root.visible = st.scale > 0.02;
      c.root.scale.setScalar(Math.max(0.001, st.scale));
      const walking = st.path.length > 0;
      let target;
      if (walking) {
        // (a leg with a height: up or down the stairs, at the same speed as along the floor)
        const leg = st.path[0], [px, pz, py] = leg, dx = px - st.x, dz = pz - st.z, dy = py == null ? 0 : py - st.y;
        const d = Math.hypot(dx, dy, dz), step = st.speed * dt;
        if (d <= step) {
          st.x = px; st.z = pz;
          if (py != null) st.y = py;
          if (leg.node) st.node = leg.node;
          st.path.shift();
          if (!st.path.length) arrive();
        } else {
          st.x += (dx / d) * step; st.z += (dz / d) * step; st.y += (dy / d) * step;
          if (dx || dz) st.rot = turn(st.rot, Math.atan2(dx, dz), Math.min(1, dt * 10));
        }
        s.phase += dt * 9 * (st.speed / WALK);
        const going = GOING[st.by]?.move ?? (st.speed > WALK * 1.5 ? "run" : null);   // (cycling: pedalling; running: running)
        if (c.model) target = going || "walk";
        else target = going && MOVES[going] ? poseFor(going, "stand", t, s.seed) : walkPose(s.phase);
      } else {
        if (st.arrive?.rot != null) st.rot = turn(st.rot, st.arrive.rot, Math.min(1, dt * 6));
        target = c.model ? st.act : poseFor(st.act, st.pose, t, s.seed);
      }
      if (st.path[0]?.[2] == null) st.y += ((st.arrive?.y ?? st.y) - st.y) * Math.min(1, dt * 6);   // (a leg with a height says it itself)
      c.root.position.set(st.x, st.y, st.z);
      c.root.rotation.y = st.rot;
      if (c.model) {   // (a model: its clip for what they do, then where it looks)
        c.play(target);
        c.update(dt);
        rig.update(dt);
        return;
      }
      blendPose(st.cur, target, Math.min(1, dt * (walking ? 14 : 6)));
      applyPose(c, st.cur, s, t, dt, { asleep: !walking && st.act === "sleep", walking });
      rig.update(dt, { standing: c.root.visible && (walking || (st.pose === "stand" && !LYING.has(st.act))) });
      showHolds(c, walking ? "walk" : st.act);
      for (const l of c.legs || []) if (l.shoe) l.shoe.visible = walking || st.act !== "sleep";   // (shoes off in bed)
    },
  };
  // which hand: as said ("left" / "right"), else the nearer one to tg
  function handFor(hand, tg) {
    if (hand === "left" || hand === 1) return 1;
    if (hand === "right" || hand === 0) return 0;
    const p = targetPoint(tg);
    if (!p || c.model) return 0;
    const d = (j) => c.bones.shoulder[j].getWorldPosition(new THREE.Vector3()).distanceTo(p);
    return d(1) < d(0) ? 1 : 0;
  }
  // put down what they held: back where it belongs in the scene, falling to the floor under it, upright again
  function drop(h, over) {
    const { o, parent: home, turn: upright } = h;
    delete o.userData.held;
    home.attach(o);
    const turnFrom = o.quaternion.clone();
    o.quaternion.copy(upright);   // (how far it falls: measured as it'll land, upright)
    o.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(o), mid = box.getCenter(new THREE.Vector3());
    o.quaternion.copy(turnFrom);
    // (on the floor under it; nothing there: the scene's ground level)
    const floor = world.ground?.at(mid.x, box.min.y + 0.001, mid.z, 20) ?? world.root.getWorldPosition(new THREE.Vector3()).y;
    const fall = floor == null ? 0 : Math.max(0, box.min.y - floor);
    const from = o.position.clone(), to = home.worldToLocal(o.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -fall, 0)));
    over ??= Math.max(0.15, Math.sqrt((2 * fall) / 9.8));
    return world.clock.change(`${name}: drop #${o.id}`, over, (k) => { o.position.lerpVectors(from, to, k); o.quaternion.slerpQuaternions(turnFrom, upright, k); }, (x) => x * x);
  }
  function arrive() {
    const p = st.arrive;
    st.node = p?.node ?? null;
    if (p?.pose) st.pose = p.pose;
    if (p?.act && MOVES[p.act]) st.act = p.act;   // (a spot that says what's done there: they do it)
    finish(token);
  }
  const mark = (ch) => { ch.root.userData.person = person; };
  mark(c);
  if (label != null) person.label = label;
  if (st.rot != null) c.root.rotation.y = st.rot;
  return person;
}

// a look: given, else the cast's (register({ cast })), else an animal by that name ("fox"), else the default one
function lookOf(name, look, bits) {
  const l = look || (Object.keys(bits).length ? bits : null);
  if (l) return normalizeLook(l, name);
  if (!CAST[name] && ANIMALS.some((a) => a.id === name)) return normalizeLook({ animal: name }, name);
  return undefined;
}

// how high their head goes (over their root)
function topOf(c) {
  const top = new THREE.Box3().setFromObject(c.root).max.y - c.root.position.y;
  return (Number.isFinite(top) ? top : 1.6) / Math.max(0.001, c.root.scale.y);
}

// a name tag over their head
function nameTag(c, text) {
  const font = `700 44px ${UI_FONT}`, w = Math.min(420, 44 + text.length * 26), h = 72;
  const { sprite, redraw } = canvasSprite(w, h, (x) => {
    x.fillStyle = "rgba(255,255,255,0.92)";
    round(x, 2, 6, w - 4, 60, 30); x.fill();
    x.fillStyle = "#2A2622";
    x.font = font;
    x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(text, w / 2, 38, w - 30);
  });
  emojiReady(font, text, redraw);
  sprite.scale.set((w / h) * 0.26, 0.26, 1);
  sprite.renderOrder = 10;
  sprite.material.depthTest = false;
  sprite.position.set(0, topOf(c) + 0.14, 0);
  c.root.add(sprite);
  return { sprite, remove() { sprite.parent?.remove(sprite); sprite.material.map.dispose(); sprite.material.dispose(); } };
}

// a speech bubble over their head (higher: over their name tag)
function speech(c, text, higher = 0) {
  const px = 44, w = Math.min(900, 60 + text.length * px * 0.55), h = 110, font = `600 ${px}px ${UI_FONT}`;
  const { sprite, redraw } = canvasSprite(w, h, (x) => {
    x.fillStyle = "rgba(0,0,0,.15)";
    round(x, 6, 10, w - 12, h - 34, 26); x.fill();
    x.fillStyle = "#FFFFFF";
    round(x, 4, 4, w - 12, h - 34, 26); x.fill();
    x.beginPath(); x.moveTo(w / 2 - 14, h - 31); x.lineTo(w / 2, h - 6); x.lineTo(w / 2 + 14, h - 31); x.fill();
    x.fillStyle = "#2F3A40";
    x.font = font;
    x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(text, w / 2 - 2, (h - 30) / 2 + 2, w - 40);
  });
  emojiReady(font, text, redraw);
  const H = 0.42;
  sprite.scale.set((w / h) * H, H, 1);
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 10;
  sprite.material.depthTest = false;
  sprite.position.set(0, topOf(c) + 0.12 + higher, 0);
  c.root.add(sprite);
  return { sprite, remove() { sprite.parent?.remove(sprite); sprite.material.map.dispose(); sprite.material.dispose(); } };
}
function round(x, l, t, w, h, r) {
  x.beginPath();
  x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r);
  x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath();
}
