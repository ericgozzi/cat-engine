// 🩳 Shorts: trousers. How to edit: engine/content/wardrobe/README.md
export default {
  id: "shorts", emoji: "🩳", label: "Shorts",
  leg({ knee, L, paw, bare }, kit) {
    const { cyl, shade } = kit;
    const pc = L.pantsColor;
    // shorts
    cyl(knee, 0.092, 0.092, 0.05, shade(pc, 0.85), 0, -0.03, 0, { seg: 14 });   // shorts hem
    bare();
  },
};
