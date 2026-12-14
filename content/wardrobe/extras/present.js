// 🎁 Present: an extra. A wrapped gift, carried by its ribbon. How to edit: engine/content/wardrobe/README.md
export default {
  id: "present", emoji: "🎁", label: "A present", fun: true, set: "xmas", slot: "hand",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ c, L, eye, color }, kit) {
    const { box, ball, rod, group, mat } = kit;
    const ribbon = ["#E8B931", "#F4F1E8", "#C9CED6"].includes(color) ? "#D2453A" : "#E8B931", m = mat(ribbon, { roughness: 0.3, metalness: 0.25 });
    const g = group(c.arms[0].hand, 0, -0.05, 0.05);
    box(g, 0.14, 0.12, 0.14, color, 0, -0.16, 0, { r: 0.01 });
    box(g, 0.03, 0.124, 0.144, ribbon, 0, -0.162, 0, { r: 0.006 });
    box(g, 0.144, 0.124, 0.03, ribbon, 0, -0.162, 0, { r: 0.006 });
    for (const s of [-1, 1]) ball(g, 0.028, null, s * 0.025, -0.03, 0, 1.2, 0.8, 0.5, { m }).rotation.z = s * 0.5;   // the bow on top
    rod(g, [0, -0.035, 0], [0, 0.02, 0], 0.005, ribbon);
  },
};
