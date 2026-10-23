// An asset's animations: each one a name and { length (seconds), loop (default true; false: it plays once), end ("hold":
// it stays as it ends, the default; "still": it goes back to how it was built), tracks (keys of its named parts and
// groups, like a scene's timeline: x, y, z, turnX…, scale (times its size), show), motions (what turns and sways on
// its own: spin, wave…, engine/scene/kit.js) }. Every asset can also be still: "still" (nothing moves).
// asset.default: the one it plays where it's placed, unless the place says otherwise (a layout line's anim). An
// asset of before (motions, no animations): its motions are one animation, "moving", that it plays.
import { thingTracks } from "./timeline.js";
import { motions } from "./kit.js";

export const STILL = "still";

/** Its animations by name ({} : it never moves). */
export function animationsOf(asset) {
  if (asset?.animations) return asset.animations;
  return asset?.motions?.length ? { moving: { loop: true, motions: asset.motions } } : {};
}
/** What it plays where it's placed (STILL: nothing). */
export function defaultAnimation(asset) {
  const all = animationsOf(asset), d = asset?.animations ? asset.default : "moving";
  return d && all[d] ? d : STILL;
}
/** How long one round of it is (seconds): its length, else its last key, else 2. */
export function animationLength(a) {
  if (a?.length) return a.length;
  const last = Math.max(0, ...(a?.tracks || []).flatMap((tr) => (tr.keys || []).map((k) => k[0])));
  return last || 2;
}

/**
 * The animations of one copy of an asset, built in g. → { play(name), tick(t, dark, who), name, done }
 * play(name): that one from its start (STILL, or a name it doesn't have: still; nothing: its default).
 * tick: every frame, with the scene's time. A loop goes with the scene's clock (copies with another phase move out
 * of step); a one-off from when it was played.
 */
export function animator(g, asset, name) {
  const all = animationsOf(asset);
  const find = (n) => g.getObjectByName(n);
  let cur = null, start = null;
  const api = {
    name: STILL,
    /** a one-off that has played to its end */
    done: false,
    play(n = defaultAnimation(asset)) {
      if (cur) { cur.things.reset(); cur.moves?.reset(); }
      const a = all[n] || null;
      api.name = a ? n : STILL;
      api.done = false;
      cur = a && { a, L: animationLength(a), things: thingTracks(a, find), moves: a.motions?.length ? motions(g, a.motions) : null };
      start = null;
      return api;
    },
    tick(t, dark, who) {
      if (!cur || api.done) return;
      start ??= t;
      const { a, L, things, moves } = cur;
      if (a.loop === false) {
        const local = t - start;
        if (local >= L) {
          if (a.end === "still") { things.reset(); moves?.reset(); } else { things.apply(L); moves?.(start + L, dark, who); }
          api.done = true;
          return;
        }
        things.apply(local);
        moves?.(t, dark, who);
        return;
      }
      things.apply(((t % L) + L) % L);
      moves?.(t, dark, who);
    },
  };
  return api.play(name ?? defaultAnimation(asset));
}

/** Play an animation of a placed thing (a scene's find("fridge"), or anything in it): → its animator, or null. */
export function playAnimation(o, name) {
  for (let x = o; x; x = x.parent) if (x.userData.animator) return x.userData.animator.play(name);
  return null;
}
