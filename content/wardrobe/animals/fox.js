// 🦊 Fox: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "fox", emoji: "🦊", label: "Fox", furs: ["#E07A3A", "#C9532E", "#F2EDE4"],
  head({ head, fur, out }, kit) {
    const { PI, INK, CREAM, cyl, group, ball, nose } = kit;
    ball(head, 0.07, CREAM, 0, 0.075, 0.115, 1.15, 0.72, 1.15);
    for (const s of [-1, 1]) ball(head, 0.06, CREAM, s * 0.075, 0.08, 0.08, 1, 0.8, 0.8); // white cheeks
    nose(0.098, 0.19, 0.022);
    out.ears = [-1, 1].map((s) => {
      const p = group(head, s * 0.1, 0.26, 0);
      p.rotation.z = -s * 0.26;
      cyl(p, 0, 0.088, 0.25, fur, 0, -0.03, 0, { seg: 4 }).rotation.y = PI / 4;
      const inner = cyl(p, 0, 0.042, 0.11, INK, 0, 0.0, 0.05, { seg: 3, shadow: false });
      inner.scale.z = 0.3;
      return p;
    });
  },
  tail({ t, fur, W }, kit) {
    const { CREAM, chain } = kit;
    chain(t, [[0, 0, -0.02, 0.045], [0, -0.04, -0.1, 0.07], [0, -0.09, -0.2, 0.085], [0, -0.13, -0.3, 0.078, CREAM], [0, -0.15, -0.37, 0.05, CREAM]], fur);
  },
};
