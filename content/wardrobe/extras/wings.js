// 🪽 Wings: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "wings", emoji: "🪽", label: "Wings", fun: true, slot: "back",
  colors: ["#FFFFFF", "#FFE9A8", "#C9CED6", "#F8C8DC", "#9FC6E8", "#B79CFF", "#2F3A40"],
  build({ c, L, eye, color }, kit) {
    const { group, ball, mix } = kit;
    const w = color;
    return [-1, 1].map((s) => {
      const wing = group(c.torso, s * 0.06, 0.24, -0.12);
      wing.userData.s = s;
      wing.rotation.set(0, s * 0.45, s * 0.3);
      ball(wing, 0.17, w, s * 0.16, 0.06, -0.02, 1.3, 0.85, 0.15);
      ball(wing, 0.12, w, s * 0.13, -0.11, -0.02, 1.2, 0.75, 0.15);
      ball(wing, 0.085, mix(w, "#DDE3EC", 0.4), s * 0.28, 0.17, -0.025, 1, 0.8, 0.15, { shadow: false });
      return wing;
    });
  },
};
