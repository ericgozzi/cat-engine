// The plugins this engine comes with (roadmap phase 18; docs/plugins.md), registered once, wherever the engine is
// loaded from: loadScene and validateScene import this file, so a page, the editor and the tests all have them.
// The one place that names plugins: the core itself never imports one. (Later: a project's engine.config.json says
// which it uses, and a scene loads the ones its file needs.)
import { definePlugin, registerPlugin } from "./core/plugins.js";
import fences from "./packages/fences/index.js";

export const BUILTIN = [fences].map((p) => registerPlugin(definePlugin(p)));
