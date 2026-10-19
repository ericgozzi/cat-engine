// 👔 Shirt: a top. How to edit: engine/content/wardrobe/README.md
export default {
  id: "shirt", emoji: "👔", label: "Shirt", sleeves: "long",
  build({ torso, body, L, trim }, kit) {
    const { box, shade, lum, collarPoints, buttons } = kit;
    const c = L.topColor;
    collarPoints(shade(c, 0.92));
    box(torso, 0.014, 0.34, 0.006, shade(c, 0.88), 0, -0.02, 0.111, { r: 0 });   // placket
    buttons(4, lum(c) > 0.7 ? "#8A8F96" : "#F4F1E8", 0.04, 0.085);
  },
};
