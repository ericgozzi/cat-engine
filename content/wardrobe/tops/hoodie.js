// 🧥 Hoodie: a top. How to edit: engine/content/wardrobe/README.md
export default {
  id: "hoodie", emoji: "🧥", label: "Hoodie", sleeves: "long",
  collar: [0.075, 0.03], // a thicker collar: the hood (radius, thickness)
  build({ torso, body, L, trim }, kit) {
    const { rod, sphere, lum } = kit;
    for (const s of [-1, 1]) {  // drawstrings with little knobs
      const sc = lum(L.topColor) > 0.85 ? "#8A8F96" : "#F4F1E8";
      rod(torso, [s * 0.03, 0.41, 0.1], [s * 0.04, 0.27, 0.115], 0.008, sc);
      sphere(torso, 0.016, sc, s * 0.04, 0.255, 0.115, { seg: 8 });
    }
  },
};
