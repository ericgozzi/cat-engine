// An animation being edited (:music: Moves): what the animation view and the panels share. key: the picked key (its number
// in the file's keys, by time), joint: the picked bone ("shoulder"…), t: the playhead (seconds), playing, speed (¼, ½,
// 1), animal: who shows it, now: where the playhead is this frame (playing, or at the picked key).
// live.work: an unsaved version (a slider, a ring, a curve point being dragged) the view, the panel and the curve all
// show instead of the file's, until it's let go.
// shown: every joint's number as they show it now (the playhead, live.work): what the panels read, so a ring dragged
// on them, a slider, a point on the curve or the playhead running are the same numbers everywhere.
import { reactive, shallowReactive, computed } from "vue";
import { playMove, basePose, channelOf } from "../lib/character.js";
import { CHANNELS } from "../lib/engine.js";
import { ed } from "./ed.js";
const clone = (x) => JSON.parse(JSON.stringify(x));

export const M = reactive({ key: null, joint: null, t: 0, playing: true, speed: 1, animal: "cat", now: 0 });
export const live = shallowReactive({ work: null });

// the file's version, its keys in time order (a fresh object per change: the player keeps its tracks per object)
const saved = computed(() => {
  if (ed.doc !== "move" || !ed.scene?.keys) return null;
  const mv = clone(ed.scene);
  mv.keys.sort((a, b) => a.at - b.at);
  return mv;
});
/** What plays: the dragged version, or the file's. */
export const playing = () => live.work || saved.value;
export const shown = computed(() => {
  const mv = playing();
  if (!mv) return {};
  const base = basePose(mv.pose || "stand"), p = playMove(mv, basePose(mv.pose || "stand"), M.now, 0), out = {};
  for (const name of Object.keys(CHANNELS)) out[name] = channelOf(p, name, base);
  return out;
});
/** A working copy of the file with joints set at time `at` (in the key there, or a new one): [name, j (a pair: 0 their
 * right, 1 their left; else −1), value], to show live. */
export function draftAt(at, sets) {
  const work = clone(ed.scene);
  let k = work.keys.find((x) => Math.abs(x.at - at) < 0.005);
  if (!k) work.keys.push((k = { at }));
  work.keys.sort((a, b) => a.at - b.at);
  for (const [name, j, v] of sets) {
    if (k[name] === undefined) k[name] = clone(shown.value[name]);
    if (j >= 0) k[name][j] = v; else k[name] = v;
  }
  return work;
}
