// 🐱 Characters' frontend (docs/plugins.md, "The editor's side"): what the Characters plugin puts in the editor. For
// now the Animation kind of file (its view: a character doing it, its keys and curves; its inspector, its keys in the
// outliner, the others in the library). Next: the Character kind of file, and people in scenes (roadmap phase 18).
import { M } from "./moves.js";
import { setEditor } from "./ed.js";
import { MOVE_LIST, register } from "../lib/engine.js";

export default {
  id: "character",
  setup: (ed) => setEditor(ed),
  contributes: {
    doc: [{
      id: "move", label: "Animation", icon: "person", folder: "moves",
      tip: "The animations: how they move when they do something (cheer, dance…)",
      view: () => import("./MovesView.vue"),
      inspector: () => import("./MoveProps.vue"),
      outliner: () => import("./MoveKeys.vue"),
      library: () => import("./MoveLibrary.vue"),
      workspaces: [{ id: "move", label: "Animation", icon: "person", tip: "Its keys and curves" }],
      first: (ed) => (MOVE_LIST[0] ? ed.fileOf("moves", MOVE_LIST[0].id) : null),
      opened: () => { M.key = null; M.t = 0; M.playing = true; },
      tabState: { get: () => ({ key: M.key, t: M.t }), set: (x) => { if (x) { M.key = x.key; M.t = x.t; } } },
      live: (d) => register({ moves: [{ ...d, keys: [...(d.keys || [])].sort((a, b) => a.at - b.at) }] }),   // (the edited animation: what the engine plays)
      fix: (scene) => { if (M.key !== null && !scene.keys?.[M.key]) M.key = null; },   // (a key undone: not picked)
    }],
  },
};
