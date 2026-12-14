// 👔 Tie: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "necktie", emoji: "👔", label: "Tie", slot: "tie",
  build({ c, L, eye }, kit) {
    const { PI, box, group, shade, spring } = kit;
    const z0 = L.top === "hoodie" ? 0.125 : 0.115; // just in front of the top
    const col = L.topColor === "#D2453A" ? "#2F4B7A" : "#D2453A";
    box(c.torso, 0.042, 0.035, 0.022, shade(col, 0.85), 0, 0.36, z0 - 0.004, { r: 0.008 });
    // the blade hangs from the knot and swings (a spring: it lags and settles)
    const blade = spring(group(c.torso, 0, 0.34, z0), { stiffness: 0.45, drag: 0.35, weight: 0.4, tip: [0, -0.2, 0] });
    box(blade, 0.052, 0.22, 0.012, col, 0, -0.2, 0, { r: 0.006 });
    box(blade, 0.037, 0.037, 0.012, col, 0, -0.218, 0, { r: 0.004 }).rotation.z = PI / 4;
  },
};
