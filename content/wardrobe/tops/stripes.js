// ⚓ Stripes: a top. How to edit: engine/content/wardrobe/README.md
export default {
  id: "stripes", emoji: "⚓", label: "Stripes", sleeves: "long",
  build({ torso, body, L, trim }, kit) {
    const { torsoRing, stripeColor } = kit;
    const c = L.topColor;
    for (const y of [0.06, 0.135, 0.21, 0.285]) torsoRing(torso, 0.03, stripeColor(c), y);
  },
  // the stripes go round the sleeves too (called once per arm)
  sleeve({ shoulder, elbow, L }, kit) {
    const { cyl, stripeColor } = kit;
    for (const [g, y] of [[shoulder, -0.1], [shoulder, -0.19], [elbow, -0.05], [elbow, -0.13]]) {
      cyl(g, 0.058, 0.058, 0.025, stripeColor(L.topColor), 0, y, 0, { seg: 12, shadow: false });
    }
  },
};
