// 🎁 Present: a top. Dressed as a gift: a box all round, with a ribbon across and a bow on the front. How to edit: engine/content/wardrobe/README.md
export default {
  id: "giftbox", emoji: "🎁", label: "Present", sleeves: "short", fun: true, set: "xmas", hem: false,
  build({ torso, body, L, trim }, kit) {
    const { box, ball, mat } = kit;
    const c = L.topColor, ribbon = ["#E8B931", "#F4F1E8", "#C9CED6", "#E8B04B", "#E8B931"].includes(c) ? "#D2453A" : "#E8B931";
    box(torso, 0.44, 0.44, 0.3, c, 0, -0.08, 0, { r: 0.02 });                    // the box
    box(torso, 0.06, 0.446, 0.306, ribbon, 0, -0.083, 0, { r: 0.012 });          // the ribbon, round it both ways
    box(torso, 0.446, 0.06, 0.306, ribbon, 0, 0.1, 0, { r: 0.012 });
    const m = mat(ribbon, { roughness: 0.3, metalness: 0.25 });
    for (const s of [-1, 1]) ball(torso, 0.045, null, s * 0.045, 0.13, 0.16, 1.2, 0.7, 0.45, { m }).rotation.z = s * 0.35;   // the bow
    ball(torso, 0.022, null, 0, 0.13, 0.165, 1, 1, 0.7, { m });
  },
};
