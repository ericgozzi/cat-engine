// 🐵 Monkey: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "monkey", emoji: "🐵", label: "Monkey", furs: ["#7A5236", "#5A3E2B", "#A47852"],
  head({ head, fur, out }, kit) {
    const { ball, roundEars } = kit;
    const light = "#E8C9A8";
    for (const s of [-1, 1]) ball(head, 0.066, light, s * 0.055, 0.165, 0.1, 1, 1.05, 0.6);
    ball(head, 0.075, light, 0, 0.085, 0.11, 1.25, 0.85, 0.8);
    for (const s of [-1, 1]) ball(head, 0.01, "#5A3A26", s * 0.018, 0.105, 0.172, 1, 1.3, 0.4, { shadow: false });
    roundEars(0.185, 0.12, 0.055, fur, light);
    out.eyes = [0.055, 0.165, 0.163];
  },
  tail({ t, fur, W }, kit) {
    const { chain } = kit;
    const pts = [];
    for (let k = 0; k <= 14; k++) pts.push([0, -0.04 - k * 0.03 + (k > 9 ? (k - 9) * 0.05 : 0), -0.05 - k * 0.03 + (k > 11 ? (k - 11) * 0.03 : 0), 0.02]);
    chain(t, pts, fur);
  },
};
