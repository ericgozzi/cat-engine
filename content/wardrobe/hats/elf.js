// 🧝 Elf hat: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "elf", emoji: "🧝", label: "Elf hat", tall: true, fun: true, set: "xmas",
  colors: ["#2F8F4E", "#1F6B4A", "#D2453A", "#3D6FC4", "#7E4FA6", "#F08DB0", "#E8B931", "#9FC6E8"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, cyl, group, ball, mat, gold } = kit;
    const green = color, red = ["#D2453A", "#A3242F", "#F08DB0"].includes(color) ? "#2F8F4E" : "#D2453A";   // (the band: red, or green on a red hat)
    cyl(g, 0.03, 0.162, 0.24, green, 0, -0.1, 0, { seg: 24 });                 // the cone
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.03, 10, 28), mat(red));
    rim.rotation.x = PI / 2; rim.position.y = -0.1; rim.castShadow = true;
    g.add(rim);
    for (let k = 0; k < 10; k++) {                                              // the zigzag over the band
      const a = (k / 10) * PI * 2, p = cyl(g, 0.026, 0, 0.05, red, Math.sin(a) * 0.17, -0.11, Math.cos(a) * 0.17, { seg: 4, shadow: false });
      p.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
    }
    const tip = group(g, 0, 0.12, 0);                                           // it flops over to one side
    tip.rotation.z = -1.15;
    cyl(tip, 0.006, 0.03, 0.15, green, 0, 0, 0, { seg: 16 });
    ball(tip, 0.028, null, 0, 0.17, 0, 1, 1, 1, { m: gold });                   // the bell
    ball(tip, 0.008, "#2A2622", 0, 0.153, 0.012, 1, 1, 1, { shadow: false });
  },
};
