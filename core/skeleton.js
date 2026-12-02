// A skeleton as data (engine/content/skeletons/, guide: its README.md): bones, each on a parent, at a point, with the
// ways it can turn or move ("axes", in friendly numbers: degrees, + = raise / bend; metres for a move); pairs (arms,
// legs) are one bone twice, [their right, their left]. And the poses it rests in (standing, sitting, lying).
// An animation (engine/content/moves/) moves its "channels": "shoulder.forward", "head.nod", "body.up"…
// No three.js here: the editor's panels and the registry read it too.

const cache = new WeakMap();
/**
 * Every channel of skeleton sk, by name ("bone.axis"): { bone, axis, pair, label, min, max, step, add, loop, turn | move
 * (the x / y / z it sets), k (sign), mirror (× their side: −1 right, +1 left), at (the bone's rest spot on that axis),
 * flip (a one-off joint that turns the other way in a mirror: head turn, waist twist…) }.
 */
export function channelsOf(sk) {
  if (!sk) return {};
  let out = cache.get(sk);
  if (out) return out;
  out = {};
  for (const b of sk.bones) {
    for (const [axis, a] of Object.entries(b.axes || {})) {
      const xyz = a.turn || a.move;
      out[`${b.id}.${axis}`] = {
        ...a, bone: b.id, axis, pair: !!b.pair, boneLabel: b.label || b.id, k: a.k ?? 1, step: a.step ?? (a.move ? 0.01 : 1),
        at: a.move ? (b.at || [0, 0, 0])["xyz".indexOf(xyz)] : 0,
        flip: !b.pair && (a.turn === "y" || a.turn === "z" || a.move === "x"),
      };
    }
  }
  cache.set(sk, out);
  return out;
}
/**
 * A joint that goes all the way round (its axis says loop: true): an angle in (−180, 180], so 181 is −179.
 */
export const wrapAngle = (x) => x - 360 * Math.ceil((x - 180) / 360);
/** From a towards b by f (0…1); round the loop: the short way (179 → −179 is 2°, not 358°). */
export const toward = (a, b, f, loop = false) => (loop ? wrapAngle(a + wrapAngle(b - a) * f) : a + (b - a) * f);
/** A whole pose of skeleton sk resting in `pose` ("stand", "chair"…; the others start from "stand"): every channel. */
export function restPose(sk, pose = "stand") {
  const p = {};
  for (const [name, c] of Object.entries(channelsOf(sk))) p[name] = c.pair ? [0, 0] : 0;
  const put = (r) => { for (const [name, v] of Object.entries(r?.pose || {})) if (name in p) p[name] = Array.isArray(v) ? [...v] : v; };
  put(sk?.rest?.stand);
  if (pose !== "stand") put(sk?.rest?.[pose]);
  return p;
}
