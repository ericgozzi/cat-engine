// 🐨 Koala: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "koala", emoji: "🐨", label: "Koala", furs: ["#9A9AA0", "#B9B4AE"],
  head({ head, fur, out }, kit) {
    const { ball, mix, roundEars } = kit;
    roundEars(0.15, 0.24, 0.088, fur, "#F4F1EA");
    ball(head, 0.042, "#3A3436", 0, 0.11, 0.165, 1, 1.35, 0.6, { shadow: false });
    ball(head, 0.07, mix(fur, "#FFFFFF", 0.5), 0, 0.06, 0.1, 1.2, 0.7, 0.8);
  },
};
