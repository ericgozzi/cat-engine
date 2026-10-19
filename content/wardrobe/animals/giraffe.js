// 🦒 Giraffe: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "giraffe", emoji: "🦒", label: "Giraffe", furs: ["#E8B860", "#F0CB80"],
  head({ head, fur, out }, kit) {
    const { CREAM, rod, ball, onSkull, mix, sideEars } = kit;
    for (const [az, el, r] of [[0.8, 0.4, 0.05], [-0.9, 0.35, 0.05], [1.8, 0.1, 0.06], [-1.9, 0.2, 0.06], [2.8, 0.5, 0.06], [0.1, 0.7, 0.04], [-2.6, -0.1, 0.05]]) onSkull(head, az, el, r, "#A0622D", 1.1, 1);
    ball(head, 0.075, mix(fur, CREAM, 0.6), 0, 0.075, 0.11, 1.15, 0.8, 0.9);
    for (const s of [-1, 1]) {
      ball(head, 0.01, "#6B3F2A", s * 0.03, 0.085, 0.178, 1, 1.3, 0.4, { shadow: false });
      rod(head, [s * 0.05, 0.28, -0.01], [s * 0.065, 0.38, -0.01], 0.013, fur);     // ossicones
      ball(head, 0.026, "#6B3F2A", s * 0.066, 0.385, -0.01);
    }
    sideEars(0.22, fur, mix(fur, CREAM, 0.6));
    out.hatY = 0.3;
  },
  tail({ t, fur, W }, kit) {
    const { rod, ball } = kit;
    rod(t, [0, 0, 0], [0, -0.32, -0.1], 0.012, fur);
    ball(t, 0.035, "#6B3F2A", 0, -0.34, -0.105, 1, 1.4, 1);
  },
};
