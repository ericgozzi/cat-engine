// ❄️ Nordic jumper: a top. Knitted bands of snowflakes and little diamonds round the chest, the hem and the cuffs. How to edit: engine/content/wardrobe/README.md
export default {
  id: "fairisle", emoji: "❄️", label: "Nordic jumper", sleeves: "long", set: "xmas",
  build({ torso, body, L, trim }, kit) {
    const { torsoRing, onFront, lum, mix } = kit;
    const c = L.topColor, k1 = lum(c) > 0.7 ? "#A3242F" : "#F4F1E8", k2 = lum(c) > 0.7 ? "#1F6B4A" : mix(c, "#E8B931", 0.6);
    torsoRing(torso, 0.05, k1, 0.3, 0.007);                                       // the yoke
    torsoRing(torso, 0.012, k2, 0.312, 0.009);
    for (let k = -5; k <= 5; k++) onFront(k * 0.03, 0.325, 0.009, k % 2 ? k2 : c, 0.5);
    for (let k = -4; k <= 4; k++) onFront(k * 0.034, 0.29, 0.012, k % 2 ? c : k2, 0.5);
    torsoRing(torso, 0.03, k1, 0.12, 0.007);                                      // a band of diamonds lower down
    for (let k = -4; k <= 4; k++) onFront(k * 0.036, 0.135, 0.01, k2, 0.5);
    torsoRing(torso, 0.022, k1, 0.0, 0.008);                                      // the hem
  },
  sleeve({ shoulder, elbow, L }, kit) {
    const { cyl, lum } = kit;
    const k1 = lum(L.topColor) > 0.7 ? "#A3242F" : "#F4F1E8";
    cyl(elbow, 0.054, 0.054, 0.03, k1, 0, -0.07, 0, { seg: 12, shadow: false });
    cyl(elbow, 0.054, 0.054, 0.012, k1, 0, -0.17, 0, { seg: 12, shadow: false });
  },
};
