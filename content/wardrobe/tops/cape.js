// 🦸 Superhero: a top. How to edit: engine/content/wardrobe/README.md
export default {
  id: "cape", emoji: "🦸", label: "Superhero", sleeves: "long", fun: true,
  build({ torso, body, L, trim }, kit) {
    const { PI, box, ball, torsoFront } = kit;
    const c = L.topColor;
    const cape = c === "#D2453A" ? "#3D6FC4" : "#D2453A";
    ball(torso, 0.065, "#FFE07A", 0, 0.24, torsoFront(0), 1, 0.85, 0.25);           // the emblem
    box(torso, 0.05, 0.05, 0.012, cape, 0, 0.215, 0.118, { r: 0.004 }).rotation.z = PI / 4;
    const back = box(torso, 0.42, 0.8, 0.02, cape, 0, -0.4, -0.13, { r: 0.008 });
    back.rotation.x = 0.14;
    for (const s of [-1, 1]) ball(torso, 0.022, "#E8B931", s * 0.13, 0.38, 0.08);
  },
};
