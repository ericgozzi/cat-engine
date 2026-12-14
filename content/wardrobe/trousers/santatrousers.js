// 👢 Santa's trousers: trousers. Baggy trousers tucked into black boots with white fur on top. How to edit: engine/content/wardrobe/README.md
export default {
  id: "santatrousers", emoji: "👢", label: "Santa's trousers", fun: true, set: "xmas",
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl, INK } = kit;
    cyl(knee, 0.092, 0.1, SHIN - 0.17, L.pantsColor, 0, -SHIN + 0.17, 0, { seg: 14 });
    cyl(knee, 0.08, 0.085, 0.18, INK, 0, -SHIN - 0.005, 0.005, { seg: 14 });   // the boot
    cyl(knee, 0.098, 0.098, 0.045, "#FBF8F2", 0, -SHIN + 0.155, 0.005, { seg: 14 });   // its fur
  },
};
