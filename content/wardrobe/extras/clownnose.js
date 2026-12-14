// 🤡 Clown nose: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "clownnose", emoji: "🤡", label: "Clown nose", fun: true, slot: "nose",
  build({ c, L, eye }, kit) {
    const { mat, ball, snoutTip } = kit;
    const [ex, ey, ez] = eye;
    const tip = snoutTip(c.head, ey);
    ball(c.head, 0.034, null, 0, tip.y, tip.z + 0.012, 1, 1, 1, { m: mat("#E5322B", { roughness: 0.2 }) });
  },
};
