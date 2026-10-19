// 🐧 Penguin: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "penguin", emoji: "🐧", label: "Penguin", furs: ["#2E3038", "#3D4A63"],
  shinyEyes: true, // blacker, glossy eyes (they'd vanish on this face)
  head({ head, fur, out }, kit) {
    const { PI, cyl, ball } = kit;
    ball(head, 0.12, "#F4F1EA", 0, 0.125, 0.065, 1.12, 1.05, 0.8);           // the white face
    const beak = cyl(head, 0, 0.032, 0.08, "#F2A33A", 0, 0, 0, { seg: 12 });
    beak.rotation.x = PI / 2; beak.position.set(0, 0.11, 0.2);
    for (const s of [-1, 1]) ball(head, 0.022, "#F5B6C2", s * 0.1, 0.1, 0.13, 1, 0.7, 0.3, { shadow: false }); // cheeks
    out.earMotion = "none";
    out.eyes = [0.055, 0.17, 0.18];
  },
  tail({ t, fur, W }, kit) {
    const { ball } = kit;
    const b = ball(t, 0.05, fur, 0, -0.06, -0.03, 1.3, 0.6, 1); b.rotation.x = 0.4;
  },
};
