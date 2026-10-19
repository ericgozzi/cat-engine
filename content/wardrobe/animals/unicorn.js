// 🦄 Unicorn: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "unicorn", emoji: "🦄", label: "Unicorn", furs: ["#FAF6EF", "#F6DDE8", "#E3E0FA"],
  head({ head, fur, out }, kit) {
    const { THREE, PI, cyl, group, mat, ball, chain } = kit;
    const rainbow = ["#F08DB0", "#E8B04B", "#FFE07A", "#7DCB8A", "#7FB3F0", "#B79CFF"];
    const horn = group(head, 0, 0.29, 0.07);
    horn.rotation.x = 0.35;
    cyl(horn, 0, 0.03, 0.17, "#F6D77A", 0, 0, 0, { seg: 12 });
    for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.024 - k * 0.006, 0.005, 6, 14), mat("#F08DB0")); r.rotation.x = PI / 2; r.position.y = 0.035 + k * 0.04; horn.add(r); }
    chain(head, rainbow.map((c, k) => [0, 0.31 - k * 0.055, -0.04 - k * 0.025, 0.045, c]), fur); // the mane
    ball(head, 0.07, "#F6DDE3", 0, 0.07, 0.11, 1.2, 0.75, 0.85);
    for (const s of [-1, 1]) ball(head, 0.01, "#B57A8A", s * 0.03, 0.08, 0.172, 1, 1.3, 0.4, { shadow: false });
    out.ears = [-1, 1].map((s) => {
      const p = group(head, s * 0.1, 0.26, -0.02);
      p.rotation.z = -s * 0.25;
      cyl(p, 0, 0.04, 0.12, fur, 0, -0.02, 0, { seg: 4 }).rotation.y = PI / 4;
      return p;
    });
    out.hatY = 0.31;
  },
  tail({ t, fur, W }, kit) {
    const { chain } = kit;
    const rainbow = ["#F08DB0", "#E8B04B", "#FFE07A", "#7DCB8A", "#7FB3F0", "#B79CFF"];
    chain(t, rainbow.map((c, k) => [0, -0.03 - k * 0.06, -0.05 - k * 0.04, 0.045 - k * 0.002, c]), fur);
  },
};
