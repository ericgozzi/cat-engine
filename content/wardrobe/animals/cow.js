// 🐮 Cow: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "cow", emoji: "🐮", label: "Cow", furs: ["#F4F1EA", "#C9A27A"],
  head({ head, fur, out }, kit) {
    const { cyl, ball, onSkull, sideEars } = kit;
    for (const [az, el, r] of [[0.7, 0.45, 0.07], [-1.2, 0.15, 0.08], [2.6, 0.5, 0.09], [-0.25, 0.75, 0.05]]) onSkull(head, az, el, r, "#4A3A30", 1.2, 1);
    ball(head, 0.085, "#F2B8B8", 0, 0.075, 0.115, 1.3, 0.8, 0.85);
    for (const s of [-1, 1]) {
      ball(head, 0.012, "#7A4A4A", s * 0.035, 0.085, 0.183, 1, 1.3, 0.4, { shadow: false });
      cyl(head, 0.008, 0.024, 0.09, "#F2E6C8", s * 0.1, 0.27, -0.01, { seg: 8 }).rotation.z = -s * 0.45; // horns
    }
    sideEars(0.2, fur, "#F2B8B8");
  },
  tail({ t, fur, W }, kit) {
    const { rod, ball } = kit;
    rod(t, [0, 0, 0], [0, -0.32, -0.1], 0.012, fur);
    ball(t, 0.035, "#4A3A30", 0, -0.34, -0.105, 1, 1.4, 1);
  },
};
