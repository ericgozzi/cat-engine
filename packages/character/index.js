// 🐱 Characters, a plugin of the Cat engine (roadmap phase 18; docs/plugins.md): people and animals, their rig (bones,
// springs, IK), poses and moves, walking their routes, models, the wardrobe. The core asks its `people` service where
// it needs someone (the people living in scenes, the cast, world.character); off, they stay in the files, not drawn.
// Its files import three.js and each other; the engine's things come in its api (lib/engine.js), never imported.
import { buildCharacter, disposeCharacter, poseFor, walkPose, blendPose, applyPose, showHolds } from "./lib/character.js";
import { makeWalker, startWalker, stepWalker, addProps } from "./lib/walker.js";
import { makeRig } from "./lib/rig.js";
import { buildModelCharacter, makeModelRig } from "./lib/model.js";

/** What the core asks for: someone built, posed, walking their route; a rig; a model. */
export const people = Object.freeze({ buildCharacter, disposeCharacter, poseFor, walkPose, blendPose, applyPose, showHolds, makeWalker, startWalker, stepWalker, addProps, makeRig, buildModelCharacter, makeModelRig });

export default { id: "character", label: "Characters", provides: { people } };
