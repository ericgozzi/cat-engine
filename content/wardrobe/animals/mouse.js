// 🐭 Mouse: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "mouse", emoji: "🐭", label: "Mouse", furs: ["#B9B4AE", "#F4F1E8", "#8A6A4E"],
  head({ head, fur, out }, kit) {
    const { CREAM, group, ball, mix, lum, whiskers } = kit;
    ball(head, 0.055, mix(fur, CREAM, 0.3), 0, 0.08, 0.12, 1, 0.8, 1.3);
    ball(head, 0.02, "#E58FA0", 0, 0.095, 0.188, 1, 1, 1, { shadow: false });
    whiskers(0.085, 0.165, lum(fur) < 0.4 ? "#D8D2C8" : "#6B6460");
    out.ears = [-1, 1].map((s) => {
      const p = group(head, s * 0.13, 0.25, -0.01);
      ball(p, 0.09, fur, s * 0.02, 0.06, 0, 1, 1, 0.3);
      ball(p, 0.062, "#EBA6B2", s * 0.02, 0.06, 0.017, 1, 1, 0.2, { shadow: false });
      return p;
    });
  },
  tail({ t, fur, W }, kit) {
    const { chain } = kit;
    const pts = [];
    for (let k = 0; k <= 10; k++) pts.push([Math.sin(k * 0.5) * 0.05, -0.02 - k * 0.04 + (k > 6 ? (k - 6) * 0.06 : 0), -0.03 - k * 0.04, 0.014]);
    chain(t, pts, "#E5A3AE");
  },
};
