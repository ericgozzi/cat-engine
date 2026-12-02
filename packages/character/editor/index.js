// 🐱 Characters' frontend (docs/plugins.md, "The editor's side"): what the Characters plugin puts in the editor. For
// two kinds of file: Character (them, dressed, in a pose, in the editor's 3D view; their look in the inspector, the
// wardrobe in the library) and Animation (its own view: a character doing it, its keys and curves; its inspector, its
// keys in the outliner, the others in the library). Next: people in scenes (roadmap phase 18).
import { M } from "./moves.js";
import { setEditor } from "./ed.js";
import { MOVE_LIST, register } from "../lib/engine.js";
import { POSES, pose, characterScene } from "./poses.js";

export default {
  id: "character",
  setup: (ed) => setEditor(ed),
  contributes: {
    doc: [{
      id: "character", label: "Character", icon: "cat", folder: "characters",
      tip: "The characters: the cast, and anyone a scene has as a local",
      asScene: characterScene, viewKey: () => pose.value, viewNote: () => POSES[pose.value]?.label || "",   // (shown in the editor's 3D view: them in the pose in use)
      inspector: () => import("./CharacterProps.vue"),
      outliner: () => import("./CharacterPoses.vue"),
      library: () => import("./Wardrobe.vue"), libraryTip: "The wardrobe", find: "something to wear…", libraryHint: "Click one: they wear it (again: they take it off)",
      workspaces: [{ id: "character", label: "Character", icon: "cat", tip: "Their look: animal, clothes, colours; in a pose" }],
      first: (ed) => ed.files("characters")[0]?.file || null,
      opened: (ed) => { ed.playing = true; },   // (someone: shown alive)
      tabState: { get: () => pose.value, set: (x) => { if (x) pose.value = x; } },
      live: (d, ed) => register({ characters: [d], ...(ed.cast.some((c) => c.id === d.id) ? { cast: { [d.id]: { look: d.look || {}, ...(d.book ? { book: d.book } : {}) } } } : {}) }),
    }, {
      id: "move", label: "Animation", icon: "person", folder: "moves",
      tip: "The animations: how they move when they do something (cheer, dance…)",
      view: () => import("./MovesView.vue"),
      inspector: () => import("./MoveProps.vue"),
      outliner: () => import("./MoveKeys.vue"),
      library: () => import("./MoveLibrary.vue"), libraryTip: "The other animations",
      workspaces: [{ id: "move", label: "Animation", icon: "person", tip: "Its keys and curves" }],
      first: (ed) => (MOVE_LIST[0] ? ed.fileOf("moves", MOVE_LIST[0].id) : null),
      opened: () => { M.key = null; M.t = 0; M.playing = true; },
      tabState: { get: () => ({ key: M.key, t: M.t }), set: (x) => { if (x) { M.key = x.key; M.t = x.t; } } },
      live: (d) => register({ moves: [{ ...d, keys: [...(d.keys || [])].sort((a, b) => a.at - b.at) }] }),   // (the edited animation: what the engine plays)
      fix: (scene) => { if (M.key !== null && !scene.keys?.[M.key]) M.key = null; },   // (a key undone: not picked)
    }],
  },
};
