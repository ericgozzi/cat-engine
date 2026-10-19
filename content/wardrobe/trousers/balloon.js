// 🎈 Baggy: trousers. How to edit: engine/content/wardrobe/README.md
export default {
  id: "balloon", emoji: "🎈", label: "Baggy",
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl } = kit;
    const pc = L.pantsColor;
    cyl(knee, 0.088, 0.125, SHIN - 0.16, pc, 0, -SHIN + 0.16, 0, { seg: 14 });   // balloon
    cyl(knee, 0.125, 0.075, 0.08, pc, 0, -SHIN + 0.08, 0, { seg: 14 });          // gathered cuff
  },
};
