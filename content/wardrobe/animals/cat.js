// 🐱 Cat: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "cat", emoji: "🐱", label: "Cat", furs: ["#45444A", "#E8A35A", "#B9B4AE", "#F4F1E8", "#8A6A4E"],
  skull: [1, 0.95, 0.9], // how the round skull is stretched (x, y, z)
  shinyEyes: true, // blacker, glossy eyes (they'd vanish on this face)
  head({ head, fur, out }, kit) {
    const { PI, cyl, group, nose } = kit;
    nose(0.085, 0.14, 0.02);
    out.ears = [-1, 1].map((s) => {
      const p = group(head, s * 0.1, 0.26, 0);
      p.rotation.z = -s * 0.22;
      cyl(p, 0, 0.075, 0.2, fur, 0, -0.03, 0, { seg: 4 }).rotation.y = PI / 4;
      const inner = cyl(p, 0, 0.035, 0.08, "#C98A94", 0, 0.0, 0.045, { seg: 3, shadow: false });
      inner.scale.z = 0.3;
      return p;
    });
  },
  tail({ t, fur, W }, kit) {
    const { chain } = kit;
    chain(t, [[0, -0.02, -0.04, 0.03], [0, -0.05, -0.12, 0.028], [0, -0.03, -0.2, 0.027], [0, 0.05, -0.25, 0.026],
      [0, 0.15, -0.27, 0.025], [0.02, 0.23, -0.24, 0.024], [0.05, 0.27, -0.19, 0.022]], fur); // back, then up, the tip curled
    Object.assign(W, { speed: 1.1, amp: 0.25 }); // a slow sway
  },
};
