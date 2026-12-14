// 🤶 Mrs Claus: a top. A long dress with white fur at the collar, cuffs and hem, gold buttons and a frilly apron. How to edit: engine/content/wardrobe/README.md
export default {
  id: "mrsclaus", emoji: "🤶", label: "Mrs Claus dress", sleeves: "long", fun: true, set: "xmas",
  hem: false, hidesTrousers: true,
  build({ torso, body, L, trim }, kit) {
    const { PI, cyl, box, ball, group, torsoRing, buttons, INK } = kit;
    const c = L.topColor, fur = "#FBF8F2";
    torsoRing(torso, 0.035, fur, 0.385, 0.014);                                   // the fur collar
    buttons(3, "#E8B931", 0.1, 0.08);
    torsoRing(torso, 0.035, INK, -0.055, 0.01);                                   // the belt
    const skirt = group(body, 0, 0, 0);
    cyl(skirt, 0.19, 0.3, 0.37, c, 0, -0.38, 0, { seg: 28 });
    cyl(skirt, 0.31, 0.31, 0.05, fur, 0, -0.4, 0, { seg: 28 });
    const apron = group(skirt, 0, -0.2, 0.245);                                  // the apron, along the front of the skirt
    apron.rotation.x = -0.29;
    box(apron, 0.2, 0.26, 0.01, fur, 0, -0.13, 0, { r: 0.012 });
    for (let k = -4; k <= 4; k++) ball(apron, 0.016, fur, k * 0.024, -0.135, 0.004, 1, 0.8, 0.5, { shadow: false });   // its frill
    return skirt;
  },
  sleeve({ shoulder, elbow, L }, kit) {
    kit.cyl(elbow, 0.068, 0.068, 0.05, "#FBF8F2", 0, -0.215, 0, { seg: 14 });
  },
};
