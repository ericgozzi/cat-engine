// 🦪 Pearls: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "pearls", emoji: "🦪", label: "Pearls",
  build({ c, L, eye }, kit) {
    const { mat, necklace } = kit;
    necklace(c.torso, 22, 0.015, [], { m: mat("#F7F3EA", { roughness: 0.2, metalness: 0.15 }), droop: 0.07 });
  },
};
