// The plugins this engine comes with (roadmap phase 18; docs/plugins.md), registered once, wherever the engine is
// loaded from: loadScene and validateScene import this file, so a page, the editor and the tests all have them.
// The one place that names plugins: the core itself never imports one. (Later: a project's engine.config.json says
// which it uses, and a scene loads the ones its file needs.)
import "./plugin-api.js";   // (first: the plugins' files get the engine's api before they load)
import { definePlugin, registerPlugin, registerLater } from "./core/plugins.js";
import fences from "./packages/fences/index.js";
import roads from "./packages/roads/index.js";
import walking from "./packages/walking/index.js";
import stairs from "./packages/stairs/index.js";
import setups from "./packages/setups/index.js";

export const BUILTIN = [
  registerPlugin(definePlugin(fences)),
  registerPlugin(definePlugin(roads)),
  registerPlugin(definePlugin(walking)),
  registerPlugin(definePlugin(stairs)),
  registerPlugin(definePlugin(setups)),
  // (Characters: the rig, poses, walking… loaded when a scene has people, or when asked: readyFor, loadPlugins)
  registerLater({ id: "character", label: "Characters", provides: ["people"], load: () => import("./packages/character/index.js") }),
];
