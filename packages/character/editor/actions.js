// An animation's edits (the Characters plugin's frontend; they were the editor's actions.js): every one an undo step
// through the editor's api (ed.change). The file: { id, label, pose, loop, keys: [{ at, <joint>: value | [right, left] }],
// waves, holds } (engine/content/moves/README.md). M.key: the picked key (moves.js).
import { M } from "./moves.js";
import { ed } from "./ed.js";
import { playMove, basePose, channelOf, curveOf, handleOf, HOLDS } from "../lib/character.js";
import { CHANNELS, SKELETONS, normalizeLook, animalOf, randomLook } from "../lib/engine.js";

const change = (what, fn) => ed.change(what, fn);
const clone = (x) => JSON.parse(JSON.stringify(x));
const r3 = (v) => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? 0 : r; };
// ── A character: { id, emoji, label, look } (a cast member's: also "book") ──
/** What they wear, some of it: { animal, fur, top, topColor, pants, pantsColor, hat, acc } (a new animal: its first fur). */
export function setLook(patch, what) {
  const next = { ...ed.scene.look, ...patch };
  if (patch.animal && !patch.fur && patch.animal !== ed.scene.look?.animal) next.fur = animalOf(patch.animal).furs[0];
  change(what || `look: ${Object.keys(patch).join(", ")}`, (s) => { s.look = normalizeLook(next, s.id); });
}
/** :dices: Another outfit (the same animal). */
export function randomOutfit() {
  const l = randomLook(ed.scene.look?.animal);
  setLook({ ...l, fur: ed.scene.look?.fur || l.fur }, "a random outfit");
}

/** The file's own settings and badge (the editor's, as for any file). */
export const setSceneProp = (key, value) => ed.setProp(key, value);
export const setBadge = (badge) => ed.setBadge(badge);

// ── An animation (:music: Moves): { id, emoji, label, pose (what it starts from), loop (seconds), keys: [{ at, arm: [their
// right, their left], … }], waves: [{ joint, amp, period, phase }], holds } (engine/content/moves/README.md). M.key: the picked key ──
const mr1 = (v) => Math.round(v * 10) / 10;
const roundCh = (name, v) => { const f = CHANNELS[name].move ? r3 : mr1; return Array.isArray(v) ? v.map(f) : f(v); };
const poseIn = (mv, at) => playMove({ ...clone(mv), keys: [...mv.keys].sort((a, b) => a.at - b.at) }, basePose(mv.pose || "stand"), at, 0);
/** What a joint shows at a moment of the animation (a key's "following" value). */
export const channelAt = (mv, name, at) => channelOf(poseIn(mv, at), name, basePose(mv.pose || "stand"));
// a joint the animation doesn't move yet: every key gets what it shows now (else setting it in one key would hold it
// there all the time)
function ensureChannel(s, name) {
  if (s.keys.some((k) => k[name] !== undefined)) return;
  const values = s.keys.map((k) => roundCh(name, channelAt(s, name, k.at)));
  s.keys.forEach((k, i) => { k[name] = values[i]; });
}
const sortKeys = (s, keep) => { s.keys.sort((a, b) => a.at - b.at); return keep ? s.keys.indexOf(keep) : null; };
/** A key at tt (what plays there, for every joint the animation already moves: nothing jumps); one there already: picked. */
export function addMoveKey(tt) {
  const mv = ed.scene, same = mv.keys.findIndex((k) => Math.abs(k.at - tt) < 0.02);
  M.playing = false;
  if (same >= 0) { M.key = same; return same; }
  const k = { at: r3(tt) };
  for (const name of new Set(mv.keys.flatMap((x) => Object.keys(x)).filter((n) => CHANNELS[n]))) k[name] = roundCh(name, channelAt(mv, name, tt));
  change(`a key at ${k.at} s`, (s) => { s.keys.push(k); M.key = sortKeys(s, s.keys.at(-1)); });
  return M.key;
}
/** Change the picked key: fn(key, ensure(name)) (ensure: a joint not moved yet gets its values in every key first). */
export function editMoveKey(fn, what) {
  if (M.key === null || !ed.scene.keys[M.key]) return;
  change(what, (s) => {
    const k = s.keys[M.key];
    fn(k, (name) => ensureChannel(s, name));
    M.key = sortKeys(s, k);
  });
}
/** A joint of the picked key: value (a pair: j = 0 their right, 1 their left). */
export function setMoveChannel(name, j, v) {
  editMoveKey((k, ensure) => { ensure(name); if (j >= 0) k[name][j] = v; else k[name] = v; }, `${name} in key ${M.key + 1}`);
}
/** Ticked: this key sets the joint (from what it shows now); not: it follows the keys around it. */
export function toggleMoveChannel(name, on) {
  const now = roundCh(name, channelAt(ed.scene, name, ed.scene.keys[M.key].at));
  editMoveKey((k, ensure) => { if (on) { ensure(name); k[name] ??= now; } else delete k[name]; }, `${name} ${on ? "set" : "freed"} in key ${M.key + 1}`);
}
// ── a joint's own track (one number of the skeleton, its keys only): its key moved in time, a key of it alone, out ──
// (a key with nothing left to set goes; one at the same moment (±5 ms) is shared)
const keyAtTime = (s, at) => s.keys.find((k) => Math.abs(k.at - at) < 0.005);
const setsNothing = (k) => !Object.keys(k).some((n) => CHANNELS[n]);
// a key's curve of a joint (its ease, handles): taken out (none left: no curve at all)
function dropCurve(k, name) {
  if (!k.curve?.[name]) return;
  delete k.curve[name];
  if (!Object.keys(k.curve).length) delete k.curve;
}
/** Joint `name`'s key in key i, moved to time `at` (the rest of key i stays where it is). */
export function moveChannelKey(name, i, at) {
  const mv = ed.scene, from = mv.keys[i];
  if (!from || from[name] === undefined) return;
  at = Math.max(0, Math.min(mv.loop - 0.01, r3(at)));
  if (Math.abs(at - from.at) < 0.005) return;
  change(`${name}: its key to ${at} s`, (s) => {
    const k = s.keys[i], v = k[name], curve = k.curve?.[name];
    delete k[name];
    dropCurve(k, name);
    if (setsNothing(k)) s.keys.splice(i, 1);
    let to = keyAtTime(s, at);
    if (!to) { to = { at }; s.keys.push(to); }
    to[name] = v;
    if (curve) (to.curve ??= {})[name] = curve;   // (its curve goes with it)
    M.key = sortKeys(s, to);
  });
}
/** A key of joint `name` alone at time `at` (as it is there now). */
export function addChannelKey(name, at) {
  const mv = ed.scene;
  at = Math.max(0, Math.min(mv.loop - 0.01, r3(at)));
  const v = roundCh(name, channelAt(mv, name, at));
  M.playing = false;
  change(`${name}: a key at ${at} s`, (s) => {
    let to = keyAtTime(s, at);
    if (!to) { to = { at }; s.keys.push(to); }
    to[name] ??= v;
    M.key = sortKeys(s, to);
  });
}
/** Joint `name` at time `at` is v (a pair: j 0 their right, 1 their left): in the key there, or a key of it alone. */
export function setChannelAt(name, j, v, at) {
  const mv = ed.scene;
  at = Math.max(0, Math.min(mv.loop - 0.01, r3(at)));
  const now = roundCh(name, channelAt(mv, name, at));
  M.playing = false;
  change(`${name} at ${at} s`, (s) => {
    ensureChannel(s, name);
    let to = keyAtTime(s, at);
    if (!to) { to = { at }; s.keys.push(to); }
    to[name] ??= now;
    if (j >= 0) to[name][j] = v; else to[name] = v;
    M.key = sortKeys(s, to);
  });
}
/** Joint `name` out of key i (it follows the keys around it there); the key goes if it sets nothing else. */
export function removeChannelKey(name, i) {
  const k = ed.scene.keys[i];
  if (!k || k[name] === undefined) return;
  change(`${name}: freed at ${k.at} s`, (s) => {
    delete s.keys[i][name];
    dropCurve(s.keys[i], name);
    if (setsNothing(s.keys[i])) { s.keys.splice(i, 1); M.key = null; }
  });
}
// ── a joint's curve (the :audio-waveform: Curves view): how it goes on from a key to the next, and a bezier's handles ──
const trackOf = (s, name) => s.keys.filter((k) => k[name] !== undefined).sort((a, b) => a.at - b.at);
// a ball joint's numbers go together (one joint, one way of going on): the shoulder's forward, out and twist
const curveGroup = (name) => { const c = CHANNELS[name], b = c && SKELETONS.body?.bones.find((x) => x.id === c.bone);
  return b?.ball ? Object.keys(CHANNELS).filter((n) => CHANNELS[n].bone === b.id && CHANNELS[n].turn) : [name]; };
// a key's handle of a joint ("in" | "out") as auto would have it, to start a bezier from (a pair: each side)
function autoHandle(ks, n, name, which, L) {
  const pair = CHANNELS[name].pair, hs = pair ? [0, 1].map((j) => handleOf(ks, n, name, j, which, L)) : [handleOf(ks, n, name, -1, which, L)];
  return [r3(hs[0][0]), pair ? hs.map(([, v]) => roundCh(name, v)) : roundCh(name, hs[0][1])];
}
// a key's curve of a joint, tidied: what's as it would be anyway (left: as the key before leaves; right: as the key
// says) goes, and handles only where that side is a bezier
function tidyCurve(s, k, name) {
  const c = k.curve?.[name];
  if (!c) return;
  if (c.ease !== undefined) { c.right ??= c.ease; delete c.ease; }   // (the old one-for-both: its leaving side)
  const ks = trackOf(s, name), n = ks.indexOf(k), prev = ks[(n - 1 + ks.length) % ks.length];
  if (c.right !== "bezier") delete c.out;
  if ((c.left ?? curveOf(prev, name)) !== "bezier") delete c.in;
  if (c.right === (k.ease ?? "smooth")) delete c.right;
  if (prev !== k && c.left === curveOf(prev, name)) delete c.left;
  if (!Object.keys(c).length) dropCurve(k, name);
}
/**
 * Joint `name` at key i: how it leaves (side "right"), arrives (side "left"), or both: hold (leaving only), linear,
 * smooth, auto, bezier (that side's handle, as auto would have it, to drag).
 */
export function setChannelCurve(name0, i, ease, side = "both") {
  if (ed.scene.keys[i]?.[name0] === undefined) return;
  const what = side === "left" ? "arrives" : side === "right" ? "leaves" : "goes";
  change(`${name0}: ${what} ${ease} at ${ed.scene.keys[i].at} s`, (s) => {
    for (const name of curveGroup(name0)) {
      const k = s.keys[i];
      if (k[name] === undefined) continue;
      const ks = trackOf(s, name), n = ks.indexOf(k), L = s.loop || 2;
      const c = (k.curve ??= {})[name] ??= {};
      if (c.ease !== undefined) { c.right ??= c.ease; delete c.ease; }
      if (side !== "left") { c.right = ease; if (ease === "bezier") c.out ??= autoHandle(ks, n, name, "out", L); }
      if (side !== "right" && ease !== "hold") { c.left = ease; if (ease === "bezier") c.in ??= autoHandle(ks, n, name, "in", L); }
      tidyCurve(s, k, name);
    }
  });
}
/** Every key of joint `name`: both sides ease. */
export function setChannelCurveAll(name0, ease) {
  change(`${name0}: ${ease} at every key`, (s) => {
    for (const name of curveGroup(name0)) {
      const ks = trackOf(s, name), L = s.loop || 2;
      ks.forEach((k, n) => {
        const c = (k.curve ??= {})[name] ??= {};
        delete c.ease;
        c.right = ease;
        if (ease !== "hold") c.left = ease; else delete c.left;
        if (ease === "bezier") { c.out ??= autoHandle(ks, n, name, "out", L); c.in ??= autoHandle(ks, n, name, "in", L); }
      });
      for (const k of ks) tidyCurve(s, k, name);
    }
  });
}
/** A bezier's handle of joint `name` at key i: which "in" | "out", side j (−1: not a pair), to [seconds, value] from the key. */
export function setChannelHandle(name, i, which, j, [dt, dv]) {
  change(`${name}: a handle at ${ed.scene.keys[i].at} s`, (s) => {
    const c = (s.keys[i].curve ??= {})[name] ??= {}, pair = CHANNELS[name].pair;
    const old = c[which] || [0, pair ? [0, 0] : 0];
    const v = pair ? [...(Array.isArray(old[1]) ? old[1] : [old[1], old[1]])] : dv;
    if (pair) v[j] = roundCh(name, dv);
    c[which] = [r3(dt), pair ? v : roundCh(name, dv)];
  });
}
export function setMoveKeyAt(at) {
  editMoveKey((k) => { k.at = Math.max(0, Math.min(ed.scene.loop - 0.01, r3(at))); }, `key ${M.key + 1} moved to ${r3(at)} s`);
}
/** ⧉ copy to the playhead (or a quarter of the loop later), ⇋ mirror (right :arrow-left-right: left), :trash: delete. */
export function moveKeyOp(op) {
  const i = M.key, mv = ed.scene;
  if (i === null || !mv.keys[i]) return;
  if (op === "del") { M.key = null; return change(`deleted key ${i + 1}`, (s) => { s.keys.splice(i, 1); }); }
  if (op === "mirror") return editMoveKey((k) => {
    for (const name of Object.keys(k)) { if (CHANNELS[name]?.pair) k[name] = [k[name][1], k[name][0]]; else if (CHANNELS[name]?.flip) k[name] = -k[name]; }
    for (const [name, c] of Object.entries(k.curve || {})) for (const w of ["in", "out"]) {
      if (!c[w]) continue;
      if (CHANNELS[name]?.pair && Array.isArray(c[w][1])) c[w][1] = [c[w][1][1], c[w][1][0]];
      else if (CHANNELS[name]?.flip) c[w][1] = -c[w][1];
    }
  }, `mirrored key ${i + 1}`);
  if (op === "copy") {
    let tt = M.t;
    if (Math.abs(tt - mv.keys[i].at) < 0.05) tt = (mv.keys[i].at + mv.loop / 4) % mv.loop;
    const c = { ...clone(mv.keys[i]), at: r3(tt) };
    change(`copied key ${i + 1} to ${c.at} s`, (s) => { s.keys.push(c); M.key = sortKeys(s, s.keys.at(-1)); });
  }
}
/** One round's length: the keys stretch with it. */
export function setMoveLoop(L) {
  L = Math.max(0.2, Math.min(60, L || ed.scene.loop));
  const f = L / ed.scene.loop;
  change(`loop ${r3(L)} s`, (s) => { for (const k of s.keys) k.at = r3(k.at * f); s.loop = r3(L); });
  M.t = Math.min(M.t * f, L);
}
/** How the picked key goes on to the next: "smooth" (the default), "linear" (steady), "hold" (stays, then jumps). */
export function setMoveKeyEase(ease) {
  editMoveKey((k) => { if (!ease || ease === "smooth") delete k.ease; else k.ease = ease; }, `key ${M.key + 1}: ${ease || "smooth"}`);
}
/** Waves: a sway added on top of the keys ({ joint, amp: degrees (a pair: [their right, their left]), period: s, phase: 0 … 1 }). */
export function addMoveWave(joint = "head.turn") {
  const c = CHANNELS[joint];
  change(`a wave on ${joint}`, (s) => { (s.waves ??= []).push({ joint, amp: c?.pair ? [10, 10] : 10, period: s.loop || 2 }); });
}
export function setMoveWave(i, patch) {
  change(`wave ${i + 1}`, (s) => {
    const w = s.waves[i];
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "" || (k === "phase" && !v)) delete w[k]; else w[k] = v; }
    if (patch.joint) { const pair = CHANNELS[patch.joint]?.pair, a = [].concat(w.amp); w.amp = pair ? [a[0], a[1] ?? a[0]] : a[0]; }
  });
}
export function removeMoveWave(i) {
  change(`took out wave ${i + 1}`, (s) => { s.waves.splice(i, 1); if (!s.waves.length) delete s.waves; });
}
/** What they hold doing it (a book…: engine/characters/character.js HOLDS). */
export function toggleMoveHold(name, on) {
  change(`${on ? "holds" : "lets go of"} the ${name}`, (s) => {
    const h = new Set(s.holds || []);
    if (on) h.add(name); else h.delete(name);
    if (h.size) s.holds = [...h]; else delete s.holds;
  });
}

/** A top-level setting of the scene (label, about…). */
/** The file's badge: { emoji } | { icon } | {} (none: its kind's icon). Its older emoji goes. */
