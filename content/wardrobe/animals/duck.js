// 🦆 Duck: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "duck", emoji: "🦆", label: "Duck", furs: ["#F4F1EA", "#F4CF52", "#9A7552", "#2F6B4F"],
  head({ head, fur, out }, kit) {
    const { ball, shade } = kit;
    const bill = "#F2A33A";
    ball(head, 0.07, bill, 0, 0.095, 0.15, 1.15, 0.36, 1.05);                                   // the flat bill
    ball(head, 0.06, shade(bill, 0.85), 0, 0.075, 0.14, 1.05, 0.3, 1, { shadow: false });     // its lower half
    for (const s of [-1, 1]) {
      ball(head, 0.022, "#F5B6C2", s * 0.11, 0.12, 0.12, 1, 0.7, 0.3, { shadow: false });     // cheeks
      ball(head, 0.022, fur, s * 0.018, 0.325, -0.01, 0.8, 1.4, 0.8);                         // the tuft
    }
    ball(head, 0.026, fur, 0, 0.34, 0, 0.8, 1.6, 0.8);
    out.earMotion = "none";
  },
  tail({ t, fur, W }, kit) {
    const { ball } = kit;
    const b = ball(t, 0.055, fur, 0, -0.04, -0.05, 1.3, 0.5, 1.3); b.rotation.x = 0.6;          // flicked up
    W.speed = 3; W.amp = 0.25; // a quick waggle
  },
};
