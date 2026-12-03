// world.timeline: a scene's timeline, played on a page. Where it is (its own seconds), playing or not, a part of it
// played (from, to: seconds or a marker's name), once, looped or back and forth, and waiting for a moment:
//   await world.timeline.reached("door opens");
//   await world.timeline.play({ from: "door opens", to: "inside" });     // (once: done when it gets there)
//   world.timeline.play({ from: 2, to: 6, loop: true, bounce: true });   // (back and forth, for ever)
// No three.js: the world ticks it; the timeline's things, the look and the camera's filters follow its time (people's
// clips don't: they walk on the world's clock, from the start).
import { quietly, Interrupted } from "./clock.js";
import { markersOf, momentOf } from "../scene/keys.js";

/** The playhead of a timeline (scene-format.md, "The timeline"; null: an empty one, 0 s long, that never plays). */
export function createPlayhead(tl) {
  const L = tl?.length > 0 ? tl.length : 0;
  const markers = markersOf(tl);
  let time = 0, playing = L > 0, dir = 1, ended = false;
  let range = { from: 0, to: L }, loop = tl?.loop !== false, bounce = false, turned = false;
  let done = null;   // (the play() being played: [promise, resolve, reject])
  const waits = new Set();   // reached(): { at, resolve }

  function where(x, what) {
    const at = momentOf(tl, x);
    if (at === null) {
      const names = markers.map((m) => `"${m.name}"`).join(", ");
      throw new Error(`world.timeline.${what}: there's no marker "${x}" (${names ? `its markers: ${names}` : "it has no markers: double-click the editor's ruler for one"})`);
    }
    return at === undefined ? undefined : Math.min(L, Math.max(0, at));
  }
  // the moments passed going from a to b (forwards: (a, b]; backwards: [b, a)): their waiters are let go
  function passed(a, b) {
    if (a === b) return;
    for (const w of [...waits]) if (a < b ? w.at > a && w.at <= b : w.at >= b && w.at < a) { waits.delete(w); w.resolve(true); }
  }
  function finish(at) {
    time = at; playing = false; ended = true;
    const d = done; done = null; d?.[1](true);
  }

  const head = {
    /** where it is: the timeline's seconds */
    get time() { return time; },
    get playing() { return playing; },
    /** it played to the end of what it was asked to (and stays there) */
    get ended() { return ended; },
    get length() { return L; },
    /** its time as the scene's parts take it: the end a hair before (a looping file's end isn't its start again) */
    get sceneTime() { return L ? Math.min(time, L - 1e-4) : 0; },
    /** its markers, in time order: [{ at, name }] */
    get markers() { return markers.map((m) => ({ ...m })); },
    /** a marker's seconds */
    at(name) { return where(name, "at"); },
    /**
     * Play: from (seconds or a marker; default: where it is, or the part's start if it's outside it) to (default: the
     * end); loop: round again (default: as the file says when neither is given, else no); bounce: there and back. From
     * after to: backwards. → a promise, done when it gets to the end (never, looping); a newer play() takes over (Interrupted).
     */
    play({ from, to, loop: lp, bounce: bn = false } = {}) {
      if (!L) return Promise.resolve(false);
      const a = where(from, "play"), b = where(to, "play");
      const whole = a === undefined && b === undefined;
      const start = a ?? time, end = b ?? L;
      dir = end < start ? -1 : 1;
      range = { from: Math.min(start, end), to: Math.max(start, end) };
      if (range.to - range.from < 1e-6) range = { from: 0, to: L };
      loop = lp ?? (whole ? tl?.loop !== false : false);
      bounce = !!bn; turned = false; ended = false;
      time = a !== undefined ? a : time < range.from || time > range.to || time === (dir > 0 ? range.to : range.from) ? (dir > 0 ? range.from : range.to) : time;
      playing = true;
      done?.[2](new Interrupted("world.timeline.play"));
      done = quietly();
      return done[0];
    },
    pause() { playing = false; },
    /** go on from where it is, as it was playing */
    resume() { if (L && !ended) playing = true; },
    /** put it at a moment (seconds or a marker), playing or not */
    seek(x) { const at = where(x, "seek"); if (at !== undefined) { time = at; ended = false; } },
    /** → a promise, when it gets to that moment (seconds or a marker) playing, either way */
    reached(x) {
      const at = where(x, "reached");
      return new Promise((resolve) => waits.add({ at, resolve }));
    },
    /** one frame: on by dt seconds */
    tick(dt) {
      if (!playing || !(dt > 0)) return;
      let left = dt;
      for (let n = 0; left > 1e-9 && n < 64; n++) {   // (an end, a bounce, a loop: in turn, in one frame)
        const edge = dir > 0 ? range.to : range.from, room = Math.abs(edge - time);
        if (left < room) { const next = time + dir * left; passed(time, next); time = next; return; }
        passed(time, edge); time = edge; left -= room;
        if (bounce && (!turned || loop)) { dir = -dir; turned = !turned; continue; }   // (there and back; looping: again)
        if (bounce) return finish(time);
        if (loop) { time = dir > 0 ? range.from : range.to; passed(time - dir * 1e-9, time); continue; }   // (round again: a marker at its start is passed too)
        return finish(time);
      }
    },
  };
  return head;
}
