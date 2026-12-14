// 🕶️ Sunglasses: an extra. How to edit: engine/content/wardrobe/README.md
import { frames } from "./glasses.js";

export default {
  id: "sunnies", emoji: "🕶️", label: "Sunglasses", slot: "eyes",
  build(at, kit) {
    frames(at, kit, true); // the glasses' frames, with dark lenses
  },
};
