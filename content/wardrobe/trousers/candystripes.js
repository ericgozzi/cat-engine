// 🍬 Candy-cane trousers: trousers. Wide stripes that wind round the leg, like a candy cane. How to edit: engine/content/wardrobe/README.md
export default {
  id: "candystripes", emoji: "🍬", label: "Candy-cane trousers", fun: true, set: "xmas",
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl, lum } = kit;
    const pc = L.pantsColor, st = lum(pc) > 0.7 ? "#D2453A" : "#FBF8F2";
    cyl(knee, 0.088, 0.095, SHIN - 0.08, pc, 0, -SHIN + 0.08, 0, { seg: 14 });
    for (let k = 0; k < 5; k++) {
      const r = 0.09 + k * 0.0012, s = cyl(knee, r + 0.002, r + 0.002, 0.03, st, 0, -0.06 - k * 0.075, 0, { seg: 14, shadow: false });
      s.rotation.x = 0.32;
    }
  },
};
