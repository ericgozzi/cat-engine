// 🦉 Owl: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "owl", emoji: "🦉", label: "Owl", furs: ["#8A6A4E", "#B9B4AE", "#F4F1EA"],
  head({ head, fur, out }, kit) {
    const { PI, cyl, group, ball, onSkull, shade, mix } = kit;
    for (const s of [-1, 1]) ball(head, 0.068, "#EADBC0", s * 0.065, 0.16, 0.12, 1, 1, 0.35);   // face discs
    cyl(head, 0.022, 0, 0.05, "#E8A33A", 0, 0.075, 0.16, { seg: 8 });                             // beak
    onSkull(head, 0, -0.55, 0.09, mix(fur, "#FFFFFF", 0.4), 1.2, 0.8);
    out.ears = [-1, 1].map((s) => {
      const p = group(head, s * 0.11, 0.27, 0);
      p.rotation.z = -s * 0.35;
      cyl(p, 0, 0.035, 0.1, shade(fur, 0.8), 0, 0, 0, { seg: 4 }).rotation.y = PI / 4;
      return p;
    });
    out.eyes = [0.065, 0.16, 0.165];
  },
  tail({ t, fur, W }, kit) {
    const { box, shade } = kit;
    const f = box(t, 0.14, 0.02, 0.12, shade(fur, 0.8), 0, -0.08, -0.06, { r: 0.008 }); f.rotation.x = -0.6;
  },
};
