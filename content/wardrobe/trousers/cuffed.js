// 🧵 Rolled-up: trousers. How to edit: engine/content/wardrobe/README.md
export default {
  id: "cuffed", emoji: "🧵", label: "Rolled-up",
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl, mix } = kit;
    const pc = L.pantsColor;
    cyl(knee, 0.088, 0.092, SHIN - 0.2, pc, 0, -SHIN + 0.2, 0, { seg: 14 });
    cyl(knee, 0.1, 0.1, 0.06, mix(pc, "#FFFFFF", 0.3), 0, -SHIN + 0.17, 0, { seg: 14 });   // the roll
    cyl(knee, 0.05, 0.055, 0.12, paw, 0, -SHIN + 0.06, 0, { seg: 12 });                     // ankle
  },
};
