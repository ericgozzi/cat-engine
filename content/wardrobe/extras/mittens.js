// 🧤 Mittens: an extra. Knitted mittens with a fluffy cuff. How to edit: engine/content/wardrobe/README.md
export default {
  id: "mittens", emoji: "🧤", label: "Mittens", set: "xmas", slot: "hands",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ c, L, eye, color }, kit) {
    const { ball, cyl, mix } = kit;
    const cuff = mix(color, "#FFFFFF", 0.7);
    for (const arm of c.arms) {
      ball(arm.hand, 0.062, color, 0, 0.0, 0.004, 0.95, 1.18, 0.88);
      ball(arm.hand, 0.026, color, 0, 0.025, 0.052, 0.9, 1.25, 0.9, { shadow: false });   // the thumb
      cyl(arm.hand, 0.056, 0.056, 0.035, cuff, 0, 0.05, 0.004, { seg: 12 });
    }
  },
};
