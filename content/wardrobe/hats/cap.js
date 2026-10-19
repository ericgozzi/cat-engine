// 🧢 Cap: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "cap", emoji: "🧢", label: "Cap",
  build({ g, L, y }, kit) {
    const { cyl, ball, shade, dome } = kit;
    const c = L.topColor;
    dome(0.176, c, -0.12);
    const brim = cyl(g, 0.12, 0.12, 0.014, shade(c, 0.85), 0, -0.1, 0.15, { seg: 20 });
    brim.scale.z = 0.8; brim.rotation.x = 0.12;
    ball(g, 0.016, shade(c, 0.85), 0, 0.045, 0);
  },
};
