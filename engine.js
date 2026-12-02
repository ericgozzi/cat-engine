// The Cat engine without any content (engine/index.js = this + the starter pack). Guide: engine/README.md
export * from "./registry.js";
export * from "./looks.js";
export * from "./core/kit.js";
export * from "./core/stage.js";
export * from "./core/mesh.js";
export * from "./core/parts.js";
export * from "./core/materials.js";
export * from "./core/nodes.js";
export { createPost, canFilter } from "./core/post.js";
export { FILTERS, FILTER_KINDS, FILTER_PROPS, newFilter, filterOf, filtersOf, filterTracks, drawOrder, forQuality, filterKeyed, filterProblems } from "./scene/filters.js";
export * from "./core/sun.js";
export * from "./core/badge.js";
// (the Character plugin's functions, as the engine said them before it was one: the editor uses them till its parts
// move into the plugin's frontend, roadmap phase 18; plugins.js first: their files get the engine's api)
import "./plugins.js";
export * from "./packages/character/lib/character.js";
export * from "./packages/character/lib/walker.js";
export { makeRig, twoBone, markSpring, springsOf, stepSprings } from "./packages/character/lib/rig.js";
export { groundProbe, targetPoint } from "./core/probe.js";
export { createSceneView, createIslandView } from "./scene/view.js";
export { loadScene } from "./scene/build.js";
export { createPlayer, withCast } from "./scene/player.js";
export { createProps } from "./scene/props.js";
export { animator, animationsOf, defaultAnimation, animationLength, playAnimation, STILL } from "./scene/animations.js";
export { buildRooms, WALL_STYLE } from "./scene/rooms.js";
export { LIGHTING, CAMERA_FOV, CAMERA_SETTINGS, applyCamera, releaseCamera, LIGHT_TYPES, LIGHT_DEFAULTS, lightType, lightingOf, createLighting, buildLights, setLight, shadowedLights, areaLightsReady, camerasOf, mainCamera, cutAt, cameraPose, cameraAt, poseTrack, filtersAt } from "./scene/lighting.js";
export { reusePool } from "./scene/reuse.js";
export { WEATHERS, SKY_KINDS, HDRIS, SKY_DEFAULTS, ENVIRONMENT_DEFAULTS, FOG_DEFAULTS, NIGHT_DEFAULTS, SHADOW_DEFAULTS, LAMPS_DEFAULTS, QUALITIES, LOOK_PRESETS, LOOK_PROPS, lookOf, lookAt, lookTracks, lookValue, lampsOf, presetPatch, presetFrom, paintSky, paintedSkyColor, physicalSkyColors } from "./scene/look.js";
export { createEnvironment, loadHDRI, hdriURL } from "./scene/environment.js";
export { TIMELINE_PROPS, restOf, thingTracks, timelineTime, timelineCamera, timelineRoutine, timelinePlayer, personSteps, clipTarget, valueAt, trackFor, localTrack, castStart, EASES, EASE_KINDS, easeOf, eased, isEase, cubicBezier, markersOf, momentOf } from "./scene/timeline.js";
export { SCRIPT_NODES, SCRIPT_GROUPS, boxesFor, nodeSettings, fill, refsOf, inputsOf, inputValues, outsOf, insOf, endingsOf, missingFields, validateScript, runScript, scriptToJs, seededRandom, clothesOf } from "./scene/script.js";
export { FORMAT as SCENE_FORMAT, resolveScene, validateScene, upgradeScene, walkGraph, roomAt, placer, reframe, splitStays, walkRoute, stayGaps } from "./scene/data.js";
export { outlineOf, heightsOf, groundHeight, buildTerrain, PRESET_SIZE as GROUND_SIZES } from "./scene/ground.js";
export { buildAsset, buildLayout, buildGround, buildScene, paramsOf, paramsDef, routineOf, tickLocals, motions, npc, toData as stepToData, SPEED } from "./scene/kit.js";
// the toolkits the content's code gets as `kit` (a wardrobe item's, an island's / asset's)
export * as wardrobeKit from "./packages/character/lib/wardrobe-kit.js";
export * as islandKit from "./scene/kit.js";
export * as sceneKit from "./scene/kit.js";
