// ✏️ Skinny: trousers. How to edit: engine/content/wardrobe/README.md
export default {
  id: "skinny", emoji: "✏️", label: "Skinny",
  thin: true, // slimmer thighs
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl } = kit;
    const pc = L.pantsColor;
    cyl(knee, 0.072, 0.062, SHIN - 0.08, pc, 0, -SHIN + 0.08, 0, { seg: 14 });
  },
};
