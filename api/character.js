// Someone in the world: walks along the scene's paths to a spot (and sits, lies, stands as the spot says), does a
// move (any of engine/content/moves/), says things in a bubble, changes clothes. Every action is a promise: await
// it to wait for it; a newer action takes over, and the older one's promise fails (Interrupted).
import * as THREE from "three";
import { buildCharacter, disposeCharacter, poseFor, walkPose, blendPose, applyPose, showHolds } from "../characters/character.js";
import { canvasSprite, UI_FONT } from "../core/stage.js";
import { emojiReady } from "../core/emoji.js";
import { MOVES, MOVE_LIST, ANIMALS, CAST } from "../registry.js";
import { normalizeLook, lookKey } from "../looks.js";
import { notFound } from "./names.js";
import { Interrupted, quietly } from "./clock.js";

const PI = Math.PI, D2R = PI / 180;
const WALK = 1.1, RUN = 2.6;   // m/s
// how they go (walkTo's by): its speed (m/s) and, while they go, the move (none: walking's, in step)
const GOING = { walk: { speed: WALK }, run: { speed: RUN, move: "run" }, cycle: { speed: 4.5, move: "bike" }, drive: { speed: 8, move: "idle" } };
const turn = (from, to, k) => from + ((((to - from) % (2 * PI)) + 3 * PI) % (2 * PI) - PI) * k;
const seedOf = (name) => { let h = 7; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return (h % 1000) / 1000; };

export function makeCharacter(world, name, { at, look, label, ...lookBits } = {}) {
  const parent = world.root;
  let c = buildCharacter(parent, name, lookOf(name, look, lookBits));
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
      if (move != null && !MOVES[move]) throw notFound("move", move, MOVE_LIST.map((m) => m.id));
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
      if (!MOVES[move]) throw notFound("move", move, MOVE_LIST.map((m) => m.id));
      const t = begin();
      st.path = [];
      st.act = move;
      const length = secs ?? (times ? times * (MOVES[move].loop || 1) : null);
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
      if (move != null && !MOVES[move]) throw notFound("move", move, MOVE_LIST.map((m) => m.id));
      begin();
      const p = world.pointOf(target), act = move ?? p.act;
      Object.assign(st, { x: p.x, z: p.z, y: p.y ?? 0, path: [], act: MOVES[act] ? act : "idle", pose: p.pose || "stand", arrive: p, node: p.node ?? null });
      if (p.rot != null) st.rot = p.rot;
      return person;
    },
    /** New clothes (or a new animal): { hat: "cowboy" }, { animal: "fox", top: "hawaiian" }… (what's not said stays). */
    wear(bits) {
      const old = c, look = normalizeLook({ ...old.look, ...bits }, name);
      if (lookKey(look) === old.key) return person;   // (the same clothes: nothing to change)
      c = buildCharacter(parent, name, look);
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
    remove() { begin(); world.forget(person); bubble?.remove(); tag?.remove(); disposeCharacter(c); },
    get three() { return c; },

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
        target = going && MOVES[going] ? poseFor(going, "stand", t, s.seed) : walkPose(s.phase);
      } else {
        if (st.arrive?.rot != null) st.rot = turn(st.rot, st.arrive.rot, Math.min(1, dt * 6));
        target = poseFor(st.act, st.pose, t, s.seed);
      }
      if (st.path[0]?.[2] == null) st.y += ((st.arrive?.y ?? st.y) - st.y) * Math.min(1, dt * 6);   // (a leg with a height says it itself)
      blendPose(st.cur, target, Math.min(1, dt * (walking ? 14 : 6)));
      c.root.position.set(st.x, st.y, st.z);
      c.root.rotation.y = st.rot;
      applyPose(c, st.cur, s, t, dt, { asleep: !walking && st.act === "sleep", walking });
      showHolds(c, walking ? "walk" : st.act);
      for (const l of c.legs || []) if (l.shoe) l.shoe.visible = walking || st.act !== "sleep";   // (shoes off in bed)
    },
  };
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
