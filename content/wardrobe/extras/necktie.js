// 👔 Tie: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "necktie", emoji: "👔", label: "Tie",
  build({ c, L, eye }, kit) {
    const { PI, box, shade } = kit;
    const z0 = L.top === "hoodie" ? 0.125 : 0.115; // just in front of the top
    const col = L.topColor === "#D2453A" ? "#2F4B7A" : "#D2453A";
    box(c.torso, 0.042, 0.035, 0.022, shade(col, 0.85), 0, 0.36, z0 - 0.004, { r: 0.008 });
    box(c.torso, 0.052, 0.22, 0.012, col, 0, 0.14, z0, { r: 0.006 });
    box(c.torso, 0.037, 0.037, 0.012, col, 0, 0.122, z0, { r: 0.004 }).rotation.z = PI / 4;
  },
};
