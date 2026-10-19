// 🦝 Raccoon: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "raccoon", emoji: "🦝", label: "Raccoon", furs: ["#8D8A86", "#A39C94"],
  shinyEyes: true, // blacker, glossy eyes (they'd vanish on this face)
  head({ head, fur, out }, kit) {
    const { ball, onSkull, nose, roundEars, whiskers } = kit;
    for (const s of [-1, 1]) {
      onSkull(head, s * 0.38, 0.06, 0.07, "#4A4446", 1.3, 0.8, s * -0.15);  // the mask (lighter than the eyes)
      onSkull(head, s * 0.35, 0.33, 0.035, "#F4F1EA", 1.5, 0.6);           // white brows
    }
    ball(head, 0.07, "#F4F1EA", 0, 0.075, 0.11, 1.2, 0.8, 0.85);
    nose(0.1, 0.168, 0.024);
    roundEars(0.12, 0.25, 0.05, fur, "#F4F1EA");
    whiskers(0.085, 0.16, "#F4F1EA");
    out.eyes = [0.062, 0.16, 0.166];
  },
  tail({ t, fur, W }, kit) {
    const { chain } = kit;
    const pts = [];
    for (let k = 0; k < 7; k++) pts.push([0, -0.04 - k * 0.05, -0.06 - k * 0.045, 0.055 - k * 0.003, k % 2 ? "#3A3436" : fur]);
    chain(t, pts, fur);
  },
};
