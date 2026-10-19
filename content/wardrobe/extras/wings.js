// 🪽 Wings: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "wings", emoji: "🪽", label: "Wings", fun: true,
  build({ c, L, eye }, kit) {
    const { group, ball } = kit;
    const w = "#FFFFFF";
    return [-1, 1].map((s) => {
      const wing = group(c.torso, s * 0.06, 0.24, -0.12);
      wing.userData.s = s;
      wing.rotation.set(0, s * 0.45, s * 0.3);
      ball(wing, 0.17, w, s * 0.16, 0.06, -0.02, 1.3, 0.85, 0.15);
      ball(wing, 0.12, w, s * 0.13, -0.11, -0.02, 1.2, 0.75, 0.15);
      ball(wing, 0.085, "#EEF1F6", s * 0.28, 0.17, -0.025, 1, 0.8, 0.15, { shadow: false });
      return wing;
    });
  },
};
