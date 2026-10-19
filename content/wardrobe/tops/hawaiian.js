// 🌺 Hawaiian: a top. How to edit: engine/content/wardrobe/README.md
export default {
  id: "hawaiian", emoji: "🌺", label: "Hawaiian", sleeves: "short",
  build({ torso, body, L, trim }, kit) {
    const { ball, shade, lum, onFront, collarPoints } = kit;
    const c = L.topColor;
    collarPoints(shade(c, 0.9));
    const cols = lum(c) > 0.7 ? ["#D2453A", "#5DAA68", "#3D6FC4"] : ["#F4F1E8", "#FFE07A", "#F08DB0"];
    [[-0.12, 0.3], [0.1, 0.32], [-0.04, 0.18], [0.13, 0.12], [-0.14, 0.05], [0.04, 0.02]].forEach(([x, y], k) => {
      onFront(x, y, 0.028, cols[k % 3]);
      onFront(x, y, 0.01, "#E8B04B", 0.9);
    });
    for (const [x, y] of [[-0.08, 0.25], [0.09, 0.08]]) ball(torso, 0.03, cols[0], x, y, -0.115, 1, 1, 0.35, { shadow: false });
  },
};
