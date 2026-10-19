// 🦁 Lion: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "lion", emoji: "🦁", label: "Lion", furs: ["#E0A84E", "#D9B36A"],
  head({ head, fur, out }, kit) {
    const { PI, CREAM, ball, mix, nose, muzzle, roundEars } = kit;
    const maneC = mix(fur, "#8A4A22", 0.55);
    for (let k = 0; k < 14; k++) { // the mane: a ring of fluff around the face
      const a = (k / 14) * PI * 2;
      ball(head, 0.078, maneC, Math.cos(a) * 0.17, 0.15 + Math.sin(a) * 0.17, -0.05, 1, 1, 1.15);
    }
    muzzle(0.075, 0.11, 0.07, mix(fur, CREAM, 0.6));
    nose(0.105, 0.165, 0.026, "#6B3F2A");
    roundEars(0.13, 0.27, 0.05, fur, mix(fur, CREAM, 0.5));
    out.hatY = 0.33;
  },
  tail({ t, fur, W }, kit) {
    const { ball, chain, mix } = kit;
    chain(t, [[0, -0.03, -0.05, 0.02], [0, -0.1, -0.12, 0.02], [0, -0.18, -0.18, 0.02], [0, -0.24, -0.24, 0.02], [0, -0.27, -0.31, 0.02]], fur);
    ball(t, 0.045, mix(fur, "#8A4A22", 0.55), 0, -0.27, -0.36);
  },
};
