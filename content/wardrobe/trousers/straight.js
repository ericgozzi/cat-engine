// 👖 Trousers: trousers. How to edit: engine/content/wardrobe/README.md
export default {
  id: "straight", emoji: "👖", label: "Trousers",
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl } = kit;
    const pc = L.pantsColor;
    cyl(knee, 0.088, 0.095, SHIN - 0.08, pc, 0, -SHIN + 0.08, 0, { seg: 14 });
  },
};
