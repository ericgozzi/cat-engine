// 👗 Dress: a top. How to edit: engine/content/wardrobe/README.md
export default {
  id: "dress", emoji: "👗", label: "Dress", sleeves: "short",
  hem: false,            // no band at the bottom of the top: the waist ribbon is in build()
  hidesTrousers: true,   // bare legs whatever the trousers (the legs of trousers/skirt.js)
  build({ torso, body, L, trim }, kit) {
    const { cyl, group, torsoRing } = kit;
    const c = L.topColor;
    torsoRing(torso, 0.045, trim, -0.06, 0.008);                                   // ribbon at the waist
    const skirt = group(body, 0, 0, 0);
    cyl(skirt, 0.19, 0.3, 0.36, c, 0, -0.36, 0, { seg: 28 });                      // the skirt
    cyl(skirt, 0.3, 0.305, 0.025, trim, 0, -0.36, 0, { seg: 28 });                 // hem
    return skirt;
  },
};
