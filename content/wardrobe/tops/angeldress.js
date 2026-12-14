// 👼 Angel robe: a top. A long robe with bell sleeves, gold at the collar, the waist and the hem. How to edit: engine/content/wardrobe/README.md
export default {
  id: "angeldress", emoji: "👼", label: "Angel robe", sleeves: "long", fun: true, set: "xmas",
  hem: false, hidesTrousers: true,
  build({ torso, body, L, trim }, kit) {
    const { cyl, group, torsoRing } = kit;
    const c = L.topColor, g = ["#E8B931", "#E8B04B"].includes(c) ? "#FBF8F2" : "#E8B931";
    torsoRing(torso, 0.03, g, 0.385, 0.012);
    torsoRing(torso, 0.022, g, -0.05, 0.01);
    const skirt = group(body, 0, 0, 0);
    cyl(skirt, 0.19, 0.33, 0.44, c, 0, -0.46, 0, { seg: 30 });                 // down to the ankles
    cyl(skirt, 0.335, 0.335, 0.03, g, 0, -0.46, 0, { seg: 30 });
    return skirt;
  },
  sleeve({ shoulder, elbow, L }, kit) {
    const { cyl } = kit;
    const c = L.topColor, g = ["#E8B931", "#E8B04B"].includes(c) ? "#FBF8F2" : "#E8B931";
    cyl(elbow, 0.062, 0.1, 0.13, c, 0, -0.27, 0, { seg: 16 });                 // a bell sleeve
    cyl(elbow, 0.102, 0.102, 0.018, g, 0, -0.275, 0, { seg: 16, shadow: false });
  },
};
