// 🐘 Elephant: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "elephant", emoji: "🐘", label: "Elephant", furs: ["#9AA1AB", "#B5AFC0", "#F0B7C8"],
  skull: [1.05, 1, 0.92], // how the round skull is stretched (x, y, z)
  springs: { ears: { stiffness: 0.6, drag: 0.5 } }, // big ears: heavy, they settle soon
  head({ head, fur, out }, kit) {
    const { PI, cyl, group, ball, chain, shade } = kit;
    const pink = "#E9A9B8";
    // the trunk: from between the eyes, down and curling forward
    chain(head, [[0, 0.11, 0.15, 0.05], [0, 0.07, 0.185, 0.046], [0, 0.03, 0.205, 0.042], [0, -0.01, 0.22, 0.038],
      [0, -0.045, 0.24, 0.034], [0, -0.07, 0.265, 0.031], [0, -0.08, 0.295, 0.029]], fur);
    ball(head, 0.018, shade(fur, 0.6), 0, -0.08, 0.322, 1, 1, 0.4, { shadow: false });
    out.earMotion = "flap";
    out.eyes = [0.07, 0.175, 0.155];
    out.ears = [-1, 1].map((s) => {
      const p = group(head, s * 0.15, 0.17, -0.02);
      const e = cyl(p, 0.15, 0.15, 0.024, fur, s * 0.1, -0.012, 0, { seg: 24 });
      e.rotation.x = PI / 2; e.rotation.y = s * 0.35; e.scale.set(0.85, 1, 1);
      const i = cyl(p, 0.105, 0.105, 0.01, pink, s * 0.1, -0.005, 0.012, { seg: 20, shadow: false });
      i.rotation.x = PI / 2; i.rotation.y = s * 0.35; i.scale.set(0.85, 1, 1);
      return p;
    });
  },
  tail({ t, fur, W }, kit) {
    const { rod, ball, shade } = kit;
    rod(t, [0, 0, 0], [0, -0.2, -0.08], 0.012, fur);
    ball(t, 0.025, shade(fur, 0.55), 0, -0.21, -0.085);
  },
};
