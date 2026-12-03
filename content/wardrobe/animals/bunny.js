// 🐰 Bunny: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "bunny", emoji: "🐰", label: "Bunny", furs: ["#FAF6EF", "#C9B39A", "#8D8A86", "#6E5442"],
  springs: { ears: { stiffness: 0.4, drag: 0.25, weight: 0.15 } }, // long ears: they bounce
  head({ head, fur, out }, kit) {
    const { INK, box, group, mat, capsule, ball } = kit;
    ball(head, 0.016, INK, 0, 0.085, 0.14, 1.1, 0.9, 0.5, { shadow: false });
    out.earMotion = "flop";
    out.hatY = 0.31;
    out.ears = [-1, 1].map((s) => {
      const p = group(head, s * 0.065, 0.27, 0);
      p.rotation.z = -s * 0.06;
      const ear = capsule(p, 0.045, 0.3, fur, 0, 0.19, 0);
      ear.scale.z = 0.6;
      const line = box(p, 0.012, 0.24, 0.01, null, s * -0.008, 0.08, 0.026, { r: 0, m: mat(INK), shadow: false });
      line.rotation.z = s * 0.03;
      return p;
    });
  },
  tail({ t, fur, W }, kit) {
    const { ball, mix } = kit;
    ball(t, 0.055, mix(fur, "#FFFFFF", 0.6), 0, 0.01, -0.03); // the cotton puff
    Object.assign(W, { speed: 6, amp: 0.2 });
  },
};
