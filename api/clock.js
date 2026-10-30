// The world's clock: time that only moves when the world ticks, and changes that take a while (a lamp dimming, a
// thing sliding, the sun going down). A change has a key: a new one with the same key takes over, and the old one's
// promise fails with Interrupted, so whatever was waiting for it (a story: await, await, await) stops there.
// Nobody waiting? Then nothing is said (no "unhandled rejection").

/** What an action's promise fails with when a newer one takes over. */
export class Interrupted extends Error {
  constructor(what) { super(`${what}: something newer took over`); this.name = "Interrupted"; }
}
/** A promise that fails quietly if nobody waits for it: → [promise, resolve, reject] */
export function quietly() {
  let resolve, reject;
  const p = new Promise((a, b) => { resolve = a; reject = b; });
  p.catch(() => {});
  return [p, resolve, reject];
}

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
/** a pop: past the end a little, and back (things popping in) */
export const pop = (x) => 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);

export function createClock() {
  const running = new Map(), waits = new Set(), frames = new Set();
  let now = 0;
  const clock = {
    get now() { return now; },
    /** step(k) with k going 0 → 1 (eased: curve) over `over` seconds; over 0: at once. → a promise, done at the end. */
    change(key, over, step, curve = ease) {
      clock.cancel(key);
      if (!(over > 0)) { step(1); return Promise.resolve(true); }
      const [p, resolve, reject] = quietly();
      running.set(key, { start: now, over, step, curve, resolve, reject });
      return p;
    },
    /** stop a change where it is (its promise fails: Interrupted) */
    cancel(key) { running.get(key)?.reject(new Interrupted(key)); running.delete(key); },
    /** → a promise, after `seconds` of the world's time */
    wait(seconds) { return new Promise((resolve) => waits.add({ at: now + Math.max(0, seconds), resolve })); },
    /** fn(dt, t) every frame → stop() */
    every(fn) { frames.add(fn); return () => frames.delete(fn); },
    tick(dt) {
      now += dt;
      for (const [key, c] of running) {
        const k = Math.min(1, (now - c.start) / c.over);
        c.step(c.curve(k));
        if (k >= 1) { running.delete(key); c.resolve(true); }
      }
      for (const w of waits) if (now >= w.at) { waits.delete(w); w.resolve(true); }
      for (const fn of frames) fn(dt, now);
    },
    clear() { for (const [key, c] of running) c.reject(new Interrupted(key)); running.clear(); waits.clear(); frames.clear(); },
  };
  return clock;
}
