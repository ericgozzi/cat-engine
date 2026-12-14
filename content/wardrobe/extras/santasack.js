// 🎅 Santa's sack: an extra. A big sack over the shoulder, presents peeking out of the top. How to edit: engine/content/wardrobe/README.md
export default {
  id: "santasack", emoji: "🛍️", label: "Santa's sack", fun: true, set: "xmas", slot: "back",
  colors: ["#A8683C", "#D2453A", "#A3242F", "#1F6B4A", "#3D6FC4", "#7E4FA6"],
  build({ c, L, eye, color }, kit) {
    const { ball, box, cyl, strap, shade } = kit;
    ball(c.torso, 0.17, color, 0.02, 0.16, -0.26, 1.05, 1.2, 0.8);
    box(c.torso, 0.09, 0.08, 0.08, "#2F8F4E", -0.03, 0.3, -0.26, { r: 0.008 }).rotation.z = 0.3;   // the presents
    box(c.torso, 0.08, 0.09, 0.08, "#D2453A", 0.06, 0.29, -0.25, { r: 0.008 }).rotation.z = -0.25;
    box(c.torso, 0.018, 0.092, 0.082, "#E8B931", 0.06, 0.288, -0.25, { r: 0.004, shadow: false }).rotation.z = -0.25;
    cyl(c.torso, 0.11, 0.1, 0.03, shade(color, 0.8), 0.02, 0.27, -0.26, { seg: 16 });   // its rim, rolled over
    strap(c.torso, 0.08, 0.2, 0.3, "#7A5A3E", 0.013);
  },
};
