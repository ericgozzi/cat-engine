// Who plays a loaded scene's routine: the people on an island of a world (world.load(…).enact). They follow the scene's
// steps as they do in scene/view.js (a climb, a swim, the things they carry), inside the scene, wherever it was put.
import { service } from "../core/plugins.js";
// (someone: the Character plugin's people service; none: nobody drawn)
const P = () => service("people");
const buildCharacter = (...a) => P()?.buildCharacter(...a) ?? null, disposeCharacter = (c) => c && P()?.disposeCharacter(c);
const makeWalker = (...a) => P()?.makeWalker(...a), startWalker = (...a) => P()?.startWalker(...a), stepWalker = (...a) => P()?.stepWalker(...a), addProps = (...a) => P()?.addProps(...a);
import { lookKey, normalizeLook } from "../looks.js";
import { routineOf } from "./kit.js";
import { trackFor } from "./timeline.js";

// one number per name, 0 … 1 (their place in a shared routine)
const seedOf = (kind) => { let h = 7; for (const ch of String(kind)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return (h % 1000) / 1000; };

/** A scene's cast. scene: loadScene's, def: its file's object. → { set([{ kind, look }]), tick(t, dt) → who, people, dispose() } */
export function makeCast(scene, def) {
  let people = [];
  const who = {};
  const dispose = () => {
    for (const p of people) { p.c.root.parent?.remove(p.c.root); disposeCharacter(p.c); }
    people = [];
  };
  let key = "";
  return {
    get people() { return people.map((p) => p.kind); },
    /** Who's there now. The same people as before: nothing changes, they go on where they are. */
    set(list = []) {
      const looks = list.map(({ kind, look }) => `${kind}:${lookKey(normalizeLook(look, kind))}`).join();
      if (looks === key) return;
      key = looks;
      dispose();
      const solo = list.length < 2;
      if (!P()) { people = []; return; }   // (no Character plugin: nobody)
      people = list.map(({ kind, look }, n) => {
        const c = buildCharacter(scene.root, kind, normalizeLook(look, kind));
        const p = Object.assign(makeWalker(c, { seed: seedOf(kind), extra: addProps(c) }), { n, kind });
        const steps = routineOf(def, { n, solo });
        // (the second one is somewhere else in the same routine, unless they have steps of their own)
        startWalker(p, steps, n && !def.steps2 && !trackFor(def.timeline, "cast:1") && steps.length > 2 ? Math.floor(steps.length / 2) : 0);
        return p;
      });
    },
    /** One frame. → what the scene's own things need to know about them (who.swing: someone's on the swing) */
    tick(t, dt) {
      who.swing = false;
      for (const p of people) if (stepWalker(p, t, dt, { props: def.props }).act === "swing") who.swing = true;
      return who;
    },
    dispose() { dispose(); key = ""; },
  };
}
