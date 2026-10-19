// 🐼 Panda: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "panda", emoji: "🐼", label: "Panda", furs: ["#F4F1EA"],
  paws: "#2A2622", // black paws and feet (INK), whatever the fur
  shinyEyes: true, // blacker, glossy eyes (they'd vanish on this face)
  head({ head, fur, out }, kit) {
    const { INK, ball, nose, muzzle, roundEars } = kit;
    muzzle(0.075, 0.11, 0.07, "#FFFFFF");
    nose(0.105, 0.165, 0.024);
    for (const s of [-1, 1]) {
      const patch = ball(head, 0.048, INK, s * 0.064, 0.155, 0.118, 0.85, 1.2, 0.5, { shadow: false });
      patch.rotation.z = s * 0.45;
    }
    roundEars(0.12, 0.25, 0.06, INK, null);
    out.eyes = [0.062, 0.16, 0.16];
  },
  tail({ t, fur, W }, kit) {
    const { INK, ball } = kit;
    ball(t, 0.05, INK, 0, 0, -0.02);
  },
};
