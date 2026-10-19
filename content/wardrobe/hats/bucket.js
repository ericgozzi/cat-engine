// 🪣 Bucket hat: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "bucket", emoji: "🪣", label: "Bucket hat",
  build({ g, L, y }, kit) {
    const { cyl, ball, shade } = kit;
    const c = L.pantsColor;
    cyl(g, 0.12, 0.155, 0.11, c, 0, -0.1, 0, { seg: 24 });
    ball(g, 0.12, c, 0, 0.01, 0, 1, 0.22, 1);
    cyl(g, 0.165, 0.235, 0.045, shade(c, 0.9), 0, -0.125, 0, { seg: 28 });   // floppy brim
  },
};
