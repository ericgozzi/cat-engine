// The starter pack: everyone's skeleton (skeletons/), 23 animals and their clothes (wardrobe/), the animations made
// as key poses (moves/), the asset library (assets/: scenery, furniture, things worn), its shared meshes and the materials things are made of
// (materials/). Importing this file registers it all
// (engine/registry.js); engine/index.js does, so a project that imports the engine gets it. Add your own on top with
// register(…), same id = yours wins. No three.js here.
import { register } from "../registry.js";
import * as W from "./wardrobe/index.js";
import { SKELETON_LIST } from "./skeletons/index.js";
import { MOVE_LIST } from "./moves/index.js";
import { LIBRARY } from "./assets/index.js";
import { MESH_LIST } from "./assets/meshes/index.js";
import { MATERIAL_LIST } from "./materials/index.js";

register({
  wardrobe: {
    animals: W.ANIMALS, tops: W.TOPS, trousers: W.TROUSERS, hats: W.HATS, extras: W.EXTRAS,
    topColors: W.TOP_COLORS, pantsColors: W.PANTS_COLORS, extraFurs: W.EXTRA_FURS,
  },
  skeletons: SKELETON_LIST,
  moves: MOVE_LIST,
  assets: LIBRARY,
  meshes: MESH_LIST,
  materials: MATERIAL_LIST,
  // anyone whose look isn't filled in: a black cat in a blue hoodie
  defaultLook: { animal: "cat", fur: "#45444A", top: "hoodie", topColor: "#3D6FC4", pants: "straight", pantsColor: "#5A6170", hat: "none", acc: "none" },
});
