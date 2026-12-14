// 🪽 Angel wings: an extra. Big feathered wings, feather by feather, that beat slowly. How to edit: engine/content/wardrobe/README.md
export default {
  id: "angelwings", emoji: "🕊️", label: "Angel wings", fun: true, set: "xmas", slot: "back",
  colors: ["#FFFFFF", "#FFE9A8", "#E8B931", "#C9CED6", "#F8C8DC", "#9FC6E8", "#B79CFF", "#2F3A40"],
  build({ c, L, eye, color }, kit) {
    const { group, ball, shade, mix } = kit;
    return [-1, 1].map((s) => {
      const wing = group(c.torso, s * 0.06, 0.27, -0.12);
      wing.userData.s = s;
      wing.rotation.set(0, s * 0.45, s * 0.22);
      ball(wing, 0.16, color, s * 0.15, 0.08, -0.02, 1.25, 0.6, 0.15);           // the top of the wing
      for (let k = 0; k < 7; k++) {                                             // the long feathers, longer outwards
        const f = ball(wing, 0.032, shade(color, 0.97 - k * 0.012), s * (0.05 + k * 0.045), -0.02 - k * 0.012, -0.025 - k * 0.002, 1, 3 + k * 0.4, 0.3);
        f.rotation.z = s * (0.08 + k * 0.06);
      }
      for (let k = 0; k < 5; k++) ball(wing, 0.028, mix(color, "#FFFFFF", 0.25), s * (0.07 + k * 0.055), 0.1 - k * 0.01, -0.012, 1, 1.8, 0.3, { shadow: false }).rotation.z = s * (0.2 + k * 0.08);
      return wing;
    });
  },
};
