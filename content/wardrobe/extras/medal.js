// 🏅 Medal: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "medal", emoji: "🏅", label: "Medal", fun: true,
  build({ c, L, eye }, kit) {
    const { PI, cyl, rod, ball, gold } = kit;
    const z0 = L.top === "hoodie" ? 0.125 : 0.115; // just in front of the top
    for (const s of [-1, 1]) rod(c.torso, [s * 0.055, 0.42, 0.06], [s * 0.012, 0.26, z0 + 0.004], 0.012, s < 0 ? "#3D6FC4" : "#D2453A");
    const coin = cyl(c.torso, 0.042, 0.042, 0.012, null, 0, 0, 0, { seg: 20, m: gold });
    coin.rotation.x = PI / 2; coin.position.set(0, 0.225, z0 + 0.01);
    ball(c.torso, 0.016, "#F4F1E8", 0, 0.225, z0 + 0.018, 1, 1, 0.4, { shadow: false });
  },
};
