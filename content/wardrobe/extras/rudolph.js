// 🔴 Rudolph's nose: an extra. A big red nose that glows (go with the antlers). How to edit: engine/content/wardrobe/README.md
export default {
  id: "rudolph", emoji: "🔴", label: "Rudolph's nose", fun: true, set: "xmas", slot: "nose",
  build({ c, L, eye }, kit) {
    const { mat, ball, snoutTip } = kit;
    const tip = snoutTip(c.head, eye[1]);
    ball(c.head, 0.04, null, 0, tip.y, tip.z + 0.016, 1, 1, 1, { m: mat("#FF2B1F", { roughness: 0.15, emissive: "#FF1A0A", emissiveIntensity: 0.7 }) });
  },
};
