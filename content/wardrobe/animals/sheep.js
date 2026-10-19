// 🐑 Sheep: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "sheep", emoji: "🐑", label: "Sheep", furs: ["#F4F1EA", "#E3D9C8", "#3A3436"],
  shinyEyes: true, // blacker, glossy eyes (they'd vanish on this face)
  head({ head, fur, out }, kit) {
    const { PI, ball, sideEars } = kit;
    const face = "#5A4E46";
    ball(head, 0.12, face, 0, 0.12, 0.07, 1, 1.12, 0.95);                   // the dark face
    for (let k = 0; k < 11; k++) {                                           // wool on top
      const a = (k / 11) * PI * 2;
      ball(head, 0.065, fur, Math.cos(a) * 0.11, 0.27 + Math.sin(a * 2) * 0.02, Math.sin(a) * 0.1 - 0.03);
    }
    ball(head, 0.07, fur, 0, 0.31, 0.02);
    ball(head, 0.012, "#2A2220", 0, 0.085, 0.188, 1.4, 0.8, 0.5, { shadow: false });
    sideEars(0.19, face);
    out.eyes = [0.05, 0.16, 0.19];
    out.hatY = 0.34;
  },
  tail({ t, fur, W }, kit) {
    const { ball } = kit;
    ball(t, 0.06, fur, 0, 0.0, -0.03);
  },
};
