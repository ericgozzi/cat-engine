// 🌸 Flower lei: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "lei", emoji: "🌸", label: "Flower lei",
  build({ c, L, eye }, kit) {
    const { necklace } = kit;
    necklace(c.torso, 16, 0.03, ["#F08DB0", "#FFE07A", "#F4F1E8", "#E0475E", "#B79CFF"], { droop: 0.1, rx: 0.12, rz: 0.11, y: 0.42 });
  },
};
