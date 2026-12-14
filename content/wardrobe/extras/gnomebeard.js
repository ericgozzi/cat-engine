// 🧔 Gnome beard: an extra. A long pointy beard and a big round nose, like a Christmas gnome. How to edit: engine/content/wardrobe/README.md
export default {
  id: "gnomebeard", emoji: "🧔", label: "Gnome beard", fun: true, set: "xmas", slot: "mouth",
  colors: ["#FBF8F2", "#C9CED6", "#8A8F98", "#E8D9BF", "#B5653A", "#7A5A3E", "#2F3A40"],
  build({ c, L, eye, color }, kit) {
    const { ball, chain, snoutTip } = kit;
    const tip = snoutTip(c.head, eye[1]), y = tip.y, z = tip.z;
    for (const s of [-1, 1]) ball(c.head, 0.06, color, s * 0.075, y - 0.05, z - 0.07, 1, 1, 0.7);   // the cheeks
    chain(c.head, [[0, y - 0.05, z - 0.04, 0.085], [0, y - 0.13, z - 0.04, 0.075], [0, y - 0.2, z - 0.03, 0.05], [0, y - 0.26, z - 0.01, 0.02]], color);
    for (const s of [-1, 1]) chain(c.head, [[0, y - 0.025, z, 0.02], [s * 0.04, y - 0.035, z - 0.01, 0.022], [s * 0.075, y - 0.05, z - 0.03, 0.014]], color);
    ball(c.head, 0.045, "#E59A86", 0, y + 0.005, z + 0.015);                     // the nose
  },
};
