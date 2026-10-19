// 🐶 Dog: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "dog", emoji: "🐶", label: "Dog", furs: ["#C99A62", "#F2E6D3", "#6E4A30", "#2E2B2A"],
  head({ head, fur, out }, kit) {
    const { CREAM, group, capsule, ball, shade, mix, lum, nose, muzzle } = kit;
    muzzle(0.07, 0.115, 0.072, mix(fur, CREAM, 0.55), [1.15, 0.8, 0.95]);
    nose(0.1, 0.18, 0.03);
    ball(head, 0.02, "#E0707A", 0, 0.045, 0.165, 1, 0.5, 1, { shadow: false }); // tongue
    const earC = lum(fur) < 0.3 ? mix(fur, "#FFFFFF", 0.18) : shade(fur, 0.72);
    out.earMotion = "flop";
    out.ears = [-1, 1].map((s) => {
      const p = group(head, s * 0.15, 0.25, 0);
      p.rotation.z = s * 0.35;
      const e = capsule(p, 0.05, 0.13, earC, s * 0.02, -0.1, 0);
      e.scale.z = 0.55;
      return p;
    });
  },
  tail({ t, fur, W }, kit) {
    const { chain } = kit;
    chain(t, [[0, 0.02, -0.03, 0.035], [0, 0.07, -0.07, 0.033], [0, 0.12, -0.09, 0.03]], fur); Object.assign(W, { speed: 9, amp: 0.45 });
  },
};
