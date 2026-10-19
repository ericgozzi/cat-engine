// 🐯 Tiger: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "tiger", emoji: "🐯", label: "Tiger", furs: ["#E8833A", "#F4F1EA"],
  head({ head, fur, out }, kit) {
    const { ball, onSkull, mix, nose, roundEars } = kit;
    const white = mix(fur, "#FFFFFF", 0.85), stripe = "#2E2622";
    ball(head, 0.07, white, 0, 0.075, 0.11, 1.25, 0.8, 0.8);
    nose(0.105, 0.165, 0.024, "#C9777A");
    for (const az of [-0.32, 0, 0.32]) onSkull(head, az, 0.78, 0.04, stripe, 0.3, az ? 0.9 : 1.2); // forehead stripes
    for (const s of [-1, 1]) for (const el of [-0.12, 0.12]) onSkull(head, s * 1.15, el, 0.045, stripe, 1.2, 0.26, s * el * 1.5); // cheeks
    roundEars(0.12, 0.25, 0.055, fur, white);
  },
  tail({ t, fur, W }, kit) {
    const { chain } = kit;
    const pts = [];
    for (let k = 0; k < 9; k++) pts.push([0, -0.02 - k * 0.035, -0.04 - k * 0.04, 0.032, k % 2 ? "#2E2622" : fur]);
    chain(t, pts, fur);
  },
};
