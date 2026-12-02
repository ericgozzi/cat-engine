// cat-engine/characters.js: the Characters plugin's functions, for a page or an app that builds someone itself (a
// portrait: buildCharacter, poseFor, applyPose…). The engine's main entry (index.js) doesn't load them: a page without
// people never downloads the rig (roadmap phase 18). Importing this loads the plugin, and its `people` service is there.
import "./plugins.js";   // (first: the plugin's files get the engine's api)
import { loadPlugin } from "./core/plugins.js";
export * from "./packages/character/lib/character.js";
export * from "./packages/character/lib/walker.js";
export { makeRig, twoBone, markSpring, springsOf, stepSprings } from "./packages/character/lib/rig.js";
export { buildModelCharacter, makeModelRig, loadModel, clipFor } from "./packages/character/lib/model.js";
export * as wardrobeKit from "./packages/character/lib/wardrobe-kit.js";
await loadPlugin("character");   // (registered: the core's people service, for what this page builds with the engine too)
