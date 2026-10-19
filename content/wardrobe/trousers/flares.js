// 🕺 Flares: trousers. How to edit: engine/content/wardrobe/README.md
export default {
  id: "flares", emoji: "🕺", label: "Flares",
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl } = kit;
    const pc = L.pantsColor;
    cyl(knee, 0.088, 0.155, SHIN - 0.08, pc, 0, -SHIN + 0.08, 0, { seg: 16 });
  },
};
