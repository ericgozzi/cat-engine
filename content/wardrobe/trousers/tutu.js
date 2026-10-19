// 🩰 Tutu: trousers. How to edit: engine/content/wardrobe/README.md
export default {
  id: "tutu", emoji: "🩰", label: "Tutu", fun: true,
  thin: true, // slimmer thighs
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl } = kit;
    const pc = L.pantsColor;
    cyl(knee, 0.072, 0.062, SHIN - 0.08, pc, 0, -SHIN + 0.08, 0, { seg: 14 });
  },
  hips({ torso, body, L }, kit) {
    const { cyl, mix } = kit;
    const pc = L.pantsColor;
    const tutu = pc === "#F08DB0" ? "#FFFFFF" : "#F29BC4";
    cyl(body, 0.2, 0.34, 0.07, tutu, 0, -0.13, 0, { seg: 32 });
    cyl(body, 0.2, 0.31, 0.07, mix(tutu, "#FFFFFF", 0.3), 0, -0.085, 0, { seg: 32 });
    cyl(body, 0.19, 0.26, 0.06, mix(tutu, "#FFFFFF", 0.55), 0, -0.04, 0, { seg: 32 });
  },
};
