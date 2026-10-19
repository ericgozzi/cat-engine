// 🐻 Bear: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "bear", emoji: "🐻", label: "Bear", furs: ["#8A5A3C", "#5A3E2B", "#B07A4A", "#F3EEE4"],
  head({ head, fur, out }, kit) {
    const { nose, muzzle, muzzleC, roundEars } = kit;
    muzzle(); nose(0.105, 0.165, 0.026); roundEars(0.12, 0.25, 0.06, fur, muzzleC);
  },
  tail({ t, fur, W }, kit) {
    const { ball } = kit;
    ball(t, 0.05, fur, 0, 0, -0.02);
  },
};
